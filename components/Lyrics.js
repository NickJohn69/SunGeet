'use client';

import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import {
  X, Play, Pause, SkipBack, SkipForward,
  Volume2, VolumeX, Shuffle, Repeat,
  Maximize2, Minimize2, Sparkles, RotateCcw
} from 'lucide-react';
import useStore from '../store/useStore';
import useAuthStore from '../store/authStore';
import PremiumGuard from './PremiumGuard';
import '../app/liquid-lyrics.css';

const INTERLUDE_MIN_GAP_SEC = 4.5;
const INTRO_INTERLUDE_MIN_SEC = 3.5;

const parseLRC = (str) => {
  if (!str) return [];
  const rawLines = str.split('\n');
  const parsed = [];
  let offset = 0;
  const regex = /\[(\d{1,2}):(\d{2}(?:[.:]\d{1,3})?)\]/g;

  rawLines.forEach((line) => {
    const offsetMatch = line.match(/\[offset:\s*(-?\d+)\]/i);
    if (offsetMatch) {
      offset = parseFloat(offsetMatch[1]) / 1000;
      return;
    }
    const timestamps = [];
    let m;
    regex.lastIndex = 0;
    while ((m = regex.exec(line)) !== null) {
      const mins = parseInt(m[1], 10);
      const secPart = m[2].replace(':', '.');
      const secs = parseFloat(secPart);
      if (!isNaN(secs)) timestamps.push(mins * 60 + secs);
    }
    if (timestamps.length > 0) {
      const text = line
        .replace(regex, '')
        .replace(/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/g, '')
        .trim();
      timestamps.forEach((t) => parsed.push({ time: Math.max(0, t + offset), text }));
    }
  });

  parsed.sort((a, b) => a.time - b.time);

  // Build timeline with interlude dot markers for instrumental breaks
  const timeline = [];
  if (parsed.length > 0 && parsed[0].time >= INTRO_INTERLUDE_MIN_SEC) {
    timeline.push({ kind: 'interlude', time: 0, endTime: parsed[0].time, text: '' });
  }

  for (let i = 0; i < parsed.length; i++) {
    const cur = parsed[i];
    const next = parsed[i + 1];
    const nextTime = next ? next.time : cur.time + 5;

    if (!cur.text) {
      if (nextTime - cur.time >= INTERLUDE_MIN_GAP_SEC) {
        timeline.push({ kind: 'interlude', time: cur.time, endTime: nextTime, text: '' });
      }
      continue;
    }

    timeline.push({
      kind: 'line',
      time: cur.time,
      endTime: nextTime,
      text: cur.text,
    });

    if (next && next.time - cur.time >= INTERLUDE_MIN_GAP_SEC + 3.5) {
      const interludeStart = cur.time + 3.5;
      if (next.time - interludeStart >= INTERLUDE_MIN_GAP_SEC) {
        timeline.push({
          kind: 'interlude',
          time: interludeStart,
          endTime: next.time,
          text: '',
        });
      }
    }
  }

  return timeline;
};

