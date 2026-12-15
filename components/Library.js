'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Play, Shuffle, Sparkles, Flame, Disc3 } from 'lucide-react';
import useStore, { getPersonalisedQueries, getTopArtists } from '../store/useStore';
import { Page, PageHeader, RowSkeletons, SectionTitle, SongCard, SongRow, cardGrid, rowGrid, useMounted } from './ui';

// Kept for the session so coming back to Home is instant.
const cache = new Map();

export async function searchMany(queries, limit) {
  const key = queries.join('|');
  if (cache.has(key)) return cache.get(key);

  const results = await Promise.all(
    queries.map((q) =>
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((res) => res.json())
        .then((data) => (Array.isArray(data) ? data : []))
        .catch(() => [])
    )
  );
  const unique = Array.from(new Map(results.flat().filter((s) => s?.id).map((s) => [s.id, s])).values());
  const songs = unique.sort(() => Math.random() - 0.5).slice(0, limit);
  if (songs.length) cache.set(key, songs);
  return songs;
}

function useSongs(queries, limit, enabled) {
  const [songs, setSongs] = useState(null); // null while loading
  const key = queries.join('|');

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    searchMany(key.split('|'), limit).then((result) => !cancelled && setSongs(result));
    return () => {
      cancelled = true;
    };
  }, [key, limit, enabled]);

  return songs;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function Hero({ songs }) {
  const playFrom = useStore((s) => s.playFrom);
  return (
    <div className="-mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 mb-10 flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 sm:scroll-px-6 lg:scroll-px-8">
      {(songs ? songs.slice(0, 4) : [null, null, null]).map((song, i) =>
        song ? (
          <motion.button
            key={song.id}
            type="button"
            onClick={() => playFrom(song, songs)}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            whileTap={{ scale: 0.98 }}
            className="group sheen shrink-0 snap-start w-[85%] sm:w-[440px] aspect-[16/10] rounded-[2rem] text-left border border-white/10"
          >
            <img src={song.thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
            <span className="liquid-glass !absolute left-3 right-3 bottom-3 flex items-center gap-3 rounded-3xl p-3">
              <span className="flex-1 min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{i === 0 ? "Editor's pick" : 'New release'}</span>
                <span className="block font-bold truncate">{song.title}</span>
                <span className="block text-xs text-white/60 truncate">{song.author}</span>
              </span>
              <span className="w-11 h-11 shrink-0 rounded-full bg-white text-black flex items-center justify-center transition-transform group-hover:scale-110">
                <Play size={18} fill="currentColor" className="ml-0.5" />
              </span>
            </span>
          </motion.button>
        ) : (
          <div key={i} className="shrink-0 w-[85%] sm:w-[440px] aspect-[16/10] rounded-[2rem] glass-tile animate-pulse" />
        )
      )}
    </div>
  );
}

function HomeContent() {
  const fetchPlaylists = useStore((s) => s.fetchPlaylists);
  const playFrom = useStore((s) => s.playFrom);
  const setAesthetic = useStore((s) => s.setAesthetic);
  const isHome = usePathname() === '/';

  // Snapshot history once, so playing a song doesn't reshuffle the page.
  const [history] = useState(() => ({ artists: getTopArtists(4), queries: getPersonalisedQueries().slice(0, 4) }));
  const [year] = useState(() => new Date().getFullYear());
  const hasHistory = history.artists.length > 0;

  const trending = useSongs([`new music releases ${year}`, `popular hits ${year}`, 'latest trending songs'], 48, true);
  const personal = useSongs(history.queries, 24, hasHistory);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  const shuffleAll = () => {
    if (!trending?.length) return;
    const shuffled = [...trending].sort(() => Math.random() - 0.5);
    const current = useStore.getState().currentSong?.id;
    playFrom(shuffled.find((s) => s.id !== current) || shuffled[0], shuffled);
  };

  return (
    <Page>
      <PageHeader
        eyebrow={greeting()}
        title={hasHistory ? 'For You' : 'Discover'}
        action={
          <div className="flex items-center gap-2">
            {isHome && (
              <button type="button" onClick={() => setAesthetic(true)} className="rounded-full border border-white/15 px-5 py-2.5 text-sm font-bold flex items-center gap-2 hover:bg-white/10 active:scale-95 transition">
                <Disc3 size={17} /> Aesthetic
              </button>
            )}
            <button type="button" onClick={shuffleAll} disabled={!trending?.length} className="accent-fill rounded-full px-5 py-2.5 text-sm font-bold flex items-center gap-2 active:scale-95 transition disabled:opacity-50">
              <Shuffle size={17} /> Shuffle
            </button>
          </div>
        }
      />

      <Hero songs={trending} />

      {hasHistory && (
        <section className="mb-10">
          <SectionTitle icon={Sparkles}>Made for you</SectionTitle>
          <div className="flex flex-wrap gap-2 mb-4">
            {history.artists.map((artist) => (
              <span key={artist} className="glass-tile rounded-full px-4 py-1.5 text-xs font-bold text-white/70">{artist}</span>
            ))}
          </div>
          {personal ? (
            <div className={rowGrid}>
              {personal.slice(0, 12).map((song, i) => <SongRow key={song.id} song={song} list={personal} index={i} />)}
            </div>
          ) : (
            <RowSkeletons />
          )}
        </section>
      )}

      <section className="mb-10">
        <SectionTitle icon={Flame}>Best new songs</SectionTitle>
        {!trending ? (
          <RowSkeletons count={12} />
        ) : trending.length === 0 ? (
          <p className="text-sm text-white/50">Couldn’t load songs. Check your connection and refresh.</p>
        ) : (
          <div className={rowGrid}>
            {trending.slice(4, 16).map((song, i) => <SongRow key={song.id} song={song} list={trending} index={i} />)}
          </div>
        )}
      </section>

      {trending && trending.length > 16 && (
        <section>
          <SectionTitle icon={Disc3}>New this week</SectionTitle>
          <div className={cardGrid}>
            {trending.slice(16, 28).map((song, i) => <SongCard key={song.id} song={song} list={trending} index={i} />)}
          </div>
        </section>
      )}
    </Page>
  );
}

export default function Library() {
  const mounted = useMounted();
  return mounted ? <HomeContent /> : null;
}
