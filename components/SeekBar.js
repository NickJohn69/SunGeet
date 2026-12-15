'use client';

import { useRef, useState } from 'react';
import usePlayback from '../store/usePlaybackStore';
import useStore from '../store/useStore';
import { seek } from '../lib/audioEngine';

export const formatTime = (time) => {
  if (!Number.isFinite(time) || time <= 0) return '0:00';
  const total = Math.floor(time);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

const clamp = (v) => Math.max(0, Math.min(1, v));

/**
 * Timeline scrubber. layout: 'inline' (times beside) or 'stacked' (times below).
 * Nothing seeks until the finger lifts, so dragging never stutters the audio.
 */
export default function SeekBar({ layout = 'inline', className = '' }) {
  const currentTime = usePlayback((s) => s.currentTime);
  const duration = usePlayback((s) => s.duration);
  const buffered = usePlayback((s) => s.buffered);
  const [drag, setDrag] = useState(null); // ratio while dragging
  const [hover, setHover] = useState(null);
  const dragging = useRef(false);
  const live = useStore((s) => s.currentSong?.durationSeconds === 0);

  const enabled = duration > 0;
  const ratio = drag ?? (enabled ? clamp(currentTime / duration) : 0);
  const shownTime = drag !== null ? drag * duration : currentTime;
  const bubble = drag ?? hover;

  const ratioAt = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return rect.width > 0 ? clamp((e.clientX - rect.left) / rect.width) : 0;
  };

  const finish = () => {
    dragging.current = false;
    setDrag(null);
    setHover(null);
  };

  const onPointerDown = (e) => {
    if (!enabled || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
    setDrag(ratioAt(e));
  };

  const onPointerMove = (e) => {
    if (!enabled) return;
    if (dragging.current) setDrag(ratioAt(e));
    else if (e.pointerType === 'mouse') setHover(ratioAt(e));
  };

  const onPointerUp = (e) => {
    if (!dragging.current) return;
    seek(ratioAt(e) * duration);
    finish();
  };

  const onKeyDown = (e) => {
    const steps = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 };
    let target = null;
    if (e.key in steps) target = currentTime + steps[e.key];
    if (e.key === 'Home') target = 0;
    if (e.key === 'End') target = duration - 2;
    if (target === null) return;
    e.preventDefault();
    e.stopPropagation();
    seek(target);
  };

  // A live stream has no timeline to scrub.
  if (live) {
    return <div className={`flex items-center justify-center h-7 text-[11px] font-bold uppercase tracking-widest text-[#ff6b81] ${className}`}>Live</div>;
  }

  const track = (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shownTime)}
      aria-valuetext={`${formatTime(shownTime)} of ${formatTime(duration)}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={finish}
      onPointerLeave={() => !dragging.current && setHover(null)}
      onKeyDown={onKeyDown}
      className="group/seek relative flex-1 min-w-0 h-7 flex items-center cursor-pointer touch-none select-none rounded-full"
    >
      <div className={`relative w-full rounded-full overflow-hidden bg-white/15 pointer-events-none transition-[height] duration-200 ${drag !== null ? 'h-3' : 'h-[5px] group-hover/seek:h-2'}`}>
        <div className="absolute inset-0 origin-left bg-white/20" style={{ transform: `scaleX(${enabled ? clamp(buffered / duration) : 0})` }} />
        <div
          className="absolute inset-0 origin-left bg-[#fa2d48]"
          style={{ transform: `scaleX(${ratio})`, transition: drag === null ? 'transform 0.25s linear' : 'none' }}
        />
      </div>
      <div
        className={`absolute w-3.5 h-3.5 -ml-[7px] rounded-full bg-white pointer-events-none ${
          drag !== null
            ? 'scale-125 opacity-100'
            : 'opacity-0 group-hover/seek:opacity-100 group-focus-visible/seek:opacity-100 [@media(pointer:coarse)]:opacity-100'
        }`}
        style={{ left: `${ratio * 100}%`, transition: drag === null ? 'left 0.25s linear, opacity 0.2s' : 'none' }}
      />
      {bubble !== null && enabled && (
        <span
          className="absolute bottom-full mb-1 -translate-x-1/2 rounded-lg bg-black/85 border border-white/15 px-2 py-1 text-[11px] font-bold tabular-nums pointer-events-none"
          style={{ left: `clamp(22px, ${bubble * 100}%, calc(100% - 22px))` }}
        >
          {formatTime(bubble * duration)}
        </span>
      )}
    </div>
  );

  const label = 'text-[11px] font-semibold tabular-nums text-white/45';

  if (layout === 'stacked') {
    return (
      <div className={className}>
        <div className="flex">{track}</div>
        <div className={`flex justify-between ${label}`}>
          <span>{formatTime(shownTime)}</span>
          <span>-{formatTime(Math.max(0, duration - shownTime))}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span className={`${label} min-w-9 text-right`}>{formatTime(shownTime)}</span>
      {track}
      <span className={`${label} min-w-9`}>{formatTime(duration)}</span>
    </div>
  );
}
