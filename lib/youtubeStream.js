// Server-only: resolves a YouTube video id to a direct audio URL with yt-dlp.
import { execFile } from 'child_process';
import path from 'path';
import { promisify } from 'util';

const run = promisify(execFile);

const MAX_CACHE = 500;
const FALLBACK_TTL = 30 * 60 * 1000;
const cache = new Map(); // id -> { url, expiresAt }
const inflight = new Map(); // id -> Promise

export const isVideoId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(id);

function binaryPath() {
  if (process.env.YTDLP_PATH) return process.env.YTDLP_PATH;
  const name = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  return path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', name);
}

function expiryFor(url) {
  // googlevideo URLs carry their own expiry; refresh a little before it.
  const expire = Number(new URL(url).searchParams.get('expire'));
  const fromUrl = expire ? expire * 1000 - 5 * 60 * 1000 : 0;
  const fallback = Date.now() + FALLBACK_TTL;
  return fromUrl > Date.now() ? Math.min(fromUrl, Date.now() + 4 * 60 * 60 * 1000) : fallback;
}

async function extract(id) {
  const base = ['--no-playlist', '--no-warnings', '--no-update', '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best'];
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
      console.warn(`[youtubeStream] extraction failed for ${id}:`, err.message.split('\n')[0]);
    }
  }
  return null;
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
