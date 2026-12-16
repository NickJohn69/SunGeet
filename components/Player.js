'use client';

import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import useStore from '../store/useStore';
import { initAudioEngine, seekBy, togglePlay } from '../lib/audioEngine';

function useKeyboardShortcuts() {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      const store = useStore.getState();
      if (!store.currentSong) return;

      if (e.key === ' ') {
        // A focused button already handles space itself.
        if (el.closest?.('button, a, [role="slider"]')) return;
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight') {
        seekBy(5);
      } else if (e.key === 'ArrowLeft') {
        seekBy(-5);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.key === 'ArrowUp' ? 0.1 : -0.1;
        store.setVolume(Math.max(0, Math.min(1, store.volume + step)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}

/** Runs the playback engine and keyboard shortcuts. The controls live in the theme. */
export default function Player() {
  const fetchPlaylists = useStore((s) => s.fetchPlaylists);

  useKeyboardShortcuts();

  useEffect(() => {
    initAudioEngine();
  }, []);

  useEffect(() => {
    fetchPlaylists();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) fetchPlaylists();
    });
    return () => subscription?.unsubscribe?.();
  }, [fetchPlaylists]);

  return null;
}
