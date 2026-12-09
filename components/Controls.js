'use client';

import { useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX } from 'lucide-react';
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';
import { next, previous, togglePlay } from '../lib/audioEngine';

const press = { whileTap: { scale: 0.85 }, transition: { type: 'spring', stiffness: 500, damping: 22 } };

export function PlayButton({ size = 'sm' }) {
  const isPlaying = useStore((s) => s.isPlaying);
  const isLoading = usePlayback((s) => s.isLoading);
  const box = size === 'lg' ? 'w-[76px] h-[76px]' : 'w-11 h-11';
  const icon = size === 'lg' ? 32 : 20;

  return (
    <motion.button
      {...press}
      whileHover={{ scale: 1.06 }}
      type="button"
      onClick={togglePlay}
      aria-label={isPlaying ? 'Pause' : 'Play'}
      className={`relative shrink-0 ${box} rounded-full bg-white text-black flex items-center justify-center shadow-[0_8px_30px_-6px_rgba(255,255,255,0.45)]`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={isPlaying ? 'pause' : 'play'}
          initial={{ scale: 0.4, opacity: 0, rotate: -30 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          exit={{ scale: 0.4, opacity: 0, rotate: 30 }}
          transition={{ duration: 0.16 }}
          className="flex"
        >
          {isPlaying ? <Pause size={icon} fill="currentColor" /> : <Play size={icon} fill="currentColor" className="translate-x-[1px]" />}
        </motion.span>
      </AnimatePresence>
      {/* A ring, not a replacement icon, so you can still pause while buffering. */}
      {isLoading && isPlaying && (
        <span className="absolute -inset-1 rounded-full border-2 border-transparent border-t-[#fa2d48] border-r-[#9b4dff] animate-spin" />
      )}
    </motion.button>
  );
}

export function SkipButton({ direction, size = 20, className = 'flex w-11 h-11' }) {
  const Icon = direction === 'next' ? SkipForward : SkipBack;
  return (
    <motion.button
      {...press}
      type="button"
      onClick={direction === 'next' ? next : previous}
      aria-label={direction === 'next' ? 'Next track' : 'Previous track'}
      className={`shrink-0 items-center justify-center rounded-full text-white/85 hover:text-white hover:bg-white/10 transition-colors ${className}`}
    >
      <Icon size={size} fill="currentColor" />
    </motion.button>
  );
}

function ModeButton({ active, label, onClick, children }) {
  return (
    <motion.button
      {...press}
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`relative w-10 h-10 shrink-0 flex items-center justify-center rounded-full transition-colors ${
        active ? 'text-[#ff6b81] bg-white/10' : 'text-white/45 hover:text-white hover:bg-white/10'
      }`}
    >
      {children}
      {active && <span className="absolute bottom-1 w-1 h-1 rounded-full bg-current" />}
    </motion.button>
  );
}

export function ShuffleButton() {
  const shuffle = useStore((s) => s.shuffle);
  const toggle = useStore((s) => s.toggleShuffle);
  return (
    <ModeButton active={shuffle} label="Shuffle" onClick={toggle}>
      <Shuffle size={17} />
    </ModeButton>
  );
}

export function RepeatButton() {
  const repeat = useStore((s) => s.repeat);
  const toggle = useStore((s) => s.toggleRepeat);
  const Icon = repeat === 'one' ? Repeat1 : Repeat;
  return (
    <ModeButton active={repeat !== 'none'} label={`Repeat: ${repeat === 'none' ? 'off' : repeat}`} onClick={toggle}>
      <Icon size={17} />
    </ModeButton>
  );
}

export function VolumeControl({ className = '' }) {
  const volume = useStore((s) => s.volume);
  const setVolume = useStore((s) => s.setVolume);
  const lastVolume = useRef(1);
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  const toggleMute = () => {
    if (volume > 0) {
      lastVolume.current = volume;
      setVolume(0);
    } else {
      setVolume(lastVolume.current || 1);
    }
  };

  return (
    <div className={`items-center gap-2 ${className}`}>
      <button type="button" onClick={toggleMute} aria-label={volume === 0 ? 'Unmute' : 'Mute'} className="w-9 h-9 shrink-0 flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/10">
        <Icon size={18} />
      </button>
      <input
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        onChange={(e) => setVolume(Number(e.target.value))}
        aria-label="Volume"
        className="glass-range flex-1 min-w-0"
        style={{ '--value': `${volume * 100}%` }}
      />
    </div>
  );
}
