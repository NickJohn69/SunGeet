import { NextResponse } from 'next/server';
import { captionLyrics } from '../../../lib/captions';

export const runtime = 'nodejs';

// Lyrics are only shown when they are provably this song:
//  - the title must be the same song (not merely similar),
//  - the artist must agree,
//  - timed lyrics must also fit this recording's length to within a couple of seconds,
//    because a different edit drifts out of step.
// Anything less shows nothing, never another song's words.
const HEADERS = { 'User-Agent': 'SunGeet Music Player' };
const TIMED_TOLERANCE = 2.5; // seconds
const cache = new Map();

const NOISE = /\b(official|full|video|audio|lyric(s|al)?|music|song|hd|[248]k|1080p|visuali[sz]er|latest|new|version|cover|remix|slowed|reverb|trending|studio|live|(19|20)\d\d)\b/gi;

const fold = (text = '') => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const words = (text = '') => fold(text).match(/[\p{L}\p{N}]+/gu) || [];

const tidy = (text = '') =>
  text
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}'’&,. /-]/gu, ' ')
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-,.]+|[\s\-,.]+$/g, '');

/** Likely [track, artist] readings of a video title such as "Artist - Song | Film". */
function guesses(rawTitle, rawArtist) {
  const channel = tidy(rawArtist.replace(/\s*-\s*Topic$|VEVO$/i, ''));
  const [head] = rawTitle.split(/\s*[|｜]\s*/);
  const parts = head.split(/\s+[-–—:]\s+/).map(tidy).filter(Boolean);
  const readings = parts.length > 1 ? [[parts[1], parts[0]], [parts[0], parts[1]], [parts[0], channel]] : [[parts[0] || tidy(rawTitle), channel]];
  // "Kasari / कसरी": either half names the song.
  return readings.flatMap(([track, artist]) => [[track, artist], ...track.split(/\s*\/\s*/).filter((p) => p !== track).map((p) => [p, artist])]).filter(([track]) => track);
}

/** Same song: the title words agree almost completely in both directions. */
function sameTitle(candidate, readings) {
  const a = new Set(words(tidy(candidate)));
  if (!a.size) return false;
  return readings.some(([track]) => {
    const b = new Set(words(track));
    if (!b.size) return false;
    const shared = [...a].filter((w) => b.has(w)).length;
    return shared / Math.max(a.size, b.size) >= 0.85;
  });
}

function sameArtist(candidateArtist, rawTitle, rawArtist) {
  const ours = new Set(words(`${rawTitle} ${rawArtist}`).filter((w) => w.length > 2));
  return words(candidateArtist).some((w) => w.length > 2 && ours.has(w));
}

async function getJson(url, ms = 6000) {
  // One retry: a busy or rate-limited reply must not read as "no lyrics".
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(ms) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null; // a clean "not found"
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 700));
  }
  return null;
}

async function lrclib(rawTitle, rawArtist, duration) {
  const readings = guesses(rawTitle, rawArtist);
  const queries = [...new Set(readings.flatMap(([track, artist]) => [`${track} ${artist}`.trim(), track]))].slice(0, 6);
  const exact = readings.slice(0, 3).filter(([, artist]) => artist && duration > 0).map(([track, artist]) =>
    getJson(`https://lrclib.net/api/get?${new URLSearchParams({ track_name: track, artist_name: artist, duration: Math.round(duration) })}`)
  );
  const lists = await Promise.all([
    ...exact,
    ...queries.map((q) => getJson(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`)),
  ]);

  const seen = new Set();
  const candidates = lists
    .flat()
    .filter((r) => r && r.id && !seen.has(r.id) && seen.add(r.id) && (r.syncedLyrics || r.plainLyrics))
    .filter((r) => sameTitle(r.trackName, readings) && sameArtist(r.artistName, rawTitle, rawArtist));

  const gap = (r) => (duration > 0 ? Math.abs((r.duration || 0) - duration) : Infinity);
  const timed = candidates.filter((r) => r.syncedLyrics && gap(r) <= TIMED_TOLERANCE).sort((a, b) => gap(a) - gap(b))[0];
  if (timed) return { synced: timed.syncedLyrics, plain: timed.plainLyrics, hit: timed };

  // Right song, but no timing that fits this recording: the words, without a moving highlight.
  const plain = candidates.find((r) => r.plainLyrics);
  return plain ? { synced: null, plain: plain.plainLyrics, hit: plain } : null;
}

async function find(id, title, artist, duration) {
  const found = await lrclib(title, artist, duration);
  if (found?.synced) return { syncedLyrics: found.synced, lyrics: found.plain, source: 'lrclib', match: describe(found.hit) };

  // Captions that the uploader wrote by hand are timed to this very video.
  const captions = id ? await captionLyrics(id).catch(() => null) : null;
  if (captions) return { syncedLyrics: captions, lyrics: null, source: 'captions', match: 'uploader captions' };

  if (found?.plain) return { syncedLyrics: null, lyrics: found.plain, source: 'lrclib', match: describe(found.hit) };
  return { syncedLyrics: null, lyrics: null, source: null };
}

const describe = (r) => `${r.trackName} — ${r.artistName} (${Math.round(r.duration || 0)}s)`;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || '';
  const title = searchParams.get('title') || '';
  const artist = searchParams.get('artist') || '';
  const duration = Math.round(parseFloat(searchParams.get('duration')) || 0);

  const key = `${id || `${title}|${artist}`}|${duration}`;
  let result = cache.get(key);
  if (!result) {
    result = await find(id, title, artist, duration);
    if (result.source) {
      if (cache.size >= 300) cache.delete(cache.keys().next().value);
      cache.set(key, result);
    }
  }
  return NextResponse.json(result);
}
