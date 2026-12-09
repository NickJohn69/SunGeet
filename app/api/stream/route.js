import { NextResponse } from 'next/server';
import { resolveAudioUrl, isVideoId } from '../../../lib/youtubeStream';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET /api/stream?id=<videoId> — tells the client where to stream a track from. */
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const videoId = searchParams.get('id') || searchParams.get('q');

  if (!isVideoId(videoId)) {
    return NextResponse.json({ error: 'A valid video id is required' }, { status: 400 });
  }
  if (!(await resolveAudioUrl(videoId))) {
    return NextResponse.json({ error: 'Could not resolve audio for this track' }, { status: 502 });
  }
  return NextResponse.json({ videoId, proxyUrl: `/api/stream-proxy?id=${videoId}` });
}
