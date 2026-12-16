// Where audio is streamed from. Empty means this same server.
// Set NEXT_PUBLIC_STREAM_ORIGIN when the site is hosted somewhere YouTube blocks
// (e.g. Vercel) and streaming runs on a separate machine instead.
export const STREAM_ORIGIN = (process.env.NEXT_PUBLIC_STREAM_ORIGIN || '').replace(/\/+$/, '');

export const streamUrl = (id, query = '') =>
  `${STREAM_ORIGIN}/api/stream-proxy?id=${encodeURIComponent(id)}${query}`;

// Lyrics are looked up on the same server that streams: it can read a video's captions,
// which YouTube blocks on hosts like Vercel.
export const lyricsUrl = (query) => `${STREAM_ORIGIN}/api/lyrics?${query}`;

export const streamInfoUrl = (id) => `${STREAM_ORIGIN}/api/stream?id=${encodeURIComponent(id)}`;

// YouTube's own player is only used when this is switched on. It has to be shown on
// screen while it plays, so it is off by default: songs then play only through the
// stream server and no YouTube player is ever created or displayed.
export const YT_FALLBACK = process.env.NEXT_PUBLIC_YT_FALLBACK === 'on';
