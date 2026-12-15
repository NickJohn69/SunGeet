// Where audio is streamed from. Empty means this same server.
// Set NEXT_PUBLIC_STREAM_ORIGIN when the site is hosted somewhere YouTube blocks
// (e.g. Vercel) and streaming runs on a separate machine instead.
export const STREAM_ORIGIN = (process.env.NEXT_PUBLIC_STREAM_ORIGIN || '').replace(/\/+$/, '');

export const streamUrl = (id, query = '') =>
  `${STREAM_ORIGIN}/api/stream-proxy?id=${encodeURIComponent(id)}${query}`;

export const streamInfoUrl = (id) => `${STREAM_ORIGIN}/api/stream?id=${encodeURIComponent(id)}`;
