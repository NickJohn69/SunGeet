// Server-only: turns a video's captions into LRC lyrics. Used when no lyrics
// database has the song. Hand-written captions first, then auto-generated ones.
import { videoInfo } from './youtubeStream';

const stamp = (ms) => {
  const s = ms / 1000;
  return `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]`;
};

function pickTrack(info) {
  const manual = info.subtitles || {};
  const auto = info.automatic_captions || {};
  const spoken = info.language?.split('-')[0];

  const manualKeys = Object.keys(manual).filter((k) => k !== 'live_chat');
  const wanted = [spoken, 'en', 'ne', 'hi'].filter(Boolean);
  const manualKey = wanted.map((w) => manualKeys.find((k) => k.split('-')[0] === w)).find(Boolean) || manualKeys[0];
  if (manualKey) return manual[manualKey];

  // Auto captions also offer machine translations: take only the original.
  const autoKey = Object.keys(auto).find((k) => k.endsWith('-orig')) || (spoken && auto[spoken] ? spoken : null);
  return autoKey ? auto[autoKey] : null;
}

export async function captionLyrics(id) {
  const info = await videoInfo(id);
  const url = info && pickTrack(info)?.find((f) => f.ext === 'json3')?.url;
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
  return lines.length < 8 ? null : lines.map((l) => stamp(l.at) + l.text).join('\n');
}
