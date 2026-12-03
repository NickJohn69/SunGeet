// app/api/stream/route.js
import { NextResponse } from 'next/server';
import { execFileSync } from 'child_process';
import path from 'path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// High performance in-memory stream cache
const streamCache = new Map();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes TTL for stream URLs

function getCachedStream(videoId) {
  const cached = streamCache.get(videoId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.data;
  }
  streamCache.delete(videoId);
  return null;
}

function setCachedStream(videoId, data) {
  if (streamCache.size > 500) {
    const oldest = streamCache.keys().next().value;
    streamCache.delete(oldest);
  }
  streamCache.set(videoId, { data, timestamp: Date.now() });
}

// Innertube Singleton
let innertubePromise = null;
async function getInnertube() {
  if (!innertubePromise) {
    innertubePromise = (async () => {
      const { Innertube } = await import('youtubei.js');
      return await Innertube.create({ lang: 'en', location: 'US', retrieve_player: false });
    })();
  }
  return innertubePromise;
}

/**
 * GET /api/stream?q=<videoId> or ?id=<videoId>
 * High-speed, unthrottled stream extraction pipeline.
 */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get('q') || searchParams.get('id');

  if (!videoId) {
    return NextResponse.json({ error: 'videoId (q or id) query param required' }, { status: 400 });
  }

  // 1. Instant Cache Hit (< 1ms)
  const cached = getCachedStream(videoId);
  if (cached) {
    return NextResponse.json(cached);
  }

  const isWin = process.platform === 'win32';
  const binaryName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
  const binPath = path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', binaryName);
  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;

  // 2. Fast Strategy A: Direct yt-dlp -g (returns pure audio-only m4a) with android_music fallback
  const attempts = [
    ['--no-playlist', '--no-warnings', '--no-update', '--no-check-certificates', '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best', videoUrl],
    ['--no-playlist', '--no-warnings', '--no-update', '--no-check-certificates', '--extractor-args', 'youtube:player_client=android_music,android,web', '-g', '-f', 'bestaudio[ext=m4a]/bestaudio/best', videoUrl],
  ];

  for (const args of attempts) {
    try {
      const stdout = execFileSync(binPath, args, {
        timeout: 10000,
        encoding: 'utf-8',
      });

      const url = stdout.trim().split('\n')[0];
      if (url && url.startsWith('http')) {
        const result = {
          videoId,
          audioUrl: url,
          proxyUrl: `/api/stream-proxy?url=${encodeURIComponent(url)}&id=${videoId}`,
          chosen: { url, mimeType: 'audio/mp4', bitrate: 160 },
          durationSeconds: 0,
        };
        setCachedStream(videoId, result);
        return NextResponse.json(result);
      }
    } catch (err) {
      console.warn('[stream] Fast yt-dlp extraction notice:', err.message);
    }
  }

  // 3. Strategy B: Innertube decryption fallback
  try {
    const yt = await getInnertube();
    const info = await yt.getInfo(videoId);
    const chosen = info.chooseFormat({ type: 'audio', quality: 'best' });

    if (chosen && chosen.url) {
      const result = {
        videoId,
        audioUrl: chosen.url,
        proxyUrl: `/api/stream-proxy?url=${encodeURIComponent(chosen.url)}&id=${videoId}`,
        chosen: {
          url: chosen.url,
          mimeType: chosen.mime_type || 'audio/mp4',
          bitrate: chosen.bitrate || 128,
        },
        durationSeconds: info.basic_info?.duration || 0,
      };
      setCachedStream(videoId, result);
      return NextResponse.json(result);
    }
  } catch (err) {
    console.warn('[stream] Innertube extraction notice:', err.message);
  }

  // 4. Strategy C: Full yt-dlp dump-json fallback
  try {
    const stdout = execFileSync(binPath, [
      '--no-playlist',
      '--no-warnings',
      '--no-update',
      '--no-check-certificates',
      '--extractor-args', 'youtube:player_client=android_music,android,web',
      '--dump-json',
      videoUrl,
    ], {
      timeout: 15000,
      maxBuffer: 10 * 1024 * 1024,
      encoding: 'utf-8',
    });

    const output = JSON.parse(stdout);
    const formats = output.formats || [];
    const audioFormats = formats
      .filter(f => f.vcodec === 'none' && f.acodec !== 'none' && f.url)
      .sort((a, b) => (b.abr || b.tbr || 0) - (a.abr || a.tbr || 0));

    if (audioFormats.length > 0) {
      const chosen = audioFormats.find(f => f.ext === 'm4a') || audioFormats[0];
      const result = {
        videoId,
        audioUrl: chosen.url,
        proxyUrl: `/api/stream-proxy?url=${encodeURIComponent(chosen.url)}&id=${videoId}`,
        chosen: {
          url: chosen.url,
          mimeType: `audio/${chosen.ext || 'mp4'}`,
          bitrate: chosen.abr || chosen.tbr,
        },
        durationSeconds: output.duration || 0,
      };
      setCachedStream(videoId, result);
      return NextResponse.json(result);
    }
  } catch (err) {
    console.error('[stream] Full dump-json failed:', err.message);
  }

  return NextResponse.json(
    { error: 'All stream extraction methods failed for this video.' },
    { status: 500 }
  );
}
