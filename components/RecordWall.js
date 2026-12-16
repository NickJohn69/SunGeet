'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CloudSun, ListPlus, Mic2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import useStore, { getPersonalisedQueries } from '../store/useStore';
import useAuthStore from '../store/authStore';
import usePlayback from '../store/usePlaybackStore';
import { seek, togglePlay } from '../lib/audioEngine';
import LoginModal from './LoginModal';
import Tabs from './aesthetic/Tabs';
import { Notifications, Profile } from './aesthetic/Popups';
import WallLyrics from './aesthetic/WallLyrics';
import { formatTime } from './SeekBar';
import { useMounted } from './ui';
import s from './RecordWall.module.css';

export const FONTS = 'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;800&family=JetBrains+Mono:wght@400;500&display=swap';

const image = (file, width, quality) =>
  `https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2F${file}&w=${width}&q=${quality}`;
export const ROOM = image('hf_20261130_090202_4d0fafbd-23da-4c57-9c79-70ab572912b6.png', 2400, 88);
export const AVATAR = image('hf_20261130_091142_4df1dac5-3f19-4814-8d95-b9e4deee83cf.png', 160, 88);

const SHELF_SIZE = 44;
const FEATURED_COLORS = ['#f2d312', '#d8ccb0', '#2c8c84', '#e7c2c3', '#ee4f4d', '#18181a', '#d65f2a', '#222a6c', '#d61f5b', '#b6995c', '#c5141d', '#0d0d0f'];
const PLAIN_COLORS = ['#3d6b8e', '#8a9a5b', '#e08a2e', '#5c4a3d', '#1f4e5f', '#d9a441', '#b23a48', '#6c757d', '#6a3d9a', '#3a5a40', '#7fb7be', '#e9e2d0', '#c1440e', '#f0a6ca', '#14213d', '#2a9d8f', '#9c6644', '#577590', '#f3722c', '#a7c957', '#4a4e69', '#e63946', '#cdb4db', '#ffb703', '#264653', '#ff8fab', '#606c38', '#22223b', '#bc6c25', '#48cae4', '#7f5539', '#e5e5e5'];

// The twelve featured records sit evenly along the shelf, each followed by three
// others (every third one by two). The rest fill the gaps.
const FEATURED = FEATURED_COLORS.reduce((at, _, i) => [...at, i ? at[i - 1] + ((i - 1) % 3 === 2 ? 3 : 4) : 0], []).slice(0, 12);
const COLORS = (() => {
  let plain = 0;
  return Array.from({ length: SHELF_SIZE }, (_, i) => {
    const k = FEATURED.indexOf(i);
    return k >= 0 ? FEATURED_COLORS[k] : PLAIN_COLORS[plain++];
  });
})();

const heightOf = (i) => 101 + ((i * 7) % 11);
const leanOf = (i) => (((i * 37) % 17) - 8) * 0.106;
const textOn = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const luminance = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return luminance > 150 ? '#17181c' : '#f6f3ec';
};

const cleanTitle = (title = '') =>
  title.replace(/[([][^)\]]*(official|video|audio|lyric|visuali[sz]er|4k|hd)[^)\]]*[)\]]/gi, '').split('|')[0].trim() || title;
const cleanArtist = (name = '') => name.replace(/\s*-\s*Topic$|VEVO$/i, '').trim();

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ── What's on the shelf ─────────────────────────────────────
let cachedShelf = null;

async function loadShelf() {
  const { playlist, currentSong } = useStore.getState();
  // A queue built elsewhere (search, a playlist) goes on the shelf as it is.
  let songs = playlist.filter((song) => !song.localUrl);
  if (songs.length < 12) {
    if (!cachedShelf) {
      const year = new Date().getFullYear();
      const queries = [...new Set([...getPersonalisedQueries(), `popular hits ${year}`, 'latest trending songs'])].slice(0, 4);
      const results = await Promise.all(
        queries.map((q) =>
          fetch(`/api/search?q=${encodeURIComponent(q)}`)
            .then((res) => res.json())
            .then((data) => (Array.isArray(data) ? data : []))
            .catch(() => [])
        )
      );
      const unique = [...new Map(results.flat().filter((song) => song?.id).map((song) => [song.id, song])).values()];
      if (unique.length) cachedShelf = unique.sort(() => Math.random() - 0.5);
    }
    songs = cachedShelf || [];
  }
  // Keep the current song within the 44.
  if (currentSong && !currentSong.localUrl && !songs.slice(0, SHELF_SIZE).some((song) => song.id === currentSong.id)) {
    songs = [currentSong, ...songs.filter((song) => song.id !== currentSong.id)];
  }
  return songs.slice(0, SHELF_SIZE);
}

