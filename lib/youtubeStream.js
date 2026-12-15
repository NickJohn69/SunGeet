// Server-only: resolves a YouTube video id to a direct audio URL with yt-dlp.
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import path from 'path';
import { promisify } from 'util';

const run = promisify(execFile);

const MAX_CACHE = 500;
const FALLBACK_TTL = 30 * 60 * 1000;
const cache = new Map(); // id -> { url, expiresAt }
const inflight = new Map(); // id -> Promise
const failures = new Map(); // id -> { code, message, until }

// YouTube sometimes refuses this server outright. While that lasts, answer at once
// instead of running yt-dlp again for every track (which only invites more blocking).
const BLOCK_COOLDOWN = 60 * 1000;
const UNAVAILABLE_COOLDOWN = 5 * 60 * 1000;
let serverProblem = null; // { code, message, until }

// Sent with every download from YouTube's servers.
export const UPSTREAM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept-Encoding': 'identity',
  Referer: 'https://www.youtube.com/',
};

// yt-dlp's default client is sometimes handed links that YouTube then refuses to serve
// (HTTP 403). Every link is test-fetched before use, and if the default one is refused
// these other clients are tried. (android_vr is left out: it only offers whole video files.)
const CLIENTS = [null, 'tv_simply', 'web_embedded', 'web_music'];
let goodClient = null; // whichever worked last goes first next time

export const isVideoId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id);

function binaryPath() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const dir = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin');
  if (process.platform === 'win32') return path.join(dir, 'yt-dlp.exe');
  const standalone = process.arch === 'arm64' ? 'yt-dlp_linux_aarch64' : 'yt-dlp_linux';
  const preferred = path.join(dir, standalone);
  return existsSync(preferred) ? preferred : path.join(dir, 'yt-dlp');
}

function describeFailure(err) {
  const output = `${err.stderr || ''} ${err.message}`;
  if (err.code === 'ENOENT' || err.code === 'EACCES' || /python/i.test(err.stderr || '')) {
    return { code: 'extractor', message: 'The audio extractor can’t run on this server' };
  }
  if (/not a bot|HTTP Error (403|429)|Too Many Requests|confirm you.re not/i.test(output)) {
    return { code: 'blocked', message: 'YouTube is blocking this server' };
  }
  if (err.killed) return { code: 'timeout', message: 'Fetching the audio timed out' };
  return { code: 'unavailable', message: 'This track is unavailable' };
}

const UNKNOWN = { code: 'unavailable', message: 'This track is unavailable' };

/** Why the last attempt for this video failed: { code, message }. */
export function failureInfo(id) {
  const own = failures.get(id);
  if (own && own.until > Date.now()) return own;
  if (serverProblem && serverProblem.until > Date.now()) return serverProblem;
  return UNKNOWN;
}

export const failureReason = (id) => failureInfo(id).message;

function expiryFor(url) {
  // googlevideo URLs carry their own expiry; refresh a little before it.
  const expire = Number(new URL(url).searchParams.get('expire'));
  const fromUrl = expire ? expire * 1000 - 5 * 60 * 1000 : 0;
  const fallback = Date.now() + FALLBACK_TTL;
  return fromUrl > Date.now() ? Math.min(fromUrl, Date.now() + 4 * 60 * 60 * 1000) : fallback;
}

/** Does YouTube actually serve this link? (A usable link answers a 1-byte range request.) */
async function isServable(url) {
  try {
    const res = await fetch(url, { headers: { ...UPSTREAM_HEADERS, Range: 'bytes=0-1' }, signal: AbortSignal.timeout(10000) });
    await res.body?.cancel();
    return res.status === 206 || res.status === 200;
  } catch {
    return false;
  }
}

async function extractWith(client, id) {
  // --js-runtimes: YouTube needs JavaScript to be run; use the Node we're already on.
  // --no-cache-dir: serverless filesystems are read-only.
  const args = ['--no-playlist', '--no-warnings', '--no-update', '--no-cache-dir', '--js-runtimes', `node:${process.execPath}`];
  if (client) args.push('--extractor-args', `youtube:player_client=${client}`);
  // Audio only: the fallback `best` would stream a whole video file.
  args.push('-g', '-f', 'bestaudio[ext=m4a]/bestaudio', `https://www.youtube.com/watch?v=${id}`);

  // Async on purpose: a synchronous spawn would freeze every other listener's stream.
  const { stdout } = await run(binaryPath(), args, { timeout: 25000, encoding: 'utf-8' });
  const url = stdout.trim().split('\n')[0];
  return url.startsWith('http') ? url : null;
}

async function extract(id) {
  if (serverProblem && serverProblem.until > Date.now()) return null;

  const order = goodClient === null ? CLIENTS : [goodClient, ...CLIENTS.filter((c) => c !== goodClient)];
  let sawRefusal = false;
  let lastFailure = null;

  for (const client of order) {
    try {
      const url = await extractWith(client, id);
      if (!url) continue;
      if (await isServable(url)) {
        goodClient = client;
        serverProblem = null;
        failures.delete(id);
        return url;
      }
      sawRefusal = true; // got a link, but YouTube won't serve it to us
    } catch (err) {
      const info = describeFailure(err);
      lastFailure = info;
      // stderr holds yt-dlp's actual explanation; err.message is just the command line.
      console.error(`[youtubeStream] ${id} via ${client || 'default'} (${info.code}): ${(err.stderr || err.message).trim().slice(-300)}`);
      // Missing tool or a bot check hits every client alike: stop trying.
      if (info.code === 'extractor' || info.code === 'blocked') {
        serverProblem = { ...info, until: Date.now() + BLOCK_COOLDOWN };
        return null;
      }
    }
  }

  if (sawRefusal) {
    serverProblem = { code: 'blocked', message: 'YouTube is blocking this server', until: Date.now() + BLOCK_COOLDOWN };
    return null;
  }
  if (failures.size >= MAX_CACHE) failures.clear();
  failures.set(id, { ...(lastFailure || UNKNOWN), until: Date.now() + UNAVAILABLE_COOLDOWN });
  return null;
}

/** Everything yt-dlp knows about a video (used for its captions). */
export async function videoInfo(id) {
  if (!isVideoId(id)) return null;
  const args = ['--no-playlist', '--no-warnings', '--no-update', '--no-cache-dir', '--js-runtimes', `node:${process.execPath}`, '-J', '--skip-download', `https://www.youtube.com/watch?v=${id}`];
  try {
    const { stdout } = await run(binaryPath(), args, { timeout: 25000, maxBuffer: 32 * 1024 * 1024, encoding: 'utf-8' });
    return JSON.parse(stdout);
  } catch (err) {
    console.error(`[youtubeStream] info ${id}: ${(err.stderr || err.message).trim().slice(-300)}`);
    return null;
  }
}

export async function resolveAudioUrl(id, { fresh = false } = {}) {
  if (!isVideoId(id)) return null;

  const hit = cache.get(id);
  if (!fresh && hit && hit.expiresAt > Date.now()) return hit.url;
  cache.delete(id);

  if (!inflight.has(id)) {
    inflight.set(
      id,
      extract(id)
        .then((url) => {
          if (url) {
            if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
            cache.set(id, { url, expiresAt: expiryFor(url) });
          }
          return url;
        })
        .finally(() => inflight.delete(id))
    );
  }
  return inflight.get(id);
}
