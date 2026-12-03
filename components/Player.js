'use client';
import { supabase } from '../lib/supabase';
import { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { Play, Pause, SkipBack, SkipForward, Volume2, VolumeX, Mic2, Maximize2, Repeat, Shuffle, ListPlus, X, Plus, Loader2, AlertCircle } from 'lucide-react';
import useStore from '../store/useStore';

const formatTime = (time) => {
  if (!time || isNaN(time)) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
};

// ── Shared UI ──────────────────────────────────────────────────
function PlayerBar({ 
  currentSong, 
  isPlaying, 
  isLoadingSong,
  progress, 
  duration, 
  isSidebarOpen, 
  onToggleLyrics, 
  onPlayPause, 
  onPrev, 
  onNext, 
  onShuffle, 
  onRepeat, 
  shuffle, 
  repeat, 
  onListAdd, 
  onSeekToTime,
  onScrubPreview,
  onScrubEnd,
  volume, 
  onVolumeChange, 
  onToggleMute, 
  children 
}) {
  const computeTimeFromPointer = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    return ratio * (duration > 0 ? duration : 100);
  };

  const handleTrackPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const t = computeTimeFromPointer(e);
    onScrubPreview(t);
  };

  const handleTrackPointerMove = (e) => {
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const t = computeTimeFromPointer(e);
    onScrubPreview(t);
  };

  const handleTrackPointerUp = (e) => {
    const t = computeTimeFromPointer(e);
    onScrubEnd(t);
  };

  const pct = Math.max(0, Math.min(100, (progress / (duration > 0 ? duration : 1)) * 100));

  return (
    <div className={`fixed bottom-0 right-0 z-50 bg-[#1c1c1e]/95 backdrop-blur-2xl border-t border-white/5 px-6 py-3 select-none pointer-events-auto shadow-[0_-10px_40px_rgba(0,0,0,0.5)] transition-all duration-500 
      ${isSidebarOpen ? 'left-0 lg:left-64' : 'left-0 lg:left-20'}`}>
      <div
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        role="slider"
        aria-label="Seek timeline"
        aria-valuemin={0}
        aria-valuemax={duration > 0 ? duration : 100}
        aria-valuenow={progress}
        className="absolute -top-1.5 left-0 right-0 h-3 flex items-center lg:hidden cursor-pointer touch-none"
      >
        <div className="w-full h-0.5 bg-white/10 overflow-hidden pointer-events-none">
          <div className="h-full bg-[#fa2d48]" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="max-w-[1800px] mx-auto grid grid-cols-2 lg:grid-cols-3 items-center gap-4 h-full relative">
        <div onClick={onToggleLyrics} className="flex items-center gap-3 min-w-0 cursor-pointer group/info">
          <div className="relative w-10 h-10 lg:w-14 lg:h-14 flex-shrink-0">
            <img src={currentSong.thumbnail} alt={currentSong.title} className="w-full h-full object-cover rounded-md shadow-lg group-hover/info:brightness-75 transition-all" />
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/info:opacity-100 transition-opacity"><Maximize2 size={14} className="text-white" /></div>
          </div>
          <div className="min-w-0 pr-2">
            <h4 className="text-[12px] lg:text-[14px] font-extrabold text-white truncate leading-tight group-hover/info:text-[#fa2d48] transition-colors">{currentSong.title}</h4>
            <p className="text-[10px] lg:text-[12px] font-bold text-white/40 truncate tracking-wide">{currentSong.author}</p>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-5 lg:gap-8">
            <button onClick={onShuffle} className={`hidden lg:block transition-colors ${shuffle ? 'text-[#fa2d48]' : 'text-white/30 hover:text-white'}`}><Shuffle size={16} /></button>
            <div className="flex items-center gap-4 lg:gap-7">
              <button onClick={onPrev} className="hidden lg:block text-white/40 hover:text-white transition-all transform active:scale-90"><SkipBack size={24} fill="currentColor" /></button>
              
              <button 
                onClick={onPlayPause} 
                className="w-10 h-10 lg:w-12 lg:h-12 flex items-center justify-center text-white hover:scale-110 active:scale-95 transition-all border border-white/5 rounded-full bg-white/10 hover:bg-white/20 relative"
              >
                {isLoadingSong ? (
                  <Loader2 size={24} className="animate-spin text-[#fa2d48]" />
                ) : isPlaying ? (
                  <Pause size={26} fill="white" />
                ) : (
                  <Play size={26} fill="white" className="ml-1" />
                )}
              </button>

              <button onClick={onNext} className="text-white/40 hover:text-white transition-all transform active:scale-90"><SkipForward size={24} fill="currentColor" /></button>
            </div>
            <button onClick={onRepeat} className={`hidden lg:block transition-colors relative ${repeat !== 'none' ? 'text-[#fa2d48]' : 'text-white/30 hover:text-white'}`}>
              <Repeat size={16} />
              {repeat === 'one' && <span className="absolute -top-1 -right-1 text-[8px] font-bold">1</span>}
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-3 w-full max-w-md">
            <span className="text-[10px] font-bold text-white/20 w-8 text-right tabular-nums">{formatTime(progress)}</span>
            <div
              onPointerDown={handleTrackPointerDown}
              onPointerMove={handleTrackPointerMove}
              onPointerUp={handleTrackPointerUp}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') onSeekToTime(progress + 5);
                if (e.key === 'ArrowLeft') onSeekToTime(progress - 5);
              }}
              tabIndex={0}
              role="slider"
              aria-label="Seek timeline"
              aria-valuemin={0}
              aria-valuemax={duration > 0 ? duration : 100}
              aria-valuenow={progress}
              className="relative flex-1 h-5 flex items-center group/scrub cursor-pointer touch-none outline-none"
            >
              <div className="w-full h-1 group-hover/scrub:h-1.5 bg-white/10 rounded-full overflow-hidden transition-all pointer-events-none">
                <div className="h-full bg-white group-hover/scrub:bg-[#fa2d48] transition-colors" style={{ width: `${pct}%` }} />
              </div>
              <div
                className="absolute w-3 h-3 rounded-full bg-white shadow opacity-0 group-hover/scrub:opacity-100 transition-opacity pointer-events-none"
                style={{ left: `calc(${pct}% - 6px)` }}
              />
            </div>
            <span className="text-[10px] font-bold text-white/20 w-8 tabular-nums">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 lg:gap-6 pr-2">
          <button onClick={onListAdd} className="text-white/40 hover:text-[#fa2d48] transition-all"><ListPlus size={20} /></button>
          <button onClick={onToggleLyrics} className={`transition-all ${false ? 'text-[#fa2d48]' : 'text-white/40 hover:text-white'}`}><Mic2 size={20} /></button>
          <div className="hidden lg:flex items-center gap-3 group/vol relative">
            <button onClick={onToggleMute} className="text-white/40 hover:text-white transition-all">{volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
            <div className="relative w-24 h-1 flex items-center">
              <input type="range" min="0" max="1" step="0.01" value={volume} onChange={(e) => onVolumeChange(Number(e.target.value))} className="absolute inset-0 w-full opacity-0 cursor-pointer z-10" />
              <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                <div className="h-full bg-white transition-all" style={{ width: `${volume*100}%` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

// Shared persistent HTMLAudioElement so user-gesture directPlay works before PlayerBar mounts
let sharedAudioInstance = null;
let directPlaySongId = null;

function getSharedAudio() {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioInstance) {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.setAttribute('webkit-playsinline', '');
    audio.setAttribute('x-webkit-airplay', 'allow');
    sharedAudioInstance = audio;
  }
  return sharedAudioInstance;
}

// ── Native HTML5 Audio Player with Full Background Playback ─────────────
function YTStreamPlayer({ currentSong, isPlaying, setIsPlaying, volume, setVolume, playNext, playPrev, isSidebarOpen, isLyricsMode, toggleLyricsMode, toggleShuffle, shuffle, toggleRepeat, repeat, userPlaylists, addSongToPlaylist }) {
  const [localAddingToPlaylist, setLocalAddingToPlaylist] = useState(null);
  const audioRef = useRef(null);
  const wakeLockRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [isLoadingSong, setIsLoadingSong] = useState(false);

  const currentSongIdRef = useRef(null);
  const isPlayingRef = useRef(false);
  const isScrubbingRef = useRef(false);
  const scrubValueRef = useRef(0);
  const pendingSeekRef = useRef(null);
  const errorRetryCountRef = useRef(0);
  const durationRef = useRef(0);
  const prevVolumeRef = useRef(1);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubValue, setScrubValue] = useState(0);

  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  useEffect(() => {
    if (volume > 0) prevVolumeRef.current = volume;
  }, [volume]);

  // Audio initialization & lifecycle events
  useEffect(() => {
    if (!mounted) return;
    if (!audioRef.current) {
      audioRef.current = getSharedAudio();
    }

    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      const currentTime = audio.currentTime || 0;
      const dur = audio.duration;
      
      if (!isScrubbingRef.current && !audio.seeking) {
        setProgress(currentTime);
      }
      if (Number.isFinite(dur) && dur > 0 && (!durationRef.current || Math.abs(durationRef.current - dur) > 1)) {
        setDuration(dur);
      }

      if ('mediaSession' in navigator && Number.isFinite(dur) && dur > 0) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: 1,
            position: Math.min(currentTime, dur),
          });
        } catch (e) {}
      }
      window.dispatchEvent(new CustomEvent('playerTimeUpdate', { detail: { currentTime, duration: Number.isFinite(dur) ? dur : 0 } }));
    };

    const onEnded = () => {
      const dur = audio?.duration || 0;
      const cur = audio?.currentTime || 0;

      // Only advance track if actually finished (not prematurely dropped)
      if (Number.isFinite(dur) && dur > 0 && cur < dur - 3) {
        console.warn('[Player] Ended fired early, seeking & resuming stream...');
        audio.currentTime = cur;
        audio.play().catch(() => {});
        return;
      }

      const store = useStore.getState();
      if (store.repeat === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        store.playNext();
      }
    };

    const applyPendingSeek = () => {
      if (pendingSeekRef.current !== null && audio.readyState >= 1) {
        const target = pendingSeekRef.current;
        pendingSeekRef.current = null;
        try {
          audio.currentTime = target;
          setProgress(target);
        } catch (e) {}
      }
    };

    const onLoadedMetadata = () => {
      const dur = audio.duration;
      if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      applyPendingSeek();
      setIsLoadingSong(false);
    };

    const onCanPlay = () => {
      setIsLoadingSong(false);
      applyPendingSeek();
      if (isPlayingRef.current && audio.paused) {
        audio.play().catch((err) => {
          if (err?.name === 'NotAllowedError') {
            setIsPlaying(false);
          }
        });
      }
    };

    const onSeeked = () => {
      if (isPlayingRef.current && audio.paused) {
        audio.play().catch(() => {});
      }
    };

    const onWaiting = () => {
      setIsLoadingSong(true);
    };

    const onPlaying = () => {
      errorRetryCountRef.current = 0;
      setIsLoadingSong(false);
      setIsPlaying(true);
    };

    const onStalled = () => {
      console.warn('[Player] Audio stream stalled, keeping alive...');
      if (isPlayingRef.current && audio.paused) {
        audio.play().catch(() => {});
      }
    };

    const onError = (e) => {
      console.error('[Player] Audio error event:', audio.error?.message || e);
      setIsLoadingSong(false);
      // If error occurred during active playback, retry up to 2 times
      if (isPlayingRef.current && currentSongIdRef.current && errorRetryCountRef.current < 2) {
        errorRetryCountRef.current += 1;
        const recoverUrl = `/api/stream-proxy?id=${encodeURIComponent(currentSongIdRef.current)}&t=${Date.now()}`;
        const savedTime = audio.currentTime;
        if (savedTime > 0) {
          pendingSeekRef.current = savedTime;
        }
        audio.src = recoverUrl;
        audio.load();
        audio.play().catch(() => {});
      } else if (errorRetryCountRef.current >= 2) {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('seeked', onSeeked);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('stalled', onStalled);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('seeked', onSeeked);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('stalled', onStalled);
      audio.removeEventListener('error', onError);
    };
  }, [mounted, setIsPlaying]);

  // Handle song selection and fast playback
  useEffect(() => {
    if (!mounted || !audioRef.current || !currentSong) return;

    if (currentSongIdRef.current !== currentSong.id) {
      currentSongIdRef.current = currentSong.id;
      errorRetryCountRef.current = 0;
      pendingSeekRef.current = null;
      const audio = audioRef.current;

      setProgress(0);
      setDuration(currentSong.durationSeconds || 0);

      // If _sunGeetDirectPlay already initiated this song synchronously in the click handler, don't interrupt it
      if (directPlaySongId === currentSong.id) {
        directPlaySongId = null;
        setIsLoadingSong(audio.readyState < 3);
        return;
      }

      setIsLoadingSong(true);
      audio.pause();
      try { audio.currentTime = 0; } catch (e) {}

      audio.src = `/api/stream-proxy?id=${encodeURIComponent(currentSong.id)}`;
      audio.load();
      if (isPlayingRef.current) {
        audio.play().then(() => {
          setIsPlaying(true);
          setIsLoadingSong(false);
        }).catch((err) => {
          console.warn('[Player] Play promise notice:', err.message);
          setIsLoadingSong(false);
          if (err?.name === 'NotAllowedError') {
            setIsPlaying(false);
          }
        });
      } else {
        setIsLoadingSong(false);
      }
    }
  }, [currentSong?.id, mounted, setIsPlaying]);

  // Play/Pause control
  useEffect(() => {
    if (!mounted || !audioRef.current) return;
    const audio = audioRef.current;
    if (isPlaying) {
      if (audio.paused && audio.src) {
        audio.play().catch(() => {});
      }
    } else {
      if (!audio.paused) audio.pause();
    }
  }, [isPlaying, mounted]);

  // Volume control
  useEffect(() => {
    if (!mounted || !audioRef.current) return;
    audioRef.current.volume = volume;
  }, [volume, mounted]);

  // Screen WakeLock for Background Playback
  useEffect(() => {
    let wakeLock = null;
    const requestWakeLock = async () => {
      if ('wakeLock' in navigator && isPlaying) {
        try {
          wakeLock = await navigator.wakeLock.request('screen');
        } catch (err) {}
      }
    };

    if (isPlaying) {
      requestWakeLock();
    }

    return () => {
      if (wakeLock) {
        try { wakeLock.release(); } catch (e) {}
      }
    };
  }, [isPlaying]);

  // Seek helper
  const applySeek = useCallback((targetTime) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(targetTime)) return;
    const rawDur = audio.duration;
    const maxDur = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : durationRef.current;
    const clamped = Math.max(0, maxDur > 0 ? Math.min(targetTime, maxDur) : targetTime);

    setProgress(clamped);
    if (audio.readyState >= 1) {
      try {
        audio.currentTime = clamped;
        pendingSeekRef.current = null;
      } catch (e) {
        pendingSeekRef.current = clamped;
      }
    } else {
      pendingSeekRef.current = clamped;
    }
  }, []);

  // Media Session for mobile lock screen and background audio controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentSong) return;

    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: currentSong.title,
      artist: currentSong.author || 'SunGeet Artist',
      album: 'SunGeet',
      artwork: [
        { src: currentSong.thumbnail, sizes: '512x512', type: 'image/jpeg' },
        { src: currentSong.thumbnail, sizes: '256x256', type: 'image/jpeg' },
      ]
    });
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';

    const handlers = [
      ['play', () => { setIsPlaying(true); audioRef.current?.play().catch(() => {}); }],
      ['pause', () => { setIsPlaying(false); audioRef.current?.pause(); }],
      ['previoustrack', () => playPrev()],
      ['nexttrack', () => playNext()],
      ['seekto', (details) => { if (typeof details.seekTime === 'number') applySeek(details.seekTime); }],
      ['seekbackward', (details) => { if (audioRef.current) applySeek(audioRef.current.currentTime - (details.seekOffset || 10)); }],
      ['seekforward', (details) => { if (audioRef.current) applySeek(audioRef.current.currentTime + (details.seekOffset || 10)); }],
      ['stop', () => { setIsPlaying(false); audioRef.current?.pause(); }],
    ];

    for (const [action, handler] of handlers) {
      try { navigator.mediaSession.setActionHandler(action, handler); } catch (e) {}
    }
    return () => {
      for (const [action] of handlers) {
        try { navigator.mediaSession.setActionHandler(action, null); } catch (e) {}
      }
    };
  }, [currentSong, playNext, playPrev, setIsPlaying, isPlaying, applySeek]);

  // Keyboard shortcuts
  const handleKeyDown = useCallback((e) => {
    const tag = e.target?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;

    const store = useStore.getState();
    const key = e.key;

    switch (key) {
      case ' ':
        e.preventDefault();
        store.setIsPlaying(!store.isPlaying);
        break;
      case 'ArrowRight':
        if (audioRef.current) applySeek(audioRef.current.currentTime + 5);
        break;
      case 'ArrowLeft':
        if (audioRef.current) applySeek(audioRef.current.currentTime - 5);
        break;
      case 'ArrowUp':
        e.preventDefault();
        store.setVolume(Math.min(store.volume + 0.1, 1));
        break;
      case 'ArrowDown':
        e.preventDefault();
        store.setVolume(Math.max(store.volume - 0.1, 0));
        break;
      default:
        break;
    }
  }, [applySeek]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Listen for seek events dispatched from the Lyrics overlay
  useEffect(() => {
    const onLyricsSeek = (e) => {
      const time = e?.detail?.time;
      if (typeof time === 'number' && Number.isFinite(time)) {
        applySeek(time);
      }
    };
    window.addEventListener('lyricsSeek', onLyricsSeek);
    return () => window.removeEventListener('lyricsSeek', onLyricsSeek);
  }, [applySeek]);

  if (!mounted) return null;

  return (
    <PlayerBar 
      {...{ currentSong, isPlaying, isLoadingSong, progress: isScrubbing ? scrubValue : progress, duration, isSidebarOpen, shuffle, repeat, volume }}
      onToggleLyrics={toggleLyricsMode}
      onPlayPause={() => setIsPlaying(!isPlaying)}
      onPrev={playPrev}
      onNext={playNext}
      onShuffle={toggleShuffle}
      onRepeat={toggleRepeat}
      onListAdd={() => setLocalAddingToPlaylist(currentSong)}
      onSeekToTime={applySeek}
      onScrubPreview={(t) => {
        isScrubbingRef.current = true;
        scrubValueRef.current = t;
        setIsScrubbing(true);
        setScrubValue(t);
      }}
      onScrubEnd={(t) => {
        isScrubbingRef.current = false;
        setIsScrubbing(false);
        applySeek(t);
      }}
      onVolumeChange={setVolume}
      onToggleMute={() => { if (volume > 0) setVolume(0); else setVolume(prevVolumeRef.current || 1); }}
    >
      {localAddingToPlaylist && (
        <PlaylistPicker song={localAddingToPlaylist} onClose={() => setLocalAddingToPlaylist(null)} userPlaylists={userPlaylists} addSongToPlaylist={addSongToPlaylist} />
      )}
    </PlayerBar>
  );
}

