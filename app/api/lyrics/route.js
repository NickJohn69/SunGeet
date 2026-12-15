import { NextResponse } from 'next/server';
import { captionLyrics } from '../../../lib/captions';

export const runtime = 'nodejs';

// Tried in order: LRCLIB (timed lyrics), the video's captions (timed), then
// plain text from LRCLIB or lyrics.ovh. Showing nothing beats the wrong song.
const HEADERS = { 'User-Agent': 'SunGeet Music Player' };
const MIX_SECONDS = 15 * 60; // longer than this is a compilation, not one song
const cache = new Map();

const NOISE = /\b(official|full|video|audio|lyric(s|al)?|music|song|hd|[248]k|1080p|visuali[sz]er|latest|new|version|cover|remix|slowed|reverb|trending|(19|20)\d\d)\b/gi;

const tidy = (text = '') =>
  text
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ') // bracketed extras
    .replace(/[^\p{L}\p{M}\p{N}'’&,. -]/gu, ' ') // emoji and symbols
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-,.]+|[\s\-,.]+$/g, '');

const words = (text = '') => text.toLowerCase().normalize('NFKD').match(/[\p{L}\p{M}\p{N}]{2,}/gu) || [];

/** Likely (track, artist) readings of a video title such as "Artist - Song | Film". */
function guesses(rawTitle, rawArtist) {
  const artist = tidy(rawArtist.replace(/\s*-\s*Topic$|VEVO$/i, ''));
  const [head] = rawTitle.split(/\s*[|｜]\s*/);
  const parts = head.split(/\s+[-–—:]\s+/).map(tidy).filter(Boolean);
  const list =
    parts.length > 1
      ? [[parts[1], parts[0]], [parts[0], parts[1]], [parts[0], artist]]
      : [[parts[0] || tidy(rawTitle), artist]];
  return list.filter(([track]) => track);
}

/** The result must be the same song: most of its title words appear in ours, and the length or artist agrees. */
function matches(result, rawTitle, rawArtist, duration) {
  const ours = new Set(words(`${rawTitle} ${rawArtist}`));
  const title = words(tidy(result.trackName));
  if (!title.length || title.filter((w) => ours.has(w)).length / title.length < 0.6) return false;
  const sameLength = duration > 0 && Math.abs((result.duration || 0) - duration) <= 8;
  return sameLength || words(result.artistName).some((w) => ours.has(w));
}

async function getJson(url, ms = 6000) {
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(ms) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function lrclib(rawTitle, rawArtist, duration) {
  const queries = [...new Set(guesses(rawTitle, rawArtist).flatMap(([track, artist]) => [`${track} ${artist}`.trim(), track]))];
  const results = await Promise.all(queries.slice(0, 5).map((q) => getJson(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`)));
  const good = results.flat().filter((r) => r && (r.syncedLyrics || r.plainLyrics) && matches(r, rawTitle, rawArtist, duration));
  const distance = (r) => Math.abs((r.duration || 0) - duration);
  good.sort((a, b) => Boolean(b.syncedLyrics) - Boolean(a.syncedLyrics) || distance(a) - distance(b));
  const best = good[0];
  if (!best) return null;
  // Timings from a different edit drift out of step: keep those as plain text.
  const inStep = !duration || distance(best) <= 12;
  return { synced: inStep ? best.syncedLyrics : null, plain: best.plainLyrics, source: 'lrclib' };
}

async function lyricsOvh(rawTitle, rawArtist) {
  for (const [track, artist] of guesses(rawTitle, rawArtist).slice(0, 3)) {
    if (!artist) continue;
    const data = await getJson(`https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(track)}`, 5000);
    if (data?.lyrics) return data.lyrics;
  }
  return null;
}

async function find(id, title, artist, duration) {
  const isMix = duration > MIX_SECONDS;
  // Captions are slow to fetch, so they start alongside and are used only if needed.
  const captionsSoon = id ? captionLyrics(id).catch(() => null) : Promise.resolve(null);
  const found = isMix ? null : await lrclib(title, artist, duration);
  if (found?.synced) return { syncedLyrics: found.synced, lyrics: found.plain, source: found.source };

  const captions = await captionsSoon;
  if (captions) return { syncedLyrics: captions, lyrics: null, source: 'captions' };

  const plain = found?.plain || (isMix ? null : await lyricsOvh(title, artist));
  return { syncedLyrics: null, lyrics: plain, source: plain ? 'plain' : null };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';
  const title = searchParams.get('title') || '';
  const artist = searchParams.get('artist') || '';
  const duration = parseFloat(searchParams.get('duration')) || 0;

  const key = id || `${title}|${artist}`;
  let result = cache.get(key);
  if (!result) {
    result = await find(id, title, artist, duration);
    // Misses aren't cached: a source may just have been slow.
    if (result.source) {
      if (cache.size >= 300) cache.delete(cache.keys().next().value);
      cache.set(key, result);
    }
  }
  return NextResponse.json(result);
}
