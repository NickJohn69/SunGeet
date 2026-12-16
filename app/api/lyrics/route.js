import { NextResponse } from 'next/server';
import { captionLyrics } from '../../../lib/captions';
import { guesses, matchReading, sameArtist } from '../../../lib/lyricsMatch';
import { ytMusicLyrics } from '../../../lib/ytMusicLyrics';
import { corsHeaders, preflight } from '../../../lib/cors';

export const runtime = 'nodejs';

// Lyrics are only shown when they are provably this song:
//  - the title must be the same song (not merely similar),
//  - the artist must agree,
//  - timed lyrics must also fit this recording's length to within a second or so,
//    because a different edit drifts out of step.
// Anything less shows the words without timing, or nothing: never another song's words.
//
// Sources, best first:
//  1. LRCLIB timed lyrics that fit this recording
//  2. the uploader's own captions on this very video (when they are the song's words)
//  3. plain lyrics from LRCLIB or YouTube Music
const HEADERS = { 'User-Agent': 'SunGeet Music Player' };
const TIMED_TOLERANCE = 1.5; // seconds
const cache = new Map();

async function getJson(url, ms = 5000) {
  // One retry: a busy or rate-limited reply must not read as "no lyrics".
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(ms) });
      if (res.ok) return await res.json();
      if (res.status === 404) return null; // a clean "not found"
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 600));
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
    .filter((r) => {
      const reading = matchReading(r.trackName, readings);
      return reading && sameArtist(r.artistName, rawTitle, rawArtist, reading);
    });

  const gap = (r) => (duration > 0 ? Math.abs((r.duration || 0) - duration) : Infinity);
  const timed = candidates.filter((r) => r.syncedLyrics && gap(r) <= TIMED_TOLERANCE).sort((a, b) => gap(a) - gap(b))[0];
  const plain = (timed || candidates.find((r) => r.plainLyrics))?.plainLyrics || null;
  return { timed, plain, plainHit: candidates.find((r) => r.plainLyrics) };
}

const describe = (r) => `${r.trackName} — ${r.artistName} (${Math.round(r.duration || 0)}s)`;

async function find(id, title, artist, duration) {
  const [lr, ytm] = await Promise.all([lrclib(title, artist, duration), ytMusicLyrics(title, artist)]);
  const plain = lr.plain || ytm?.plain || null;

  if (lr.timed) {
    return { syncedLyrics: lr.timed.syncedLyrics, lyrics: plain, source: 'LRCLIB', match: describe(lr.timed) };
  }

  // Captions the uploader wrote are timed to this very video.
  const captions = id ? await captionLyrics(id, plain || '').catch(() => null) : null;
  if (captions) {
    return { syncedLyrics: captions.lrc, lyrics: plain, source: 'Uploader captions', match: `captions (${captions.language})` };
  }

  if (lr.plain) return { syncedLyrics: null, lyrics: lr.plain, source: 'LRCLIB', match: describe(lr.plainHit) };
  if (ytm) return { syncedLyrics: null, lyrics: ytm.plain, source: ytm.source, match: ytm.hit };
  return { syncedLyrics: null, lyrics: null, source: null };
}

export const OPTIONS = preflight;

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
  return NextResponse.json(result, { headers: corsHeaders });
}
