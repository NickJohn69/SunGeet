// Server-only: turns a video's hand-written captions into LRC lyrics, for
// songs the lyrics database lacks.
import { videoInfo } from './youtubeStream';

const stamp = (ms) => {
  const s = ms / 1000;
  return `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]`;
};

// Only captions the uploader wrote, in the song's own language. Auto-generated
// captions are speech recognition: wrong words, so they are never shown as lyrics.
function pickTrack(info) {
  const manual = info.subtitles || {};
  const spoken = info.language?.split('-')[0];
  if (!spoken) return null;
  const key = Object.keys(manual).find((k) => k !== 'live_chat' && k.split('-')[0] === spoken);
  return key ? manual[key] : null;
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
