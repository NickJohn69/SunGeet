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
const failures = new Map(); // id -> why the last extraction failed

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
    return 'The audio extractor can’t run on this server';
  }
  if (/not a bot|HTTP Error (403|429)|Too Many Requests/i.test(output)) return 'This track can’t be streamed right now';
  if (err.killed) return 'Fetching the audio timed out';
  return 'This track is unavailable';
}

export const failureReason = (id) => failures.get(id) || 'This track is unavailable';

function expiryFor(url) {
  // googlevideo URLs carry their own expiry; refresh a little before it.
  const expire = Number(new URL(url).searchParams.get('expire'));
  const fromUrl = expire ? expire * 1000 - 5 * 60 * 1000 : 0;
  const fallback = Date.now() + FALLBACK_TTL;
  return fromUrl > Date.now() ? Math.min(fromUrl, Date.now() + 4 * 60 * 60 * 1000) : fallback;
}

async function extract(id) {
  // --js-runtimes: YouTube needs JavaScript to be run; use the Node we're already on.
  // --no-cache-dir: serverless filesystems are read-only.
  const base = ['--no-playlist', '--no-warnings', '--no-update', '--no-cache-dir', '--js-runtimes', `node:${process.execPath}`, '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best'];
  const target = `https://www.youtube.com/watch?v=${id}`;
  const attempts = [
    [...base, target],
    [...base, '--extractor-args', 'youtube:player_client=android_music,android,web', target],
  ];

  for (const args of attempts) {
    try {
      // Async on purpose: a synchronous spawn would freeze every other listener's stream.
      const { stdout } = await run(binaryPath(), args, { timeout: 20000, encoding: 'utf-8' });
      const url = stdout.trim().split('\n')[0];
      if (url.startsWith('http')) return url;
    } catch (err) {
      if (failures.size >= MAX_CACHE) failures.clear();
      failures.set(id, describeFailure(err));
      // stderr holds yt-dlp's actual explanation; err.message is just the command line.
      console.error(`[youtubeStream] ${id}: ${(err.stderr || err.message).trim().slice(-600)}`);
    }
  }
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