function PlaylistPicker({ song, onClose, userPlaylists, addSongToPlaylist }) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fade-in text-white" onClick={onClose}>
      <div className="bg-[#1c1c1e] border border-white/10 rounded-[2.5rem] w-full max-w-sm overflow-hidden shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-8 py-6 border-b border-white/5 flex items-center justify-between shrink-0">
          <h3 className="text-xl font-black">Quick Save</h3>
          <button onClick={onClose} className="p-2 bg-white/5 rounded-full text-white/40 hover:text-white transition-colors"><X size={20} /></button>
        </div>
        <div className="p-4 overflow-y-auto no-scrollbar max-h-[440px]">
          {userPlaylists.length === 0 ? (
            <div className="p-12 text-center">
              <p className="text-white/40 text-sm mb-4 italic">No mixes found.</p>
              <button onClick={() => { window.location.href = '/playlists'; onClose(); }} className="text-[#fa2d48] font-bold text-sm uppercase tracking-widest">Create Your First Mix</button>
            </div>
          ) : (
            <div className="space-y-2">
              {userPlaylists.map(p => (
                <button key={p.id} onClick={async () => {
                    const result = await addSongToPlaylist(p.id, song);
                    if (result?.error === 'limit_reached') { onClose(); alert(`Premium Required: You've reached the free limit of ${result.limit} songs for this playlist.`); return; }
                    onClose();
                  }} className="w-full flex items-center gap-4 p-4 hover:bg-white/5 rounded-2xl transition-all group">
                  <div className="w-10 h-10 bg-[#fa2d48]/10 rounded-xl flex items-center justify-center text-[#fa2d48] group-hover:bg-[#fa2d48] group-hover:text-white transition-colors"><Plus size={20} /></div>
                  <span className="font-bold text-base truncate">{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Main Export ────────────────────────────────────────────────
export default function Player() {
  const {
    currentSong,
    isPlaying,
    setIsPlaying,
    volume,
    setVolume,
    playNext,
    playPrev,
    toggleLyricsMode,
    isLyricsMode,
    shuffle,
    toggleShuffle,
    repeat,
    toggleRepeat,
    playlist,
    userPlaylists,
    addSongToPlaylist,
    isSidebarOpen,
    fetchPlaylists,
  } = useStore();

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  // Register synchronous user-gesture playback hook so clicking any song starts audio immediately
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window._sunGeetDirectPlay = (songId) => {
      if (!songId) return;
      const audio = getSharedAudio();
      if (!audio) return;
      directPlaySongId = songId;
      audio.pause();
      try { audio.currentTime = 0; } catch (e) {}
      audio.src = `/api/stream-proxy?id=${encodeURIComponent(songId)}`;
      audio.load();
      audio.play().catch((err) => {
        console.warn('[Player] DirectPlay notice:', err.message);
        if (err?.name === 'NotAllowedError') {
          useStore.getState().setIsPlaying(false);
        }
      });
    };
    return () => {
      delete window._sunGeetDirectPlay;
    };
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) fetchPlaylists();
    });
    return () => {
      subscription?.unsubscribe?.();
    };
  }, [fetchPlaylists]);

  if (!currentSong) return null;

  return (
    <YTStreamPlayer
      {...{
        currentSong,
        isPlaying,
        setIsPlaying,
        volume,
        setVolume,
        playNext,
        playPrev,
        isSidebarOpen,
        isLyricsMode,
        toggleLyricsMode,
        toggleShuffle,
        shuffle,
        toggleRepeat,
        repeat,
        userPlaylists,
        addSongToPlaylist,
      }}
    />
  );
}
