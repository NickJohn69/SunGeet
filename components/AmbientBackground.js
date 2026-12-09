'use client';

import { AnimatePresence, motion } from 'framer-motion';
import useStore from '../store/useStore';
import { useMounted } from './ui';

// The page takes on the colours of whatever is playing.
export default function AmbientBackground() {
  const mounted = useMounted();
  const artwork = useStore((s) => s.currentSong?.thumbnail);

  return (
    <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <span className="aurora aurora-1" />
      <span className="aurora aurora-2" />
      <span className="aurora aurora-3" />
      <AnimatePresence>
        {mounted && artwork && (
          <motion.img
            key={artwork}
            src={artwork}
            alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.22 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2 }}
            className="absolute inset-0 w-full h-full object-cover scale-125 blur-[90px] saturate-200"
          />
        )}
      </AnimatePresence>
    </div>
  );
}
