import { Innertube } from 'youtubei.js';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

let yt = null;

async function getYT() {
  if (!yt) {
    yt = await Innertube.create({
      lang: 'en',
      location: 'US',
      retrieve_player: false,
    });
  }
  return yt;
}

/**
 * Searches using YouTube Data API v3 if API key is provided
 */
async function searchWithYouTubeAPI(query, apiKey, type = 'video') {
  const searchType = type === 'artist' ? 'channel' : 'video';
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=25&q=${encodeURIComponent(query)}&type=${searchType}&key=${apiKey}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube API error status: ${res.status}`);
  }

  const data = await res.json();
  const items = data.items || [];

  if (type === 'artist') {
    return items.map(item => ({
      id: item.id.channelId,
      name: item.snippet.title,
      thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url || '',
      subscribers: 'Artist',
    }));
  }

  return items.map(item => ({
    id: item.id.videoId,
    title: item.snippet.title,
    thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg`,
    duration: '3:30',
    durationSeconds: 210,
    author: item.snippet.channelTitle || 'Artist',
  })).filter(v => v.id);
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q');
  const type = searchParams.get('type') || 'video';

  if (!q) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 });
  }

  const apiKey = process.env.YOUTUBE_API_KEY || process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;

  // Try YouTube Data API v3 first if API key is set
  if (apiKey) {
    try {
      const results = await searchWithYouTubeAPI(q, apiKey, type);
      if (results && results.length > 0) {
        return NextResponse.json(results);
      }
    } catch (err) {
      console.warn('[Search] YouTube Data API failed, falling back to Innertube:', err.message);
    }
  }

  // Fallback to Innertube
  try {
    const youtube = await getYT();

    // Artist Search (Channels)
    if (type === 'artist') {
      const results = await youtube.search(q, { type: 'channel' });
      const channels = (results.channels || [])
        .filter(c => {
          const badges = c.author?.badges || [];
          return badges.some(b => 
            b.tooltip?.includes('Official Artist Channel') || 
            b.label?.includes('Official Artist Channel') ||
            b.style === 'BADGE_STYLE_TYPE_VERIFIED_ARTIST' ||
            b.icon_type === 'OFFICIAL_ARTIST'
          );
        })
        .map(c => {
          let thumbnail = '';
          const thumbs = c.author?.thumbnails || c.thumbnails || (c.thumbnail?.thumbnails) || [];
          if (thumbs && thumbs.length > 0) {
            thumbnail = thumbs[thumbs.length - 1].url || thumbs[0].url;
          } else if (c.thumbnail?.url) {
            thumbnail = c.thumbnail.url;
          }
          if (thumbnail && thumbnail.startsWith('//')) {
            thumbnail = `https:${thumbnail}`;
          }
          return {
            id: c.id,
            name: c.author?.name || c.title?.text || 'Unknown Artist',
            thumbnail: thumbnail,
            subscribers: c.subscriber_count?.text || c.subscribers?.text || 'Artist',
          };
        });
      
      if (channels.length === 0 && results.channels?.length > 0) {
         const top = results.channels[0];
         let thumbnail = '';
         const thumbs = top.author?.thumbnails || top.thumbnails || [];
         if (thumbs.length > 0) thumbnail = thumbs[thumbs.length - 1].url;
         
         return NextResponse.json([{
            id: top.id,
            name: top.author?.name || top.title?.text || 'Unknown Artist',
            thumbnail: thumbnail.startsWith('//') ? `https:${thumbnail}` : thumbnail,
            subscribers: top.subscriber_count?.text || 'Artist'
         }]);
      }
      
      return NextResponse.json(channels);
    }

    // Default Video/Song Search
    const results = await youtube.search(q, { type: 'video' });
    const videos = (results.videos || []).slice(0, 30).map(v => {
      const videoId = v.id || v.video_id || '';
      const title = v.title?.text || v.title?.toString() || 'Unknown Title';
      const authorName = v.author?.name || v.author?.text || 'Unknown Artist';
      
      let thumbnail = '';
      if (v.thumbnails && v.thumbnails.length > 0) {
        thumbnail = v.thumbnails[v.thumbnails.length - 1].url || v.thumbnails[0].url;
      } else if (v.thumbnail?.url) {
        thumbnail = v.thumbnail.url;
      } else {
        thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      }

      // Live streams have no length.
      const durationText = v.duration?.seconds ? v.duration.text : '';
      const durationSeconds = v.duration?.seconds || 0;

      return {
        id: videoId,
        title,
        thumbnail,
        duration: durationText,
        durationSeconds,
        author: authorName,
      };
    }).filter(v => v.id && v.durationSeconds); // live streams can't be proxied

    return NextResponse.json(videos);
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json({ error: 'Failed to search videos' }, { status: 500 });
  }
}
