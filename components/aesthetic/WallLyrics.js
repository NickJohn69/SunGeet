'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import usePlayback from '../../store/usePlaybackStore';
import { seek } from '../../lib/audioEngine';
import { parseLRC } from '../Lyrics';
import s from './WallLyrics.module.css';

function useLyrics(song) {
  const [result, setResult] = useState({ id: null });
  useEffect(() => {
    let cancelled = false;
    const query = new URLSearchParams({
      id: song.id.startsWith('local-') ? '' : song.id,
      title: song.title || '',
      artist: song.author || '',
      duration: song.durationSeconds || 0,
    });
    fetch(`/api/lyrics?${query}`)
      .then((res) => res.json())
      .catch(() => ({}))
      .then((data) => !cancelled && setResult({ id: song.id, ...data }));
    return () => {
      cancelled = true;
    };
  }, [song.id, song.title, song.author, song.durationSeconds]);
  return result.id === song.id ? result : null; // null while loading
}

/** Spotify-style lyrics: the sung line fills with ink, a click jumps there. */
export default function WallLyrics({ song, style }) {
  const data = useLyrics(song);
  const currentTime = usePlayback((st) => st.currentTime);
  const duration = usePlayback((st) => st.duration);
  const box = useRef(null);
  const holdUntil = useRef(0); // no auto-scroll while the reader is scrolling

  const lines = useMemo(() => parseLRC(data?.syncedLyrics), [data?.syncedLyrics]);
  const plain = useMemo(() => (data?.lyrics || '').split('\n').filter((l) => l.trim()), [data?.lyrics]);

  let active = -1;
  for (let i = 0; i < lines.length && lines[i].time <= currentTime + 0.15; i++) active = i;

  // Keep the sung line a third of the way down. (scrollIntoView would move the whole wall.)
  useEffect(() => {
    const el = box.current;
    if (!el || Date.now() < holdUntil.current) return;
    if (lines.length) {
      const line = el.children[Math.max(0, active)];
      if (line) el.scrollTo({ top: line.offsetTop - el.clientHeight * 0.34, behavior: 'smooth' });
    }
  }, [active, lines]);

  // Untimed lyrics drift along with the song instead.
  useEffect(() => {
    const el = box.current;
    if (!el || lines.length || !duration || Date.now() < holdUntil.current) return;
    el.scrollTo({ top: (el.scrollHeight - el.clientHeight) * Math.min(1, currentTime / duration), behavior: 'smooth' });
  }, [currentTime, duration, lines.length]);

  const hold = () => (holdUntil.current = Date.now() + 4000);
  const message = !data ? 'Finding lyrics…' : !lines.length && !plain.length ? 'No lyrics for this one yet.' : null;

  return (
    <div ref={box} className={s.lyrics} style={style} onWheel={hold} onTouchStart={hold} aria-label="Lyrics">
      {message ? (
        <p className={s.message}>{message}</p>
      ) : lines.length ? (
        lines.map((line, i) => {
          const isActive = i === active;
          const fill = isActive ? Math.min(1, (currentTime - line.time) / Math.max(1, Math.min(6, line.endTime - line.time) * 0.9)) : 0;
          const distance = active < 0 ? i : Math.abs(i - active);
          return (
            <button
              key={`${line.time}-${i}`}
              type="button"
              className={`${s.line} ${isActive ? s.active : ''} ${i < active ? s.past : ''} ${distance > 2 ? s.far : ''}`}
              style={isActive ? { '--fill': `${Math.max(0, fill) * 100}%` } : undefined}
              onClick={() => {
                holdUntil.current = 0;
                seek(line.time);
              }}
            >
              {line.kind === 'interlude' ? '• • •' : line.text}
            </button>
          );
        })
      ) : (
        plain.map((text, i) => <p key={i} className={s.plain}>{text}</p>)
      )}
    </div>
  );
}
