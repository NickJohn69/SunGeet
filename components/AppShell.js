'use client';

import { useEffect } from 'react';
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
import RecordWall from './RecordWall';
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

  // The home page can switch to the full-screen record wall, which brings its own chrome.
  const isAesthetic = useStore((s) => s.isAesthetic);
  const isWall = pathname === '/' && isAesthetic;

  return (
    <ClerkProvider>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: EASE }}>
        <AnimatePresence mode="wait" initial={false}>
          {isWall ? (
            <motion.div key="wall" {...fade}>
              <RecordWall />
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
        <Lyrics />
        <PlaylistPicker />
        <ActivityTracker />
      </MotionConfig>
    </ClerkProvider>
  );
}
