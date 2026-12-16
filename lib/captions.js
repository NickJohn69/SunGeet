// Server-only: turns a video's hand-written captions into timed lyrics. Captions are
// timed to this exact video, which makes them the best clock there is, but only when
// they are the song's words and not a translation of them.
import { videoInfo } from './youtubeStream';
import { isNonLatin, overlap } from './lyricsMatch';

const stamp = (ms) => {
  const s = ms / 1000;
  return `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]`;
};

// Songs from these regions are normally sung in the regional language and subtitled in
// English; YouTube still lists the video's language as English.
const REGIONAL = new Set(['ne', 'hi']);

/**
 * Which caption track holds the lyrics? Never auto-generated captions (speech
 * recognition gets the words wrong). Returns [language, formats, needsProof].
 */
function pickTrack(info) {
  const manual = Object.entries(info.subtitles || {}).filter(([key]) => key !== 'live_chat');
  const base = (key) => key.split('-')[0];

  const regional = manual.find(([key]) => REGIONAL.has(base(key)));
  if (regional) return [regional[0], regional[1], false];

  // English captions might be the lyrics (an English song) or a translation of a song in
  // another language. Only a text from somewhere else can tell: it must prove them.
  const english = manual.find(([key]) => base(key) === 'en');
  if (english) return [english[0], english[1], true];

  const spoken = info.language?.split('-')[0];
  const own = spoken && manual.find(([key]) => base(key) === spoken);
  return own ? [own[0], own[1], false] : null;
}

/**
 * @param referenceText plain lyrics of the same song from another provider, if any
 * @returns { lrc, language } or null
 */
export async function captionLyrics(id, referenceText = '') {
  const info = await videoInfo(id);
  const picked = info && pickTrack(info);
  const url = picked?.[1].find((f) => f.ext === 'json3')?.url;
  if (!url) return null;

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const { events = [] } = await res.json();

  const lines = [];
  for (const event of events) {
    const text = (event.segs || [])
      .map((seg) => seg.utf8)
      .join('')
      .replace(/\[[^\]]*\]|[♪♫]/g, '') // [Music], [Applause], note marks
      .replace(/\s+/g, ' ')
      .trim();
    if (text && text !== lines.at(-1)?.text) lines.push({ at: event.tStartMs, text });
  }
  // A handful of stray words is not a transcript.
  if (lines.length < 8) return null;

  const text = lines.map((l) => l.text).join(' ');
  if (picked[2]) {
    // Unproven English: it must share most of its words with another source's lyrics.
    if (!referenceText || isNonLatin(referenceText) || overlap(text, referenceText) < 0.5) return null;
  }
  return { lrc: lines.map((l) => stamp(l.at) + l.text).join('\n'), language: picked[0] };
}
