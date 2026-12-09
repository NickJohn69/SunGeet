'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { ChevronDown, ListMusic, ListPlus, Mic2 } from 'lucide-react';
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';
import SeekBar from './SeekBar';
import { PlayButton, RepeatButton, ShuffleButton, SkipButton, VolumeControl } from './Controls';
import { SongRow } from './ui';

function Queue({ song }) {
  const playlist = useStore((s) => s.playlist);
  const index = playlist.findIndex((s) => s.id === song.id);
  const upcoming = playlist.slice(index + 1, index + 31);

  return (
    <div className="h-full overflow-y-auto no-scrollbar overscroll-contain">
      <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-white/45 mb-3 px-2">Up next</h3>
      {upcoming.length === 0 ? (
        <p className="px-2 text-sm text-white/45">Similar songs will be queued automatically.</p>
      ) : (
        upcoming.map((item, i) => <SongRow key={item.id} song={item} index={i} />)
      )}
    </div>
  );
}

function Sheet({ song }) {
  const [showQueue, setShowQueue] = useState(false);
  const isPlaying = useStore((s) => s.isPlaying);
  const setOpen = useStore((s) => s.setNowPlayingOpen);
  const toggleLyricsMode = useStore((s) => s.toggleLyricsMode);
  const openPlaylistPicker = useStore((s) => s.openPlaylistPicker);
  const error = usePlayback((s) => s.error);
  const drag = useDragControls();

  useEffect(() => {
    const onKey = (e) => {
      const { isLyricsMode, pickerSong } = useStore.getState();
      if (e.key === 'Escape' && !isLyricsMode && !pickerSong) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setOpen]);

  const startDrag = (e) => drag.start(e);
  const action = 'flex flex-col items-center gap-1 min-w-16 py-2 rounded-2xl text-[11px] font-semibold transition-colors';
  const idle = 'text-white/65 hover:text-white hover:bg-white/10';

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
      className="fixed inset-0 z-[55] overflow-hidden bg-[#0b0910] text-white select-none"
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      exit={{ y: '100%' }}
      transition={{ type: 'spring', damping: 32, stiffness: 280 }}
      drag="y"
      dragControls={drag}
      dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0, bottom: 0.7 }}
      onDragEnd={(_, info) => {
        if (info.offset.y > 140 || info.velocity.y > 600) setOpen(false);
      }}
    >
      <AnimatePresence initial={false}>
        <motion.img
          key={song.id}
          src={song.thumbnail}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover scale-150 blur-3xl saturate-150"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.55 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8 }}
        />
      </AnimatePresence>
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/40 to-black/80" />

      <div className="relative h-full flex flex-col max-w-5xl mx-auto px-6 pt-[calc(var(--safe-t)+0.75rem)] pb-[calc(var(--safe-b)+1rem)]">
        <div onPointerDown={startDrag} className="flex items-center justify-between shrink-0 touch-none cursor-grab">
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="w-11 h-11 -ml-2 flex items-center justify-center rounded-full hover:bg-white/10">
            <ChevronDown size={26} />
          </button>
          <div className="w-10 h-1.5 rounded-full bg-white/30" />
          <div className="w-11" />
        </div>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:items-stretch lg:gap-14 lg:py-6">
          <div className="flex-1 min-h-0 py-4">
            {showQueue && (
              <div className="h-full lg:hidden">
                <Queue song={song} />
              </div>
            )}
            {/* Size container: the artwork is the largest square that fits. */}
            <div
              onPointerDown={startDrag}
              className={`w-full h-full items-center justify-center touch-none [container-type:size] ${showQueue ? 'hidden lg:flex' : 'flex'}`}
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.img
                  key={song.id}
                  src={song.thumbnail}
                  alt={song.title}
                  draggable={false}
                  initial={{ opacity: 0, scale: 0.7, rotate: -4 }}
                  animate={{ opacity: 1, scale: isPlaying ? 1 : 0.84, rotate: 0 }}
                  exit={{ opacity: 0, scale: 0.7, rotate: 4 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                  className="w-[min(100cqw,100cqh)] h-[min(100cqw,100cqh)] shrink-0 object-cover rounded-[2rem] border border-white/15 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]"
                />
              </AnimatePresence>
            </div>
          </div>

          <div className="w-full max-w-md mx-auto shrink-0 lg:shrink lg:flex-1 lg:min-h-0 flex flex-col justify-center gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-black tracking-tight line-clamp-2">{song.title}</h2>
              <p className={`text-base truncate ${error ? 'text-[#ff6b81]' : 'text-white/55'}`}>{error || song.author}</p>
            </div>

            <SeekBar layout="stacked" />

            <div className="flex items-center justify-between">
              <ShuffleButton />
              <SkipButton direction="previous" size={30} className="flex w-14 h-14" />
              <PlayButton size="lg" />
              <SkipButton direction="next" size={30} className="flex w-14 h-14" />
              <RepeatButton />
            </div>

            {/* Phones use hardware volume buttons (and iOS ignores web volume). */}
            <VolumeControl className="hidden [@media(pointer:fine)]:flex" />

            <div className="liquid-glass flex items-center justify-around rounded-3xl p-1.5 mt-1">
              <button type="button" onClick={toggleLyricsMode} className={`${action} ${idle}`}>
                <Mic2 size={19} /> Lyrics
              </button>
              <button type="button" onClick={() => openPlaylistPicker(song)} className={`${action} ${idle}`}>
                <ListPlus size={19} /> Save
              </button>
              <button type="button" onClick={() => setShowQueue((v) => !v)} aria-pressed={showQueue} className={`${action} lg:hidden ${showQueue ? 'bg-white/15 text-white' : idle}`}>
                <ListMusic size={19} /> Queue
              </button>
            </div>

            <div className="hidden lg:block flex-1 min-h-0 mt-3">
              <Queue song={song} />
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function NowPlaying() {
  const isOpen = useStore((s) => s.isNowPlayingOpen);
  const song = useStore((s) => s.currentSong);
  return <AnimatePresence>{isOpen && song && <Sheet song={song} />}</AnimatePresence>;
}
