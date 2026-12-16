'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ClerkProvider } from '@clerk/nextjs';
import { MotionConfig } from 'framer-motion';
import Player from './Player';
import Lyrics from './Lyrics';
import PlaylistPicker from './PlaylistPicker';
import ActivityTracker from './ActivityTracker';
import EmbedTile from './EmbedTile';
import { useMounted } from './ui';
import RecordWall from './RecordWall';
import AestheticShell from './aesthetic/Shell';
import useAuthStore from '../store/authStore';

const EASE = [0.22, 1, 0.36, 1];

export default function AppShell({ children }) {
  const initialize = useAuthStore((s) => s.initialize);
  const pathname = usePathname();
  const mounted = useMounted(); // the theme is laid out from the window's size

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // The record wall at home, the same room for every other section.
  return (
    <ClerkProvider>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: EASE }}>
        {mounted && (pathname === '/' ? <RecordWall /> : <AestheticShell>{children}</AestheticShell>)}
        <Player />
        <EmbedTile />
        <Lyrics />
        <PlaylistPicker />
        <ActivityTracker />
      </MotionConfig>
    </ClerkProvider>
  );
}