// ── Scene geometry ──────────────────────────────────────────
export function useScene() {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const scale = Math.max(size.w / 1600, size.h / 893);
  const cropX = Math.max(0, (1600 - size.w / scale) / 2);
  const cropY = Math.max(0, (893 - size.h / scale) / 2);
  const left = Math.max(240, cropX) + 8;
  const right = Math.min(1265, 1600 - cropX) - 8;
  const top = Math.max(62, cropY) + 8;
  const ledgeLeft = Math.max(420, cropX);
  const ledgeRight = Math.min(1226, 1600 - cropX);
  const count = Math.min(SHELF_SIZE, Math.floor((ledgeRight - ledgeLeft) / 18.3));
  const box = { left, top, width: right - left, height: 640 - top };
  return { size, scale, box, compact: box.width < 700, count, shelfLeft: (ledgeLeft + ledgeRight - count * 18.3) / 2 };
}

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const part = (options) => now.toLocaleDateString('en-GB', options);
  return (
    <div className={s.clock}>
      <span className={s.big}>{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
      <span className={s.small}>{`${part({ weekday: 'long' })} ${now.getDate()} ${part({ month: 'long' })}`}</span>
    </div>
  );
}

function CoverRow({ items, hidden, focus, setFocus, onPull }) {
  const drag = useRef(null);
  const dragged = useRef(false);
  const wheelLock = useRef(null);
  const strip = useRef(null);
  const step = useCallback((by) => setFocus((f) => Math.max(0, Math.min(items.length - 1, f + by))), [items.length, setFocus]);

  // One step per wheel or trackpad gesture.
  useEffect(() => {
    const el = strip.current;
    const onWheel = (e) => {
      e.preventDefault();
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!wheelLock.current && delta) step(Math.sign(delta));
      clearTimeout(wheelLock.current);
      wheelLock.current = setTimeout(() => (wheelLock.current = null), 180);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [step]);

  const move = (e) => {
    if (!drag.current) return;
    const steps = Math.trunc((drag.current.x - e.clientX) / drag.current.pitch);
    if (Math.abs(drag.current.x - e.clientX) > 6 && !dragged.current) {
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (steps) {
      step(steps);
      drag.current.x -= steps * drag.current.pitch;
    }
  };
  const end = () => (drag.current = null);
  const current = items[focus];

  return (
    <div
      ref={strip}
      className={`${s.strip} ${hidden ? s.stripHidden : ''}`}
      inert={hidden}
      onPointerDown={(e) => {
        dragged.current = false;
        // 129 canvas pixels per cover, converted to screen pixels.
        drag.current = { x: e.clientX, pitch: 129 * (e.currentTarget.getBoundingClientRect().width / e.currentTarget.offsetWidth) };
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div className={s.row} style={{ transform: `translateX(${-(focus * 129 + 60)}px)` }}>
        {items.map(({ song, index }, i) => {
          const x = i * 129 + (i === focus ? 0 : Math.sign(i - focus) * 40);
          return (
            <button
              key={song.id}
              type="button"
              className={s.cover}
              style={{ transform: `translateX(${x}px) scale(${i === focus ? 1.3 : 1})`, zIndex: i === focus ? 1 : 0 }}
              aria-label={`${cleanTitle(song.title)} by ${cleanArtist(song.author)}`}
              onClick={() => {
                if (dragged.current) return;
                if (i === focus) onPull(index);
                else setFocus(i);
              }}
            >
              <img src={song.thumbnail} alt="" draggable={false} />
            </button>
          );
        })}
      </div>
      {current && (
        <div className={s.caption}>
          <span style={{ fontWeight: 600 }}>{cleanArtist(current.song.author)}</span>
          <span>{cleanTitle(current.song.title)}</span>
          {current.song.duration && <span className={s.small}>{current.song.duration}</span>}
        </div>
      )}
    </div>
  );
}

// The sleeve rises out of its spine when mounted, and folds back when closing.
function Sleeve({ song, from, closing, onLanded, onClosed, onClick }) {
  const ref = useRef(null);

  useEffect(() => {
    const folded = { transform: `translate(${from.x}px, ${from.y}px) scale(${from.sx}, ${from.sy})`, filter: 'brightness(0.7)' };
    const half = { transform: `translate(${from.x * 0.45}px, ${from.y * 0.35}px) scale(0.26, 0.85)`, filter: 'brightness(0.85)' };
    const open = { transform: 'translate(0px, 0px) scale(1, 1)', filter: 'brightness(1)' };
    const instant = reducedMotion();
    const animation = ref.current.animate(closing ? [open, half, folded] : [folded, half, open], {
      duration: instant ? 0 : closing ? 520 : 820,
      delay: closing && !instant ? 220 : 0,
      easing: 'cubic-bezier(.3, .7, .2, 1)',
      fill: 'both',
    });
    animation.onfinish = closing ? onClosed : onLanded;
    return () => animation.cancel();
    // Geometry is captured when the animation starts; a resize must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  return (
    <button ref={ref} type="button" className={s.sleeve} data-record onClick={onClick} aria-label="Put the record back">
      <img src={song.thumbnail} alt="" draggable={false} />
    </button>
  );
}

function Wall() {
  const scene = useScene();
  const { box, compact } = scene;
  const [shelf, setShelf] = useState(null);
  const [pulled, setPulled] = useState(null);
  const [landed, setLanded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [focus, setFocus] = useState(5);
  const [tip, setTip] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const [popup, setPopup] = useState(null); // 'profile' | 'bell'
  const closePopup = useCallback(() => setPopup(null), []);

  const currentId = useStore((st) => st.currentSong?.id);
  const error = usePlayback((st) => st.error);
  const isPlaying = useStore((st) => st.isPlaying);
  const user = useAuthStore((st) => st.user);
  const setAesthetic = useStore((st) => st.setAesthetic);

  const load = useCallback(() => {
    loadShelf().then((songs) => {
      setShelf(songs);
      const covers = FEATURED.filter((i) => i < songs.length);
      const at = covers.indexOf(songs.findIndex((song) => song.id === useStore.getState().currentSong?.id));
      setFocus(at >= 0 ? at : Math.min(5, Math.max(0, covers.length - 1)));
    });
  }, []);
  useEffect(load, [load]);

  const songs = shelf || [];
  const covers = FEATURED.filter((i) => i < songs.length).map((index) => ({ song: songs[index], index }));

  // On narrow screens only a window of the shelf shows; it follows the pulled record.
  const visible = Math.max(0, Math.min(scene.count, songs.length));
  const start = pulled == null ? 0 : Math.max(0, Math.min(songs.length - visible, pulled - Math.floor(visible / 2)));
  const spineX = (i) => scene.shelfLeft + (i - start) * 18.3;

  const song = pulled == null ? null : songs[pulled];
  const playing = Boolean(song) && !closing && isPlaying && currentId === song.id;

  const pull = (index) => {
    const st = useStore.getState();
    if (index === pulled && !closing) return;
    if (st.currentSong?.id !== songs[index].id) st.setIsPlaying(false);
    setLanded(false);
    setClosing(false);
    setPulled(index);
    const cover = covers.findIndex((c) => c.index === index);
    if (cover >= 0) setFocus(cover);
  };
  const putBack = () => {
    if (pulled == null || closing) return;
    useStore.getState().setIsPlaying(false);
    setClosing(true);
  };
  const step = (by) => {
    if (pulled == null || !visible) return;
    pull(start + ((pulled - start + by + visible) % visible));
  };
  const toggle = () => {
    if (!song || closing) return;
    const st = useStore.getState();
    if (st.currentSong?.id === song.id) togglePlay();
    else st.playFrom(song, songs);
  };

  // When the player moves on by itself, bring out the matching record.
  useEffect(() => useStore.subscribe((state, prev) => {
    const id = state.currentSong?.id;
    if (id === prev.currentSong?.id || pulled == null || songs[pulled]?.id === id) return;
    const index = songs.findIndex((item) => item.id === id);
    setLanded(false);
    if (index >= 0) setPulled(index);
    else setClosing(true);
  }));

  useEffect(() => {
    // Capture phase, so these win over the player's seek shortcuts.
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || loginOpen || popup) return;
      const st = useStore.getState();
      if (st.isNowPlayingOpen || st.isLyricsMode || st.pickerSong) return;
      const el = e.target;
      if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const by = e.key === 'ArrowLeft' ? -1 : 1;
        e.preventDefault();
        if (pulled == null) setFocus((f) => Math.max(0, Math.min(covers.length - 1, f + by)));
        else step(by);
      } else if (e.key === 'Escape') {
        putBack();
      } else if (e.key === ' ' && song && (el === document.body || el.hasAttribute('data-record'))) {
        e.preventDefault();
        if (!e.repeat) toggle();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // Deck (sleeve, vinyl, arm) shrinks when the wall is too narrow for it.
  const k = Math.min(1, box.width / 600);
  const deck = { x: box.left + box.width / 2 - 30 * k - 130 * k - (k < 1 ? 36 * k : 0), y: box.top + 143 };
  const from = pulled == null ? null : {
    x: (spineX(pulled) - deck.x) / k,
    y: (669 - heightOf(pulled) - deck.y) / k,
    sx: 17.4 / 260 / k,
    sy: heightOf(pulled) / 260 / k,
  };
  const bottom = 640 - 545; // text and player sit just above the spines
  // Lyrics take the free wall right of the tonearm; where there is none, a
  // short strip under the record.
  const beside = box.width / 2 + 268;
  const lyricsArea = box.width - beside >= 160
    ? { left: beside, width: Math.min(260, box.width - beside - 18), top: 112, height: 276 }
    : { left: 24, width: box.width - 48, top: 143 + 260 * k + 6, height: Math.max(44, 368 - (143 + 260 * k + 6)) };
  const name = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'Guest';
  const title = song ? cleanTitle(song.title) : '';

  return (
    <div className={s.viewport}>
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <div className={s.canvas} style={{ transform: `translate(-50%, -50%) scale(${scene.scale})` }}>
        <img className={s.photo} src={ROOM} alt="" />

        <div className={`${s.box} ${compact ? s.compact : ''} ${closing ? s.closing : ''} ${playing ? s.playing : ''}`} style={box}>
          <header className={s.header}>
            <div className={s.user}>
              <button type="button" className={s.profile} onClick={() => setPopup('profile')} aria-label="Open your profile">
                <img className={s.avatar} src={user?.user_metadata?.avatar || AVATAR} alt="" />
                <span>
                  <span className={s.name}>{name}</span>
                  <span className={s.small}>{user ? 'Edit profile' : '⇥  Sign in'}</span>
                </span>
              </button>
            </div>
            <div className={s.right}>
              {!compact && (
                <div className={s.weather}>
                  <CloudSun size={24} strokeWidth={1.2} />
                  <div>
                    <span className={s.big}>18°C</span>
                    <span className={s.small}>Little bit cloudy</span>
                  </div>
                </div>
              )}
              <Clock />
              <div className={s.icons}>
                <button type="button" className={`${s.mono} ${s.classic}`} onClick={() => setAesthetic(false)}>Classic</button>
                <button type="button" onClick={() => setPopup('bell')} aria-label="Notifications">
                  <Bell size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          </header>

          <Tabs className={s.sections} />

          <div className={`${s.toggle} ${s.mono}`}>
            <button type="button" aria-pressed={pulled == null} onClick={putBack}>Wall</button>
            <button type="button" aria-pressed={pulled != null} onClick={() => pulled == null && covers[focus] && pull(covers[focus].index)}>Shelf</button>
          </div>

          <CoverRow items={covers} hidden={pulled != null} focus={focus} setFocus={setFocus} onPull={pull} />

          {pulled == null && (
            <div className={`${s.hint} ${s.mono}`} style={{ bottom }}>
              {shelf == null ? 'Stacking the shelf…' : songs.length ? 'Pull a record from the shelf' : (
                <button type="button" onClick={load}>Couldn’t load records. Tap to retry</button>
              )}
            </div>
          )}

          {song && !closing && currentId === song.id && <WallLyrics key={song.id} song={song} style={lyricsArea} />}

          {song && (
            <>
              <div key={`info-${song.id}`} className={s.info} style={{ bottom, width: compact ? '58%' : Math.max(200, box.width / 2 - 204) }}>
                <div className={s.mono}>{cleanArtist(song.author)}</div>
                <h1 className={title.length > 22 ? s.long : undefined}>{title}</h1>
                <div className={`${s.mono} ${s.meta}`}>Track {pulled + 1} of {songs.length}{song.duration ? ` · ${song.duration}` : ''}</div>
              </div>

              <div className={s.card} style={{ bottom }}>
                {!compact && (
                  <div className={s.track}>
                    <button type="button" aria-label="Show lyrics" onClick={() => {
                      const st = useStore.getState();
                      if (st.currentSong?.id !== song.id) st.playFrom(song, songs);
                      st.toggleLyricsMode();
                    }}>
                      <img src={song.thumbnail} alt="" />
                      <span className={s.trackText}>
                        <span>{title} · {cleanArtist(song.author)}</span>
                        <span style={{ fontWeight: 600 }}>{(currentId === song.id && error) || song.duration || 'SunGeet'}</span>
                      </span>
                    </button>
                    <span className={s.eq} aria-hidden="true"><i /><i /><i /><i /></span>
                  </div>
                )}
                <Timeline />
                <div className={s.controls}>
                  <button type="button" aria-label="Previous" onClick={() => step(-1)}><SkipBack size={16} fill="currentColor" /></button>
                  <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={toggle}>
                    {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                  </button>
                  <button type="button" aria-label="Next" onClick={() => step(1)}><SkipForward size={16} fill="currentColor" /></button>
                </div>
                <ExtraControls song={song} compact={compact} />
              </div>
            </>
          )}
        </div>

        {song && (
          <div key={pulled} className={`${s.deck} ${playing ? s.playing : ''}`} style={{ left: deck.x, top: deck.y, transform: `scale(${k})` }}>
            <button type="button" className={`${s.disc} ${landed && !closing ? s.discOut : ''}`} data-record onClick={toggle} aria-label="Play record">
              <span className={s.platter}>
                <span className={s.label} style={{ background: `color-mix(in srgb, ${COLORS[pulled]} 80%, white)` }} />
              </span>
            </button>
            <Sleeve
              song={song}
              from={from}
              closing={closing}
              onLanded={() => setLanded(true)}
              onClosed={() => { setPulled(null); setClosing(false); }}
              onClick={putBack}
            />
            <div className={`${s.arm} ${landed && !closing ? s.armShown : ''}`} aria-hidden="true">
              <span className={s.rod} />
              <span className={s.pivot} />
            </div>
          </div>
        )}

        {visible > 0 && <div className={s.shadow} style={{ left: scene.shelfLeft - 6, width: visible * 18.3 + 12 }} />}
        {songs.slice(start, start + visible).map((item, offset) => {
          const i = start + offset;
          const show = () => setTip(i);
          const hide = () => setTip(null);
          return (
            <button
              key={item.id}
              type="button"
              className={`${s.spine} ${pulled === i ? s.raised : ''}`}
              data-record={pulled === i ? '' : undefined}
              style={{
                left: spineX(i),
                top: 669 - heightOf(i),
                height: heightOf(i),
                background: COLORS[i],
                color: textOn(COLORS[i]),
                '--lean': `${leanOf(i)}deg`,
                '--h': `${heightOf(i)}px`,
              }}
              aria-label={`${cleanTitle(item.title)} by ${cleanArtist(item.author)}`}
              onClick={() => pull(i)}
              onPointerEnter={show}
              onPointerLeave={hide}
              onFocus={show}
              onBlur={hide}
            >
              <span className={s.spineText}>
                <b>{cleanTitle(item.title)}</b>
                <i>{cleanArtist(item.author)}</i>
              </span>
              <span className={s.ring} />
            </button>
          );
        })}
        {tip != null && tip !== pulled && songs[tip] && (
          <div className={s.tooltip} style={{ left: spineX(tip) + 8.7, top: 669 - heightOf(tip) - 18 }}>
            <span style={{ fontWeight: 600 }}>{cleanTitle(songs[tip].title)}</span>
            <span style={{ opacity: 0.6 }}>{cleanArtist(songs[tip].author)}</span>
          </div>
        )}
      </div>
      {popup === 'bell' && <Notifications onClose={closePopup} onSignIn={() => setLoginOpen(true)} />}
      {popup === 'profile' && <Profile fallbackAvatar={AVATAR} onClose={closePopup} onSignIn={() => setLoginOpen(true)} />}
      <LoginModal isOpen={loginOpen} onClose={() => setLoginOpen(false)} />
    </div>
  );
}

/** Timeline under the track name. Nothing seeks until the finger lifts. */
function Timeline() {
  const currentTime = usePlayback((st) => st.currentTime);
  const duration = usePlayback((st) => st.duration);
  const [drag, setDrag] = useState(null);
  const shown = drag ?? currentTime;
  const commit = () => {
    if (drag === null) return;
    seek(drag);
    setDrag(null);
  };
  return (
    <div className={s.timeline}>
      <span>{formatTime(shown)}</span>
      <input
        type="range"
        aria-label="Seek"
        min="0"
        max={duration || 0}
        step="1"
        disabled={!duration}
        value={Math.min(shown, duration || 0)}
        style={{ '--fill': `${duration ? (Math.min(shown, duration) / duration) * 100 : 0}%` }}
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

/** Shuffle, repeat, save, lyrics and volume: the controls beside play/pause. */
function ExtraControls({ song, compact }) {
  const shuffle = useStore((st) => st.shuffle);
  const repeat = useStore((st) => st.repeat);
  const volume = useStore((st) => st.volume);
  const toggleShuffle = useStore((st) => st.toggleShuffle);
  const toggleRepeat = useStore((st) => st.toggleRepeat);
  const setVolume = useStore((st) => st.setVolume);
  const openPlaylistPicker = useStore((st) => st.openPlaylistPicker);
  const toggleLyricsMode = useStore((st) => st.toggleLyricsMode);
  const RepeatIcon = repeat === 'one' ? Repeat1 : Repeat;
  const lastVolume = useRef(1);
  const mute = () => {
    if (volume > 0) {
      lastVolume.current = volume;
      setVolume(0);
    } else setVolume(lastVolume.current || 1);
  };
  return (
    <div className={s.extras}>
      <button type="button" aria-label="Shuffle" aria-pressed={shuffle} className={shuffle ? s.on : undefined} onClick={toggleShuffle}><Shuffle size={14} /></button>
      <button type="button" aria-label={`Repeat: ${repeat === 'none' ? 'off' : repeat}`} aria-pressed={repeat !== 'none'} className={repeat !== 'none' ? s.on : undefined} onClick={toggleRepeat}><RepeatIcon size={14} /></button>
      <button type="button" aria-label="Add to playlist" onClick={() => openPlaylistPicker(song)}><ListPlus size={15} /></button>
      <button type="button" aria-label="Lyrics" onClick={toggleLyricsMode}><Mic2 size={14} /></button>
      {!compact && (
        <>
          <button type="button" aria-label={volume === 0 ? 'Unmute' : 'Mute'} onClick={mute}>{volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}</button>
          <input type="range" aria-label="Volume" min="0" max="1" step="0.01" value={volume} style={{ '--fill': `${volume * 100}%` }} onChange={(e) => setVolume(Number(e.target.value))} />
        </>
      )}
    </div>
  );
}

export default function RecordWall() {
  return useMounted() ? <Wall /> : null;
}
