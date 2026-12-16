// Server-only: plain lyrics from YouTube Music (supplied there by LyricFind / Musixmatch).
// Only the catalogue entry that is verifiably this song is used.
import { Innertube, Log } from 'youtubei.js';
import { guesses, matchReading, sameArtist } from './lyricsMatch';

Log.setLevel(Log.Level.NONE); // the library logs every harmless parse hiccup

let client = null;
const getClient = () => (client ||= Innertube.create({ lang: 'en', location: 'US', retrieve_player: false }));

export async function ytMusicLyrics(rawTitle, rawArtist) {
  const readings = guesses(rawTitle, rawArtist);
  const queries = [...new Set(readings.slice(0, 3).map(([track, artist]) => `${track} ${artist}`.trim()))].slice(0, 2);

  try {
    const yt = await getClient();
    for (const query of queries) {
      const results = await yt.music.search(query, { type: 'song' });
      for (const item of (results.songs?.contents || []).slice(0, 5)) {
        const reading = matchReading(item.title || '', readings);
        const artists = (item.artists || []).map((a) => a.name).join(' ');
        if (!reading || !sameArtist(artists, rawTitle, rawArtist, reading)) continue;

        const lyrics = await yt.music.getLyrics(item.id).catch(() => null);
        const text = lyrics?.description?.text?.trim();
        if (text && text.length > 40) {
          return { plain: text, hit: `${item.title} — ${artists}`, source: lyrics.footer?.text?.replace(/^Source:\s*/i, '') || 'YouTube Music' };
        }
      }
    }
  } catch (err) {
    console.warn('[lyrics] YouTube Music failed:', err.message);
  }
  return null;
}
