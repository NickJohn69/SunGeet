// Shared text matching for lyrics providers. The rule everywhere: when unsure it is
// the same song, say no. Wrong lyrics are worse than none.

const NOISE = /\b(official|full|video|audio|lyric(s|al)?|music|song|hd|[248]k|1080p|visuali[sz]er|latest|new|version|cover|remix|slowed|reverb|trending|studio|live|(19|20)\d\d)\b/gi;

const fold = (text = '') => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
export const words = (text = '') => fold(text).match(/[\p{L}\p{N}]+/gu) || [];

export const tidy = (text = '') =>
  text
    .replace(/[([{][^)\]}]*[)\]}]/g, ' ')
    .replace(/[^\p{L}\p{M}\p{N}'’&,. /-]/gu, ' ')
    .replace(NOISE, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s\-,.]+|[\s\-,.]+$/g, '');

/** Likely [track, artist] readings of a video title such as "Artist - Song | Film". */
export function guesses(rawTitle, rawArtist) {
  const channel = tidy(rawArtist.replace(/\s*-\s*Topic$|VEVO$/i, ''));
  const [head] = rawTitle.split(/\s*[|｜]\s*/);
  const parts = head.split(/\s+[-–—:]\s+/).map(tidy).filter(Boolean);
  const readings = parts.length > 1 ? [[parts[1], parts[0]], [parts[0], parts[1]], [parts[0], channel]] : [[parts[0] || tidy(rawTitle), channel]];
  // "Kasari / कसरी": either half names the song.
  return readings.flatMap(([track, artist]) => [[track, artist], ...track.split(/\s*\/\s*/).filter((p) => p !== track).map((p) => [p, artist])]).filter(([track]) => track);
}

/** The reading whose track is this candidate title (words agree almost completely), or null. */
export function matchReading(candidateTitle, readings) {
  const a = new Set(words(tidy(candidateTitle)));
  if (!a.size) return null;
  return (
    readings.find(([track]) => {
      const b = new Set(words(track));
      if (!b.size) return false;
      const shared = [...a].filter((w) => b.has(w)).length;
      return shared / Math.max(a.size, b.size) >= 0.85;
    }) || null
  );
}

/**
 * The candidate's artist must appear in the video's title or channel. Words that are
 * part of the song's own name don't count: they would let any song with a common word
 * in its title match.
 */
export function sameArtist(candidateArtist, rawTitle, rawArtist, reading) {
  const own = new Set(words(reading?.[0] || ''));
  const ours = new Set(words(`${rawTitle} ${rawArtist}`).filter((w) => w.length > 2 && !own.has(w)));
  return words(candidateArtist).some((w) => w.length > 2 && ours.has(w));
}

/** How much of the smaller text's vocabulary the other shares (0–1). */
export function overlap(a, b) {
  const x = new Set(words(a).filter((w) => w.length > 2));
  const y = new Set(words(b).filter((w) => w.length > 2));
  if (!x.size || !y.size) return 0;
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.min(x.size, y.size);
}

export const isNonLatin = (text = '') => {
  const letters = text.match(/\p{L}/gu) || [];
  if (!letters.length) return false;
  return letters.filter((c) => !/\p{Script=Latin}/u.test(c)).length / letters.length > 0.6;
};
