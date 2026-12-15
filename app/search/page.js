'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, Suspense } from 'react';
import { motion } from 'framer-motion';
import { Search as SearchIcon } from 'lucide-react';
import { recordQuery } from '../../store/useStore';
import { EmptyState, Page, PageHeader, RowSkeletons, SectionTitle, SongCard, cardGrid } from '../../components/ui';

const CATEGORIES = [
  { name: 'Pop', img: 'photo-1514525253161-7a46d19cd819', color: '#fa2d48' },
  { name: 'Nepali', img: 'photo-1511671782779-c97d3d27a1d4', color: '#af52de' },
  { name: 'Dance', img: 'photo-1493225255756-d9584f8606e9', color: '#ff9500' },
  { name: 'Rock', img: 'photo-1498019559366-a1cbd07b5160', color: '#fdbb2d' },
  { name: 'Chill', img: 'photo-1501612780327-45045538702b', color: '#30d158' },
  { name: 'Electronic', img: 'photo-1470225620780-dba8ba36b745', color: '#5856d6' },
];

function SearchContent() {
  const router = useRouter();
  const query = useSearchParams().get('q') || '';
  const [data, setData] = useState({ query: '', songs: [] });
  const loading = Boolean(query) && data.query !== query;

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((songs) => setData({ query, songs: Array.isArray(songs) ? songs : [] }))
      .catch((err) => err.name !== 'AbortError' && setData({ query, songs: [] }));
    return () => controller.abort();
  }, [query]);

  const search = (term) => {
    if (!term.trim()) return;
    recordQuery(term);
    router.push(`/search?q=${encodeURIComponent(term.trim())}`);
  };

  return (
    <Page>
      <PageHeader eyebrow={query ? 'Results for' : 'Find your sound'} title={query || 'Search'} />

      {!query ? (
        <>
          <SectionTitle>Browse categories</SectionTitle>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-5">
            {CATEGORIES.map((cat, i) => (
              <motion.button
                key={cat.name}
                type="button"
                onClick={() => search(`${cat.name} songs`)}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.05 }}
                whileTap={{ scale: 0.95 }}
                className="group sheen aspect-[16/10] rounded-3xl border border-white/10 text-left shadow-lg"
              >
                <img src={`https://images.unsplash.com/${cat.img}?w=400&q=80`} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
                <span className="absolute inset-0 opacity-45 group-hover:opacity-60 transition-opacity" style={{ backgroundColor: cat.color }} />
                <span className="absolute left-4 bottom-3 text-lg font-black drop-shadow">{cat.name}</span>
              </motion.button>
            ))}
          </div>
        </>
      ) : loading ? (
        <RowSkeletons count={12} />
      ) : data.songs.length > 0 ? (
        <div className={cardGrid}>
          {data.songs.map((song, i) => <SongCard key={song.id} song={song} list={data.songs} index={i} />)}
        </div>
      ) : (
        <EmptyState icon={SearchIcon} title="No tracks found" hint="Check the spelling or try a different search." />
      )}
    </Page>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<Page><RowSkeletons count={12} /></Page>}>
      <SearchContent />
    </Suspense>
  );
}
