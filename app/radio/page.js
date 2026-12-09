'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Play, Radio as RadioIcon } from 'lucide-react';
import useStore from '../../store/useStore';
import { EmptyState, Equalizer, Page, PageHeader } from '../../components/ui';

export default function RadioPage() {
  const [stations, setStations] = useState(null);
  const playFrom = useStore((s) => s.playFrom);
  const currentId = useStore((s) => s.currentSong?.id);
  const isPlaying = useStore((s) => s.isPlaying);

  useEffect(() => {
    fetch('/api/search?q=radio%20mix%20hits')
      .then((res) => res.json())
      .then((data) => setStations(Array.isArray(data) ? data.slice(0, 12) : []))
      .catch(() => setStations([]));
  }, []);

  return (
    <Page>
      <PageHeader eyebrow="Non-stop mixes" title="Radio" />
      {stations?.length === 0 ? (
        <EmptyState icon={RadioIcon} title="No stations right now" hint="Check your connection and try again." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
          {(stations ?? Array.from({ length: 6 })).map((song, i) =>
            song ? (
              <motion.button
                key={song.id}
                type="button"
                onClick={() => playFrom(song, stations)}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                whileHover={{ y: -4 }}
                whileTap={{ scale: 0.97 }}
                className="group sheen aspect-video rounded-[2rem] border border-white/10 text-left shadow-2xl"
              >
                <img src={song.thumbnail} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <span className="liquid-glass !absolute left-3 right-3 bottom-3 flex items-center gap-3 rounded-3xl p-3">
                  <span className="w-11 h-11 shrink-0 rounded-full accent-fill flex items-center justify-center">
                    {currentId === song.id ? <Equalizer paused={!isPlaying} /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold truncate">{song.title}</span>
                    <span className="block text-xs text-white/60">SunGeet Radio</span>
                  </span>
                </span>
              </motion.button>
            ) : (
              <div key={i} className="aspect-video rounded-[2rem] glass-tile animate-pulse" />
            )
          )}
        </div>
      )}
    </Page>
  );
}
