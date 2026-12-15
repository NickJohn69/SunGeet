'use client';

import { useCallback, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell, ListPlus, Mic2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import useStore from '../../store/useStore';
import useAuthStore from '../../store/authStore';
import usePlayback from '../../store/usePlaybackStore';
import { next, previous, seek, togglePlay } from '../../lib/audioEngine';
import { AVATAR, FONTS, ROOM, useScene } from '../RecordWall';
import { Notifications, Profile } from './Popups';
import { formatTime } from '../SeekBar';
import LoginModal from '../LoginModal';
import Tabs from './Tabs';
import Views from './Views';
import s from './Shell.module.css';

function Seek() {
  const currentTime = usePlayback((st) => st.currentTime);
  const duration = usePlayback((st) => st.duration);
  const [drag, setDrag] = useState(null); // nothing seeks until the finger lifts
  const shown = drag ?? currentTime;
  const commit = () => {
    if (drag === null) return;
    seek(drag);
    setDrag(null);
  };
  return (
    <div className={s.seek}>
      <span>{formatTime(shown)}</span>
      <input
        type="range"
        aria-label="Seek"
        min="0"
        max={duration || 0}
        step="1"
        disabled={!duration}
        value={Math.min(shown, duration || 0)}
        onChange={(e) => setDrag(Number(e.target.value))}
        onPointerUp={commit}
        onPointerCancel={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <span>{formatTime(duration)}</span>
    </div>
  );
}

function PlayerBar() {
  const song = useStore((st) => st.currentSong);
  const { isPlaying, shuffle, repeat, volume, toggleShuffle, toggleRepeat, setVolume, toggleLyricsMode, openPlaylistPicker } = useStore();
  const error = usePlayback((st) => st.error);
  if (!song) return null;
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;

  return (
    <div className={s.player}>
      <div className={s.now}>
        <img src={song.thumbnail} alt="" />
        <span>
          <span className={s.name}>{song.title}</span>
          <span className={s.sub}>{error || song.author}</span>
        </span>
      </div>
      <div className={s.controls}>
        <button type="button" className={s.icon} aria-label="Shuffle" aria-pressed={shuffle} onClick={toggleShuffle}><Shuffle size={14} /></button>
        <button type="button" className={s.icon} aria-label="Previous track" onClick={previous}><SkipBack size={16} fill="currentColor" /></button>
        <button type="button" className={s.icon} aria-label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay}>
          {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
        <button type="button" className={s.icon} aria-label="Next track" onClick={next}><SkipForward size={16} fill="currentColor" /></button>
        <button type="button" className={s.icon} aria-label={`Repeat: ${repeat === 'none' ? 'off' : repeat}`} aria-pressed={repeat !== 'none'} onClick={toggleRepeat}><RepeatIcon size={14} /></button>
      </div>
      <Seek />
      <div className={s.controls}>
        <button type="button" className={s.icon} aria-label="Add to playlist" onClick={() => openPlaylistPicker(song)}><ListPlus size={16} /></button>
        <button type="button" className={s.icon} aria-label="Lyrics" onClick={toggleLyricsMode}><Mic2 size={15} /></button>
        <input type="range" className={s.volume} aria-label="Volume" min="0" max="1" step="0.01" value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
      </div>
    </div>
  );
}

/** Every section except the record wall itself, projected on the same wall. */
export default function AestheticShell({ children }) {
  const pathname = usePathname();
  const scene = useScene();
  const { scale, box, size } = scene;
  const setAesthetic = useStore((st) => st.setAesthetic);
  const user = useAuthStore((st) => st.user);
  const [loginOpen, setLoginOpen] = useState(false);
  const [popup, setPopup] = useState(null); // 'profile' | 'bell'
  const closePopup = useCallback(() => setPopup(null), []);

  // The wall's rectangle in screen pixels.
  const rect = {
    left: size.w / 2 + (box.left - 800) * scale,
    top: size.h / 2 + (box.top - 446.5) * scale,
    width: box.width * scale,
    height: (662 - box.top) * scale,
  };
  const full = rect.width < 640 || rect.height < 460;
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0];

  return (
    <div className={s.room}>
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <img className={s.photo} src={ROOM} alt="" style={{ transform: `translate(-50%, -50%) scale(${scale})` }} />

      <div className={`${s.wall} ${full ? s.full : ''}`} style={full ? undefined : rect}>
        <div className={s.top}>
          <Tabs />
          <button type="button" className={s.me} onClick={() => setPopup('profile')} aria-label="Open your profile" title={name || 'Guest'}>
            <img src={user?.user_metadata?.avatar || AVATAR} alt="" />
          </button>
          <button type="button" className={s.icon} onClick={() => setPopup('bell')} aria-label="Notifications">
            <Bell size={15} />
          </button>
          <button type="button" className={s.chip} onClick={() => setAesthetic(false)}>Classic</button>
        </div>
        <div key={pathname} className={s.body}>
          <Views pathname={pathname} onSignIn={() => setLoginOpen(true)}>{children}</Views>
        </div>
        <PlayerBar />
      </div>

      {popup === 'bell' && <Notifications onClose={closePopup} onSignIn={() => setLoginOpen(true)} />}
      {popup === 'profile' && <Profile fallbackAvatar={AVATAR} onClose={closePopup} onSignIn={() => setLoginOpen(true)} />}
      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}
