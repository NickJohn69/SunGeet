import { NextResponse } from 'next/server';
import { resolveAudioUrl, isVideoId, failureInfo } from '../../../lib/youtubeStream';
import { corsHeaders, preflight } from '../../../lib/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/stream?id=<videoId> — tells the client where to stream a track from. */
export const OPTIONS = preflight;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get('id') || searchParams.get('q');

  if (!isVideoId(videoId)) {
    return NextResponse.json({ error: 'A valid video id is required' }, { status: 400, headers: corsHeaders });
  }
  if (!(await resolveAudioUrl(videoId))) {
    const { code, message } = failureInfo(videoId);
    return NextResponse.json({ error: message, code }, { status: 502, headers: corsHeaders });
  }
  return NextResponse.json({ videoId, proxyUrl: `/api/stream-proxy?id=${videoId}` }, { headers: corsHeaders });
}
