'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ClerkProvider } from '@clerk/nextjs';
import { MotionConfig, motion } from 'framer-motion';
import Navigation from './Navigation';
import Sidebar from './Sidebar';
import Player from './Player';
import Lyrics from './Lyrics';
import TabBar from './TabBar';
import PlaylistPicker from './PlaylistPicker';
import AmbientBackground from './AmbientBackground';
import ActivityTracker from './ActivityTracker';
import useAuthStore from '../store/authStore';

export default function AppShell({ children }) {
  const initialize = useAuthStore((s) => s.initialize);
  const pathname = usePathname();

  useEffect(() => {
    initialize();
  }, [initialize]);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);

  // The home page is the full-screen record wall, which brings its own chrome.
  const isWall = pathname === '/';

  return (
    <ClerkProvider>
      <MotionConfig reducedMotion="user">
        {isWall ? children : (
          <>
            <AmbientBackground />
            <div className="flex h-dvh overflow-hidden">
              <Sidebar />
              <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden no-scrollbar pb-[calc(var(--tabbar-h)+var(--safe-b)+6.5rem)] lg:pb-32">
                <Navigation />
                <motion.div key={pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}>
                  {children}
                </motion.div>
              </main>
            </div>
            <TabBar />
          </>
        )}
        <Player />
        <Lyrics />
        <PlaylistPicker />
        <ActivityTracker />
      </MotionConfig>
    </ClerkProvider>
  );
}