const formatTime = (time) => {
  if (!time || !Number.isFinite(time) || time < 0) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

export default function Lyrics() {
  const {
    currentSong,
    isLyricsMode,
    toggleLyricsMode,
    isPlaying,
    setIsPlaying,
    playNext,
    playPrev,
    volume,
    setVolume,
    shuffle,
    toggleShuffle,
    repeat,
    toggleRepeat,
  } = useStore();

  const { userPlan } = useAuthStore();
  const [guardDismissed, setGuardDismissed] = useState(false);

  const [lines, setLines] = useState([]);
  const [plain, setPlain] = useState('');
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fontScale, setFontScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [manualScrollPaused, setManualScrollPaused] = useState(false);

  // Scrubber preview state
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverRatio, setHoverRatio] = useState(null);
  const [scrubTime, setScrubTime] = useState(0);

  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const lineRefs = useRef([]);
  const progressTrackRef = useRef(null);
  const manualScrollTimerRef = useRef(null);
  const isScrubbingRef = useRef(false);

  // Sync time updates from Player.js
  useEffect(() => {
    const handler = (e) => {
      if (!isScrubbingRef.current) {
        setCurrentTime(e.detail.currentTime || 0);
      }
      if (e.detail.duration && Number.isFinite(e.detail.duration)) {
        setDuration(e.detail.duration);
      }
    };
    window.addEventListener('playerTimeUpdate', handler);
    return () => window.removeEventListener('playerTimeUpdate', handler);
  }, []);

  // Binary search active lyric line
  const active = useMemo(() => {
    if (!isLyricsMode || !lines.length) return -1;
    let low = 0;
    let high = lines.length - 1;
    let res = -1;
    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      if (lines[mid].time <= currentTime) {
        res = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return res;
  }, [currentTime, isLyricsMode, lines]);

  // Smooth auto-scroll when active line changes
  useEffect(() => {
    if (manualScrollPaused || active < 0) return;
    const el = lineRefs.current[active];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [active, manualScrollPaused]);

  // Fetch lyrics on song change or lyrics panel open
  useEffect(() => {
    const fetchLyrics = async () => {
      if (!currentSong || !isLyricsMode) return;
      setLoading(true);
      setLines([]);
      setPlain('');
      setManualScrollPaused(false);
      setGuardDismissed(false);
      setDuration(currentSong.durationSeconds || 0);
      try {
        const res = await fetch(
          `/api/lyrics?title=${encodeURIComponent(currentSong.title || '')}&artist=${encodeURIComponent(currentSong.author || '')}&duration=${currentSong.durationSeconds || 0}`
        );
        const data = await res.json();
        if (data.syncedLyrics) {
          setLines(parseLRC(data.syncedLyrics));
        } else {
          setPlain(data.lyrics || 'No lyrics available for this track.');
        }
      } catch {
        setPlain('No lyrics available for this track.');
      } finally {
        setLoading(false);
      }
    };
    fetchLyrics();
  }, [currentSong?.id, currentSong?.title, currentSong?.author, currentSong?.durationSeconds, isLyricsMode]);

  // Fullscreen listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!panelRef.current) return;
    if (!document.fullscreenElement) {
      panelRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const dispatchSeek = useCallback((time) => {
    if (!Number.isFinite(time)) return;
    setCurrentTime(time);
    window.dispatchEvent(new CustomEvent('lyricsSeek', { detail: { time } }));
  }, []);

  const seekToLine = (idx) => {
    if (idx < 0 || idx >= lines.length) return;
    setManualScrollPaused(false);
    dispatchSeek(lines[idx].time);
  };

  // Interactive progress bar pointer handling
  const computeRatioFromClientX = (clientX) => {
    const track = progressTrackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleTrackPointerDown = (e) => {
    const ratio = computeRatioFromClientX(e.clientX);
    const maxDur = duration > 0 ? duration : 100;
    const target = ratio * maxDur;
    isScrubbingRef.current = true;
    setIsScrubbing(true);
    setHoverRatio(ratio);
    setScrubTime(target);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleTrackPointerMove = (e) => {
    const ratio = computeRatioFromClientX(e.clientX);
    const maxDur = duration > 0 ? duration : 100;
    setHoverRatio(ratio);
    if (isScrubbingRef.current) {
      setScrubTime(ratio * maxDur);
    }
  };

  const handleTrackPointerUp = (e) => {
    if (!isScrubbingRef.current) return;
    const ratio = computeRatioFromClientX(e.clientX);
    const maxDur = duration > 0 ? duration : 100;
    const target = ratio * maxDur;
    isScrubbingRef.current = false;
    setIsScrubbing(false);
    dispatchSeek(target);
  };

  const handleManualScroll = () => {
    setManualScrollPaused(true);
    if (manualScrollTimerRef.current) clearTimeout(manualScrollTimerRef.current);
    manualScrollTimerRef.current = setTimeout(() => {
      setManualScrollPaused(false);
    }, 4500);
  };

  const plainLines = useMemo(() => {
    if (!plain) return [];
    return plain.split('\n').filter((l) => l.trim().length > 0);
  }, [plain]);

  if (!isLyricsMode || !currentSong) return null;

  const isPremium = userPlan === 'premium';
  const showGuard = !isPremium && !guardDismissed;
  const effectiveTime = isScrubbing ? scrubTime : currentTime;
  const maxDur = duration > 0 ? duration : 100;
  const progressPct = Math.max(0, Math.min(100, (effectiveTime / maxDur) * 100));
  const previewPct = hoverRatio !== null ? hoverRatio * 100 : progressPct;
  const previewSeconds = hoverRatio !== null ? hoverRatio * maxDur : effectiveTime;

  return (
    <div
      ref={panelRef}
      className="liquid-lyrics-panel"
      style={{ '--ll-font-scale': fontScale }}
    >
      {/* Premium Guard for Synced Lyrics */}
      {showGuard && (
        <PremiumGuard
          isOpen={showGuard}
          onClose={() => setGuardDismissed(true)}
          featureName="Real-time Lyrics"
        />
      )}

      {/* Animated Flowing Artwork Background (Kawarp-inspired) */}
      <div className="liquid-lyrics-bg" aria-hidden="true">
        <div
          className="ll-bg-blob ll-bg-blob-1"
          style={{ backgroundImage: `url(${currentSong.thumbnail})` }}
        />
        <div
          className="ll-bg-blob ll-bg-blob-2"
          style={{ backgroundImage: `url(${currentSong.thumbnail})` }}
        />
        <div
          className="ll-bg-blob ll-bg-blob-3"
          style={{ backgroundImage: `url(${currentSong.thumbnail})` }}
        />
        <div className="ll-bg-scrim" />
      </div>

      {/* Top Header */}
      <div className="liquid-lyrics-header">
        <span className="liquid-lyrics-title">
          <Sparkles size={15} className="text-[#fa2d48]" />
          Liquid Lyrics
        </span>
        <div className="ll-header-actions">
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.max(0.75, +(s - 0.1).toFixed(2)))}
            className="ll-header-btn"
            title="Decrease lyrics size"
          >
            A-
          </button>
          <button
            type="button"
            onClick={() => setFontScale((s) => Math.min(1.4, +(s + 0.1).toFixed(2)))}
            className="ll-header-btn"
            title="Increase lyrics size"
          >
            A+
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="ll-header-btn"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
          <button
            type="button"
            onClick={toggleLyricsMode}
            className="ll-header-btn"
            title="Close lyrics"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Main Split View: Song Card + Liquid Lyrics */}
      <div className="liquid-lyrics-view">
        {/* Left: Glassmorphic Song Card */}
        <div className="liquid-lyrics-song-card">
          <div className="ll-song-card-cover-wrap">
            <img
              src={currentSong.thumbnail}
              alt={currentSong.title}
              className="ll-song-card-cover"
            />
          </div>

          <div className="ll-song-card-controls">
            <button
              type="button"
              onClick={toggleShuffle}
              className={`ll-song-card-btn ${shuffle ? 'active' : ''}`}
              title="Shuffle"
            >
              <Shuffle size={18} />
            </button>
            <button
              type="button"
              onClick={playPrev}
              className="ll-song-card-btn"
              title="Previous"
            >
              <SkipBack size={20} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className="ll-song-card-btn ll-song-card-play"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            <button
              type="button"
              onClick={playNext}
              className="ll-song-card-btn"
              title="Next"
            >
              <SkipForward size={20} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={toggleRepeat}
              className={`ll-song-card-btn ${repeat !== 'none' ? 'active' : ''}`}
              title="Repeat"
            >
              <Repeat size={18} />
            </button>
          </div>

          {/* Interactive Timeline Scrubber */}
          <div className="ll-song-card-progress">
            <span className="ll-card-time">{formatTime(effectiveTime)}</span>
            <div
              ref={progressTrackRef}
              onPointerDown={handleTrackPointerDown}
              onPointerMove={handleTrackPointerMove}
              onPointerUp={handleTrackPointerUp}
              onPointerLeave={() => { if (!isScrubbingRef.current) setHoverRatio(null); }}
              className={`ll-card-progress-track ${isScrubbing ? 'll-previewing' : ''}`}
              role="slider"
              aria-label="Seek timeline"
              aria-valuemin={0}
              aria-valuemax={maxDur}
              aria-valuenow={effectiveTime}
            >
              <div className="ll-card-progress-bg">
                <div
                  className="ll-card-progress-fill"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div
                className="ll-card-progress-thumb"
                style={{ left: `${progressPct}%` }}
              />
              <div
                className="ll-card-preview-time"
                style={{ left: `${previewPct}%` }}
              >
                {formatTime(previewSeconds)}
              </div>
            </div>
            <span className="ll-card-time right">{formatTime(duration)}</span>
          </div>

          <div className="ll-song-card-info">
            <div className="ll-song-card-title">{currentSong.title}</div>
            <div className="ll-song-card-artist">{currentSong.author}</div>
          </div>

          {/* Subtle Volume Bar on Desktop */}
          <div className="hidden md:flex items-center gap-2.5 px-5 pb-4 opacity-70 hover:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setVolume(volume > 0 ? 0 : 1)}
              className="text-white/75 hover:text-white"
            >
              {volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full accent-white h-1 cursor-pointer"
              aria-label="Volume"
            />
          </div>
        </div>

        {/* Right: Liquid Lyrics Content */}
        <div
          ref={contentRef}
          onWheel={handleManualScroll}
          onTouchMove={handleManualScroll}
          className={`liquid-lyrics-content ${!isPremium ? 'blur-lg opacity-25 pointer-events-none select-none' : ''}`}
        >
          {loading ? (
            <div className="ll-skeleton-wrap">
              {[72, 54, 82, 46, 68, 60, 76].map((w, idx) => (
                <div
                  key={idx}
                  className="ll-skeleton-line"
                  style={{ width: `${w}%`, animationDelay: `${idx * 90}ms` }}
                />
              ))}
            </div>
          ) : lines.length > 0 ? (
            lines.map((line, i) => {
              const isPast = active > i;
              const isActive = active === i;
              const isFuture = active < i;

              if (line.kind === 'interlude') {
                const span = Math.max(0.5, line.endTime - line.time);
                const ratio = isActive ? Math.max(0, Math.min(1, (currentTime - line.time) / span)) : isPast ? 1 : 0;
                return (
                  <div
                    key={`interlude-${i}`}
                    ref={(el) => { lineRefs.current[i] = el; }}
                    onClick={() => seekToLine(i)}
                    className={`liquid-lyrics-interlude ${isActive ? 'active' : ''} ${isPast ? 'past' : ''}`}
                    title="Jump to section"
                  >
                    {[0, 1, 2].map((dotIdx) => (
                      <span
                        key={dotIdx}
                        className={`ll-interlude-dot ${ratio >= (dotIdx + 0.35) / 3 ? 'lit' : ''}`}
                      />
                    ))}
                  </div>
                );
              }

              const span = Math.max(0.4, line.endTime - line.time);
              const lineProgress = isActive
                ? Math.max(-20, Math.min(100, ((currentTime - line.time) / span) * 120 - 10))
                : isPast
                  ? 100
                  : -20;

              return (
                <button
                  key={`line-${i}`}
                  type="button"
                  ref={(el) => { lineRefs.current[i] = el; }}
                  onClick={() => seekToLine(i)}
                  style={{ '--line-progress': lineProgress }}
                  className={`liquid-lyrics-line ${isActive ? 'active' : ''} ${isPast ? 'past' : ''} ${isFuture ? 'future' : ''}`}
                >
                  {line.text}
                </button>
              );
            })
          ) : (
            <div className="w-full flex flex-col items-center py-8">
              {plainLines.map((text, idx) => (
                <div key={idx} className="liquid-lyrics-line liquid-lyrics-static">
                  {text}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Floating Control Pill */}
      <div className="liquid-lyrics-control-pill">
        <button type="button" onClick={playPrev} className="ll-control-btn" title="Previous">
          <SkipBack size={18} fill="currentColor" />
        </button>
        <button
          type="button"
          onClick={() => setIsPlaying(!isPlaying)}
          className="ll-control-btn"
          title={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button type="button" onClick={playNext} className="ll-control-btn" title="Next">
          <SkipForward size={18} fill="currentColor" />
        </button>

        {manualScrollPaused && active >= 0 && (
          <>
            <div className="ll-pill-divider" />
            <button
              type="button"
              onClick={() => {
                setManualScrollPaused(false);
                lineRefs.current[active]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="ll-control-btn ll-sync-pill"
            >
              <RotateCcw size={14} />
              Sync
            </button>
          </>
        )}
      </div>
    </div>
  );
}
