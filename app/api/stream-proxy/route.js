// app/api/stream-proxy/route.js
// Proxies audio data from YouTube CDN through our server to avoid CORS issues.
// Enables seamless seeking, full song playback without 30s timeouts, and background playback.
import { NextResponse } from 'next/server';
import { execFileSync } from 'child_process';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// In-memory stream cache to avoid re-extracting stream URLs repeatedly
const streamCache = new Map();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

function getCachedUrl(id) {
  const cached = streamCache.get(id);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.url;
  }
  streamCache.delete(id);
  return null;
}

function setCachedUrl(id, url) {
  if (streamCache.size > 500) {
    const oldest = streamCache.keys().next().value;
    streamCache.delete(oldest);
  }
  streamCache.set(id, { url, timestamp: Date.now() });
}

function extractStreamUrl(videoId) {
  const cached = getCachedUrl(videoId);
  if (cached) return cached;

  const isWin = process.platform === 'win32';
  const binaryName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
  const binPath = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', binaryName);
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // Try default client first (returns pure audio-only m4a itag=140), then fallback to android_music/android/web
  const attempts = [
    ['--no-playlist', '--no-warnings', '--no-update', '--no-check-certificates', '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best', videoUrl],
    ['--no-playlist', '--no-warnings', '--no-update', '--no-check-certificates', '--extractor-args', 'youtube:player_client=android_music,android,web', '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best', videoUrl],
  ];

  for (const args of attempts) {
    try {
      const stdout = execFileSync(binPath, args, {
        timeout: 12000,
        encoding: 'utf-8',
      });

      const url = stdout.trim().split('\n')[0];
      if (url && url.startsWith('http')) {
        setCachedUrl(videoId, url);
        return url;
      }
    } catch (e) {
      console.warn(`[stream-proxy] Extraction attempt notice for ${videoId}:`, e.message);
    }
  }
  return null;
}

async function handleProxyRequest(request, method = 'GET') {
  const { searchParams } = new URL(request.url);
  let audioUrl = searchParams.get('url');
  const videoId = searchParams.get('id') || searchParams.get('q');

  // If videoId is provided directly, resolve or extract stream URL on the fly
  if (!audioUrl && videoId) {
    audioUrl = extractStreamUrl(videoId);
  }

  if (!audioUrl) {
    return new Response('Missing url or valid id parameter', { status: 400 });
  }

  try {
    const rangeHeader = request.headers.get('range');
    const upstreamHeaders = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'identity',
      'Referer': 'https://www.youtube.com/',
      'Origin': 'https://www.youtube.com',
    };

    if (rangeHeader) {
      upstreamHeaders['Range'] = rangeHeader;
    }

    let upstreamRes = await fetch(audioUrl, {
      method,
      headers: upstreamHeaders,
      signal: request.signal,
    });

    // If upstream URL expired (403 Forbidden or 410 Gone) and videoId is known, re-extract and retry once
    if ((upstreamRes.status === 403 || upstreamRes.status === 410) && videoId) {
      streamCache.delete(videoId);
      const freshUrl = extractStreamUrl(videoId);
      if (freshUrl && freshUrl !== audioUrl) {
        audioUrl = freshUrl;
        upstreamRes = await fetch(audioUrl, {
          method,
          headers: upstreamHeaders,
          signal: request.signal,
        });
      }
    }

    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      console.error('[stream-proxy] Upstream error:', upstreamRes.status, upstreamRes.statusText);
      return new Response(`Upstream fetch failed: ${upstreamRes.status}`, { status: upstreamRes.status });
    }

    // Determine correct audio MIME type
    let rawType = upstreamRes.headers.get('content-type') || 'audio/mp4';
    if (rawType.startsWith('video/')) {
      rawType = rawType.replace('video/', 'audio/');
    }

    const contentLength = upstreamRes.headers.get('content-length');
    const contentRange = upstreamRes.headers.get('content-range');
    const acceptRanges = upstreamRes.headers.get('accept-ranges') || 'bytes';

    const responseHeaders = {
      'Content-Type': rawType,
      'Accept-Ranges': acceptRanges,
      'Vary': 'Range',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Range, Accept-Encoding',
      'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length, Content-Type',
      'Cache-Control': 'no-store',
    };

    if (contentLength) responseHeaders['Content-Length'] = contentLength;
    if (contentRange) responseHeaders['Content-Range'] = contentRange;

    return new Response(method === 'HEAD' ? null : upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  } catch (err) {
    if (err.name === 'AbortError' || request.signal?.aborted) {
      return new Response(null, { status: 499 });
    }
    console.error('[stream-proxy] Stream proxy error:', err.message);
    return new Response(`Stream error: ${err.message}`, { status: 500 });
  }
}

export async function GET(request) {
  return handleProxyRequest(request, 'GET');
}

export async function HEAD(request) {
  return handleProxyRequest(request, 'HEAD');
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Accept-Encoding',
      'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length, Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}
