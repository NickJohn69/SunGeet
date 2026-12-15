// Streams audio from YouTube's CDN through this server.
//
// YouTube throttles a single open-ended download to roughly playback speed, but
// serves bounded byte ranges at full speed. So we pull the file upstream in
// ranged chunks and pipe them to the browser as one continuous response. The
// phone buffers far ahead, which is what keeps music going with the screen off.
import { resolveAudioUrl, isVideoId } from '../../../lib/youtubeStream';
import { corsHeaders, preflight } from '../../../lib/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CHUNK = 1024 * 1024;
const UPSTREAM_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Accept-Encoding': 'identity',
  Referer: 'https://www.youtube.com/',
};

function parseRange(header) {
  const match = /^bytes=(\d*)-(\d*)/.exec(header || '');
  if (!match || (!match[1] && !match[2])) return null;
  return {
    start: match[1] ? Number(match[1]) : null,
    end: match[2] ? Number(match[2]) : null,
  };
}

export const OPTIONS = preflight;

export async function GET(request) {
  const response = await handle(request);
  for (const [key, value] of Object.entries(corsHeaders)) response.headers.set(key, value);
  return response;
}

async function handle(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') || searchParams.get('q');

  if (!isVideoId(id)) {
    return new Response('A valid video id is required', { status: 400 });
  }

  let url = await resolveAudioUrl(id);
  if (!url) return new Response('Could not resolve audio for this track', { status: 502 });

  // Pre-resolve the next track so the hand-off is near instant.
  if (searchParams.has('warm')) return new Response(null, { status: 204 });

  const fetchRange = async (from, to) => {
    const attempt = () =>
      fetch(url, {
        headers: { ...UPSTREAM_HEADERS, Range: `bytes=${from}-${to}` },
        signal: request.signal,
        cache: 'no-store',
      });

    let res = await attempt();
    if (res.status === 403 || res.status === 410) {
      const next = await resolveAudioUrl(id, { fresh: true });
      if (next) {
        url = next;
        res = await attempt();
      }
    }
    return res;
  };

  try {
    const range = parseRange(request.headers.get('range'));
    let start = range?.start ?? 0;
    // Suffix ranges ("bytes=-500") need the total size first.
    const suffix = range && range.start === null ? range.end : null;
    if (suffix !== null) {
      const probe = await fetchRange(0, 0);
      const size = Number(probe.headers.get('content-range')?.split('/')[1]);
      await probe.body?.cancel();
      if (!size) return new Response('Upstream error', { status: 502 });
      start = Math.max(0, size - suffix);
    }
    const requestedEnd = suffix !== null ? null : range?.end ?? null;

    const firstEnd = Math.min(start + CHUNK - 1, requestedEnd ?? Infinity);
    const first = await fetchRange(start, firstEnd);

    if (first.status === 416) return new Response(null, { status: 416 });
    const total = Number(first.headers.get('content-range')?.split('/')[1]);
    if (first.status !== 206 || !total) {
      console.error('[stream-proxy] upstream status', first.status);
      await first.body?.cancel();
      return new Response('Upstream error', { status: 502 });
    }

    const end = Math.min(requestedEnd ?? total - 1, total - 1);
    let reader = first.body.getReader();
    let offset = start;

    const body = new ReadableStream({
      async pull(controller) {
        for (;;) {
          const { done, value } = await reader.read();
          if (!done) {
            offset += value.byteLength;
            controller.enqueue(value);
            return;
          }
          if (offset > end) {
            controller.close();
            return;
          }
          const res = await fetchRange(offset, Math.min(offset + CHUNK - 1, end));
          if (res.status !== 206) throw new Error(`Upstream status ${res.status} at byte ${offset}`);
          reader = res.body.getReader();
        }
      },
      cancel() {
        return reader.cancel();
      },
    });

    let type = first.headers.get('content-type') || 'audio/mp4';
    if (type.startsWith('video/')) type = type.replace('video/', 'audio/');

    const headers = {
      'Content-Type': type,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-cache',
    };
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

    return new Response(body, { status: range ? 206 : 200, headers });
  } catch (err) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    console.error('[stream-proxy]', err.message);
    return new Response('Stream error', { status: 502 });
  }
}
