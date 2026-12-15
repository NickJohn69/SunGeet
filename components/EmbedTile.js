'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';
import { registerEmbedHost } from '../lib/audioEngine';
import { YT_FALLBACK } from '../lib/streamOrigin';

// YouTube's rules require its player to stay visible (at least 200×200) while it
// plays, so it can't be hidden behind the app. It is always mounted, so the engine
// can prepare it, but only shown when a song is actually playing through it.
export default function EmbedTile() {
  // Off by default: nothing from YouTube is created or shown.
  if (!YT_FALLBACK) return null;
  return <Tile />;
}

function Tile() {
  const host = useRef(null);
  const mode = usePlayback((s) => s.mode);
  const songId = useStore((s) => s.currentSong?.id);
  const sheetOpen = useStore((s) => s.isNowPlayingOpen);
  const setIsPlaying = useStore((s) => s.setIsPlaying);
  const [dismissed, setDismissed] = useState(null); // the song it was closed for

  useEffect(() => {
    registerEmbedHost(host.current);
    return () => registerEmbedHost(null);
  }, []);

  const visible = mode === 'embed' && Boolean(songId) && dismissed !== songId;

  return (
    <div
      className={`fixed z-[70] w-[min(356px,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-white/15 bg-black shadow-2xl transition-opacity duration-300 ${
        visible ? 'opacity-100' : 'pointer-events-none invisible opacity-0'
      } ${
        sheetOpen
          ? 'left-1/2 top-[calc(var(--safe-t)+4.25rem)] -translate-x-1/2 lg:left-[max(1.5rem,calc(50%-31rem))] lg:top-1/2 lg:-translate-y-1/2 lg:translate-x-0'
          : 'right-2 bottom-[calc(var(--tabbar-h)+var(--safe-b)+6.25rem)] lg:right-4 lg:bottom-28'
      }`}
    >
      <div className="flex items-center justify-between bg-black/80 px-3 py-1 text-[10px] font-semibold text-white/60">
        <span>Playing from YouTube · pauses when the screen locks</span>
        <button
          type="button"
          aria-label="Close video and stop"
          onClick={() => {
            setIsPlaying(false);
            setDismissed(songId);
          }}
          className="-mr-1 flex h-6 w-6 items-center justify-center rounded-full hover:bg-white/15"
        >
          <X size={13} />
        </button>
      </div>
      <div ref={host} className="aspect-video w-full [&_iframe]:h-full [&_iframe]:w-full" />
    </div>
  );
}
