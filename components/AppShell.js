'use client';

import { useEffect, useLayoutEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ClerkProvider } from '@clerk/nextjs';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import Navigation from './Navigation';
import Sidebar from './Sidebar';
import Player from './Player';
import Lyrics from './Lyrics';
import TabBar from './TabBar';
import PlaylistPicker from './PlaylistPicker';
import ActivityTracker from './ActivityTracker';
import EmbedTile from './EmbedTile';
import RecordWall from './RecordWall';
import AestheticShell from './aesthetic/Shell';
import useStore from '../store/useStore';
import useAuthStore from '../store/authStore';

const EASE = [0.22, 1, 0.36, 1];
const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.3, ease: EASE } };

export default function AppShell({ children }) {
  const initialize = useAuthStore((s) => s.initialize);
  const pathname = usePathname();

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // The aesthetic theme covers every section: the record wall at home, the same
  // room for everything else.
  const isAesthetic = useStore((s) => s.isAesthetic);

  // After a reload, go straight back to the theme: before paint, and without the fade.
  const restored = useStore((s) => s.themeRestored);
  const restoreTheme = useStore((s) => s.restoreTheme);
  useLayoutEffect(restoreTheme, [restoreTheme]);

  // Lets the popups and lyrics (rendered outside the theme) turn light too.
  useEffect(() => {
    document.documentElement.toggleAttribute('data-aesthetic', isAesthetic);
  }, [isAesthetic]);

  return (
    <ClerkProvider>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: EASE }}>
        <AnimatePresence key={String(restored)} mode="wait" initial={false}>
          {isAesthetic ? (
            <motion.div key="aesthetic" {...fade}>
              {pathname === '/' ? <RecordWall /> : <AestheticShell>{children}</AestheticShell>}
            </motion.div>
          ) : (
            <motion.div key="classic" {...fade}>
              <div className="flex h-dvh overflow-hidden">
                <Sidebar />
                <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden no-scrollbar pb-[calc(var(--tabbar-h)+var(--safe-b)+6.5rem)] lg:pb-32">
                  <Navigation />
                  <motion.div key={pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                    {children}
                  </motion.div>
                </main>
              </div>
              <TabBar />
            </motion.div>
          )}
        </AnimatePresence>
        <Player />
        <EmbedTile />
        <Lyrics />
        <PlaylistPicker />
        <ActivityTracker />
      </MotionConfig>
    </ClerkProvider>
  );
}
