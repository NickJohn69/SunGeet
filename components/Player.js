'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronUp, ListPlus, Mic2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';
import { initAudioEngine, seekBy, togglePlay } from '../lib/audioEngine';
import SeekBar from './SeekBar';
import NowPlaying from './NowPlaying';
import { PlayButton, RepeatButton, ShuffleButton, SkipButton, VolumeControl } from './Controls';
import { useMounted } from './ui';

function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const store = useStore.getState();
      if (!store.currentSong) return;

      if (e.key === ' ') {
        // A focused button already handles space itself.
        if (el.closest?.('button, a, [role="slider"]')) return;
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        seekBy(5);
      } else if (e.key === 'ArrowLeft') {
        seekBy(-5);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.key === 'ArrowUp' ? 0.1 : -0.1;
        store.setVolume(Math.max(0, Math.min(1, store.volume + step)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

function MiniProgress() {
  const ratio = usePlayback((s) => (s.duration > 0 ? Math.min(1, s.currentTime / s.duration) : 0));
  return (
    <div className="absolute bottom-0 left-6 right-6 h-[2px] rounded-full bg-white/10 overflow-hidden lg:hidden">
      <div
        className="h-full w-full origin-left bg-gradient-to-r from-[#fa2d48] to-[#b27bff] transition-transform duration-300 ease-linear"
        style={{ transform: `scaleX(${ratio})` }}
      />
    </div>
  );
}

function TrackInfo({ song }) {
  const error = usePlayback((s) => s.error);
  const isPlaying = useStore((s) => s.isPlaying);
  const setNowPlayingOpen = useStore((s) => s.setNowPlayingOpen);

  return (
    <button type="button" onClick={() => setNowPlayingOpen(true)} aria-label="Open now playing" className="group flex flex-1 items-center gap-3 min-w-0 text-left">
      <span className="relative w-12 h-12 lg:w-14 lg:h-14 shrink-0">
        <motion.img
          key={song.id}
          src={song.thumbnail}
          alt=""
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: isPlaying ? 1 : 0.9 }}
          transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          className="w-full h-full object-cover rounded-2xl shadow-lg"
        />
        <span className="absolute inset-0 rounded-2xl bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
          <ChevronUp size={20} />
        </span>
      </span>
      <motion.span key={`info-${song.id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="min-w-0">
        <span className="block text-[13px] lg:text-sm font-bold truncate">{song.title}</span>
        <span className={`block text-xs truncate ${error ? 'text-[#ff6b81]' : 'text-white/50'}`}>{error || song.author}</span>
      </motion.span>
    </button>
  );
}

export default function Player() {
  const mounted = useMounted();
  const isWall = usePathname() === '/'; // the record wall has its own controls
  const currentSong = useStore((s) => s.currentSong);
  const isSidebarOpen = useStore((s) => s.isSidebarOpen);
  const fetchPlaylists = useStore((s) => s.fetchPlaylists);
  const toggleLyricsMode = useStore((s) => s.toggleLyricsMode);
  const openPlaylistPicker = useStore((s) => s.openPlaylistPicker);

  useKeyboardShortcuts();

  useEffect(() => {
    initAudioEngine();
  }, []);

  useEffect(() => {
    fetchPlaylists();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) fetchPlaylists();
    });
    return () => subscription?.unsubscribe?.();
  }, [fetchPlaylists]);

  if (!mounted) return null;

  const iconButton = 'flex w-10 h-10 shrink-0 items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10 transition-colors';

  return (
    <>
      <AnimatePresence>
        {currentSong && !isWall && (
          <motion.div
            initial={{ y: 120, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 120, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            className={`fixed z-50 left-2 right-2 bottom-[calc(var(--tabbar-h)+var(--safe-b)+1rem)] lg:bottom-3 lg:right-3 select-none transition-[left] duration-500 ${
              isSidebarOpen ? 'lg:left-[17.5rem]' : 'lg:left-[6.5rem]'
            }`}
          >
            <div className="liquid-glass rounded-[1.75rem] px-2.5 py-2 lg:px-4 lg:py-2.5">
              <div className="flex items-center gap-1 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-5">
                <TrackInfo song={currentSong} />

                <div className="flex flex-col items-center shrink-0 lg:shrink lg:min-w-0">
                  <div className="flex items-center gap-1 lg:gap-3">
                    <span className="hidden lg:flex"><ShuffleButton /></span>
                    <SkipButton direction="previous" className="hidden sm:flex w-11 h-11" />
                    <PlayButton />
                    <SkipButton direction="next" />
                    <span className="hidden lg:flex"><RepeatButton /></span>
                  </div>
                  <div className="hidden lg:block w-full max-w-xl">
                    <SeekBar />
                  </div>
                </div>

                <div className="hidden lg:flex items-center justify-end gap-1 min-w-0">
                  <button type="button" onClick={() => openPlaylistPicker(currentSong)} aria-label="Add to playlist" title="Add to playlist" className={iconButton}>
                    <ListPlus size={19} />
                  </button>
                  <button type="button" onClick={toggleLyricsMode} aria-label="Lyrics" title="Lyrics" className={iconButton}>
                    <Mic2 size={18} />
                  </button>
                  <VolumeControl className="hidden xl:flex w-36" />
                </div>
              </div>
              <MiniProgress />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <NowPlaying />
    </>
  );
}
