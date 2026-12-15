'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import usePlayback from '../../store/usePlaybackStore';
import { audioTime, seek } from '../../lib/audioEngine';
import { parseLRC } from '../Lyrics';
import s from './WallLyrics.module.css';

/**
 * Lyrics are matched to the recording's real length, so wait until the audio
 * reports it (up to a few seconds) before asking.
 */
function useLyrics(song) {
  const duration = Math.round(usePlayback((st) => st.duration));
  const [waited, setWaited] = useState(null);
  const [result, setResult] = useState({ key: null });

  useEffect(() => {
    const timer = setTimeout(() => setWaited(song.id), 6000);
    return () => clearTimeout(timer);
  }, [song.id]);

  const ready = duration > 0 || waited === song.id;
  const key = `${song.id}|${duration}`;

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const query = new URLSearchParams({
      id: song.id.startsWith('local-') ? '' : song.id,
      title: song.title || '',
      artist: song.author || '',
      duration,
    });
    fetch(`/api/lyrics?${query}`)
      .then((res) => res.json())
      .catch(() => ({}))
      .then((data) => !cancelled && setResult({ key, ...data }));
    return () => {
      cancelled = true;
    };
  }, [ready, key, song.id, song.title, song.author, duration]);

  return result.key === key ? result : null; // null while loading
}

/** Spotify-style lyrics: the sung line fills with ink, a click jumps there. */
export default function WallLyrics({ song, style }) {
  const data = useLyrics(song);
  const duration = usePlayback((st) => st.duration);
  const currentTime = usePlayback((st) => st.currentTime);
  const box = useRef(null);
  const holdUntil = useRef(0); // no auto-scroll while the reader is scrolling
  const [active, setActive] = useState(-1);

  const lines = useMemo(() => parseLRC(data?.syncedLyrics), [data?.syncedLyrics]);
  const plain = useMemo(() => (data?.lyrics || '').split('\n').filter((l) => l.trim()), [data?.lyrics]);

  // Follow the audio clock every frame (the store only updates a few times a second).
  useEffect(() => {
    if (!lines.length) return;
    let frame;
    let last = -2;
    const tick = () => {
      const t = audioTime() + 0.08; // a hair early, as on Spotify
      let index = -1;
      for (let i = 0; i < lines.length && lines[i].time <= t; i++) index = i;
      if (index !== last) {
        last = index;
        setActive(index);
      }
      const el = box.current?.children[Math.max(0, index)];
      if (el && index >= 0) {
        const span = Math.max(0.8, Math.min(6, lines[index].endTime - lines[index].time) * 0.92);
        el.style.setProperty('--fill', `${Math.max(0, Math.min(1, (t - lines[index].time) / span)) * 100}%`);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [lines]);

  // Keep the sung line a third of the way down. (scrollIntoView would move the whole wall.)
  useEffect(() => {
    const el = box.current;
    if (!el || !lines.length || Date.now() < holdUntil.current) return;
    const line = el.children[Math.max(0, active)];
    if (line) el.scrollTo({ top: line.offsetTop - el.clientHeight * 0.34, behavior: 'smooth' });
  }, [active, lines]);

  // Untimed lyrics have no moving highlight, only a gentle drift down.
  useEffect(() => {
    const el = box.current;
    if (!el || lines.length || !duration || Date.now() < holdUntil.current) return;
    el.scrollTo({ top: (el.scrollHeight - el.clientHeight) * Math.min(1, currentTime / duration), behavior: 'smooth' });
  }, [currentTime, duration, lines.length]);

  const hold = () => (holdUntil.current = Date.now() + 4000);
  const message = !data ? 'Finding lyrics…' : !lines.length && !plain.length ? 'No exact lyrics for this one.' : null;

  return (
    <div ref={box} className={s.lyrics} style={style} onWheel={hold} onTouchStart={hold} aria-label="Lyrics">
      {message ? (
        <p className={s.message}>{message}</p>
      ) : lines.length ? (
        lines.map((line, i) => (
          <button
            key={`${line.time}-${i}`}
            type="button"
            className={`${s.line} ${i === active ? s.active : ''} ${i < active ? s.past : ''} ${Math.abs(i - Math.max(0, active)) > 2 ? s.far : ''}`}
            onClick={() => {
              holdUntil.current = 0;
              seek(line.time);
            }}
          >
            {line.kind === 'interlude' ? '• • •' : line.text}
          </button>
        ))
      ) : (
        plain.map((text, i) => <p key={i} className={s.plain}>{text}</p>)
      )}
    </div>
  );
}
