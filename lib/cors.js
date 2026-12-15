// The site may be served from a different origin than the stream server.
// Set STREAM_ALLOWED_ORIGIN to your site's URL to restrict who can use this server.
const allowed = process.env.STREAM_ALLOWED_ORIGIN || '*';

export const corsHeaders = {
  'Access-Control-Allow-Origin': allowed,
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range',
  'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
};

export const preflight = () => new Response(null, { status: 204, headers: corsHeaders });
