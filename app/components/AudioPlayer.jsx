// app/components/AudioPlayer.jsx
import { useEffect, useRef, useState } from 'react';

/**
 * AudioPlayer component
 * Props:
 *   videoId: YouTube video ID to stream
 *   title: optional display title
 *
 * The component fetches the best audio URL from the `/api/stream` endpoint
 * and plays it using an HTML5 <audio> element. It also registers a MediaSession
 * and wake locks so that playback continues in the background on mobile and desktop browsers.
 */
export default function AudioPlayer({ videoId, title, artist = 'SunGeet' }) {
  const audioRef = useRef(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [error, setError] = useState(null);

  // Fetch the audio URL when videoId changes
  useEffect(() => {
    if (!videoId) return;
    const fetchAudio = async () => {
      try {
        const res = await fetch(`/api/stream?q=${videoId}`);
        const data = await res.json();
        if (res.ok && (data.proxyUrl || data.audioUrl)) {
          setAudioUrl(data.proxyUrl || `/api/stream-proxy?url=${encodeURIComponent(data.audioUrl)}&id=${videoId}`);
          setError(null);
        } else {
          setError(data.error || 'Failed to get audio URL');
        }
      } catch (e) {
        setError(e.message);
      }
    };
    fetchAudio();
  }, [videoId]);

  // Setup Media Session for background playback on mobile & desktop
  useEffect(() => {
    if (!audioUrl) return;
    const audio = audioRef.current;
    if (!audio) return;

    const updateMediaSession = () => {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: title || 'SunGeet Track',
          artist: artist || 'SunGeet',
          album: 'SunGeet',
          artwork: [
            {
              src: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              sizes: '512x512',
              type: 'image/jpeg',
            },
          ],
        });
        navigator.mediaSession.setActionHandler('play', () => audio.play());
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('stop', () => audio.pause());
        navigator.mediaSession.setActionHandler('seekbackward', (details) => {
          audio.currentTime = Math.max(audio.currentTime - (details.seekOffset || 10), 0);
        });
        navigator.mediaSession.setActionHandler('seekforward', (details) => {
          audio.currentTime = Math.min(audio.currentTime + (details.seekOffset || 10), audio.duration || 0);
        });
      }
    };

    audio.addEventListener('play', updateMediaSession);
    return () => {
      audio.removeEventListener('play', updateMediaSession);
    };
  }, [audioUrl, videoId, title, artist]);

  if (error) {
    return <div style={{ color: '#fa2d48' }}>Audio error: {error}</div>;
  }

  return (
    <div>
      {audioUrl ? (
        <audio
          ref={audioRef}
          src={audioUrl}
          controls
          preload="auto"
          playsInline
          webkit-playsinline=""
          x-webkit-airplay="allow"
        />
      ) : (
        <p>Loading audio...</p>
      )}
    </div>
  );
}
