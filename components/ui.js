'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ListPlus, Pause, Play, X } from 'lucide-react';
import useStore from '../store/useStore';

export const useMounted = () =>
  useSyncExternalStore(() => () => {}, () => true, () => false);

export function Equalizer({ paused = false, className = 'h-4' }) {
  return (
    <span className={`flex items-end gap-[2px] ${className}`} aria-hidden="true">
      {[0, 0.25, 0.5].map((delay) => (
        <span
          key={delay}
          className="eq-bar"
          style={{ animationDelay: `${delay}s`, animationPlayState: paused ? 'paused' : 'running' }}
        />
      ))}
    </span>
  );
}

export function Page({ children }) {
  return <div className="px-4 sm:px-6 lg:px-8 pt-6 lg:pt-10 pb-8 max-w-[1600px] mx-auto text-white">{children}</div>;
}

export function PageHeader({ eyebrow, title, action }) {
  return (
    <div className="mb-8 lg:mb-10 flex flex-wrap items-end justify-between gap-4 animate-slide-up">
      <div className="min-w-0">
        {eyebrow && <p className="text-[11px] font-bold uppercase tracking-[0.25em] accent-text mb-2">{eyebrow}</p>}
        <h1 className="text-4xl lg:text-5xl font-black tracking-tight leading-tight break-words">{title}</h1>
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ children, icon: Icon }) {
  return (
    <h2 className="flex items-center gap-2.5 text-xl lg:text-2xl font-black tracking-tight mb-4">
      {Icon && <Icon size={20} className="text-[#fa2d48]" />}
      {children}
    </h2>
  );
}

function useTrackState(song) {
  const isCurrent = useStore((s) => s.currentSong?.id === song.id);
  const isPlaying = useStore((s) => s.isPlaying && s.currentSong?.id === song.id);
  return { isCurrent, isPlaying };
}

export function SongRow({ song, list, index = 0, trailing }) {
  const playFrom = useStore((s) => s.playFrom);
  const openPlaylistPicker = useStore((s) => s.openPlaylistPicker);
  const { isCurrent, isPlaying } = useTrackState(song);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.025 }}
      className={`group flex items-center gap-1 rounded-2xl p-2 pr-1 min-w-0 transition-colors ${
        isCurrent ? 'glass-tile' : 'hover:bg-white/[0.07]'
      }`}
    >
      <button
        type="button"
        onClick={() => playFrom(song, list)}
        className="flex flex-1 min-w-0 items-center gap-3 text-left active:scale-[0.98] transition-transform"
      >
        <span className="relative w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-white/5">
          <img src={song.thumbnail} alt="" loading="lazy" className="w-full h-full object-cover" />
          <span
            className={`absolute inset-0 flex items-center justify-center bg-black/50 text-white transition-opacity ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent ? <Equalizer paused={!isPlaying} /> : <Play size={16} fill="currentColor" />}
          </span>
        </span>
        <span className="min-w-0">
          <span className={`block text-sm font-bold truncate ${isCurrent ? 'text-[#ff6b81]' : 'text-white'}`}>{song.title}</span>
          <span className="block text-xs font-medium text-white/45 truncate mt-0.5">{song.author}</span>
        </span>
      </button>
      {trailing ?? (
        <button
          type="button"
          onClick={() => openPlaylistPicker(song)}
          aria-label={`Add ${song.title} to a playlist`}
          className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full text-white/40 hover:text-white hover:bg-white/10 lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-all"
        >
          <ListPlus size={18} />
        </button>
      )}
    </motion.div>
  );
}

export function SongCard({ song, list, index = 0 }) {
  const playFrom = useStore((s) => s.playFrom);
  const openPlaylistPicker = useStore((s) => s.openPlaylistPicker);
  const { isCurrent, isPlaying } = useTrackState(song);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 12) * 0.035 }}
      whileHover={{ y: -6 }}
      className="group glass-tile rounded-3xl p-2.5 sm:p-3 min-w-0"
    >
      <div className="relative aspect-square rounded-2xl overflow-hidden shadow-xl">
        <button type="button" onClick={() => playFrom(song, list)} aria-label={`Play ${song.title}`} className="sheen block w-full h-full">
          <img src={song.thumbnail} alt="" loading="lazy" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
        </button>
        <span
          className={`pointer-events-none absolute right-2 bottom-2 w-11 h-11 rounded-full accent-fill flex items-center justify-center transition-all duration-300 ${
            isCurrent ? 'opacity-100' : 'lg:opacity-0 lg:translate-y-3 lg:group-hover:opacity-100 lg:group-hover:translate-y-0'
          }`}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
        </span>
        <button
          type="button"
          onClick={() => openPlaylistPicker(song)}
          aria-label={`Add ${song.title} to a playlist`}
          className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/45 border border-white/15 flex items-center justify-center lg:opacity-0 lg:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
        >
          <ListPlus size={16} />
        </button>
      </div>
      <h3 className={`mt-3 px-1 text-sm font-bold truncate ${isCurrent ? 'text-[#ff6b81]' : ''}`}>{song.title}</h3>
      <p className="px-1 pb-1 text-xs font-medium text-white/45 truncate">{song.author}</p>
    </motion.div>
  );
}

export const rowGrid = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-1';
export const cardGrid = 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-3 sm:gap-5';

export function RowSkeletons({ count = 9 }) {
  return (
    <div className={rowGrid}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
          <div className="w-12 h-12 rounded-xl bg-white/[0.07]" />
          <div className="flex-1 space-y-2">
            <div className="h-3 w-3/4 rounded bg-white/[0.07]" />
            <div className="h-2 w-1/2 rounded bg-white/[0.07]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, hint }) {
  return (
    <div className="py-20 flex flex-col items-center text-center animate-slide-up">
      {Icon && (
        <div className="w-20 h-20 mb-5 rounded-3xl glass-tile flex items-center justify-center">
          <Icon size={32} className="text-white/40" />
        </div>
      )}
      <p className="text-lg font-bold">{title}</p>
      {hint && <p className="mt-1 text-sm text-white/45 max-w-xs">{hint}</p>}
    </div>
  );
}

export function Modal({ open, onClose, title, children }) {
  const mounted = useMounted();

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[210] flex items-end sm:items-center justify-center p-3 sm:p-6 bg-black/55 text-white"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="liquid-glass liquid-glass-strong w-full max-w-sm rounded-[2rem] mb-[var(--safe-b)]"
            initial={{ y: 60, scale: 0.94 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 60, scale: 0.94 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 pt-5 pb-3">
              <h3 className="text-lg font-black">{title}</h3>
              <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 transition-colors">
                <X size={17} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
