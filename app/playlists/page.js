'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, ChevronLeft, ListMusic, Play, Plus, SortAsc, Trash2 } from 'lucide-react';
import useStore from '../../store/useStore';
import PremiumGuard from '../../components/PremiumGuard';
import { EmptyState, Modal, Page, PageHeader, SongRow } from '../../components/ui';

const toTrack = (ps) => ({
  id: ps.song_id?.trim(),
  title: ps.title,
  author: ps.author,
  thumbnail: ps.thumbnail,
});

const pill = 'glass-tile rounded-full px-4 py-2.5 flex items-center gap-2 text-xs font-bold active:scale-95';

export default function PlaylistsPage() {
  const { userPlaylists, fetchPlaylists, createPlaylist, deletePlaylist, sortPlaylist, removeSongFromPlaylist, playFrom } = useStore();
  const [name, setName] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showGuard, setShowGuard] = useState(false);

  useEffect(() => {
    fetchPlaylists();
  }, [fetchPlaylists]);

  const closeCreate = useCallback(() => setIsCreating(false), []);
  const closeDelete = useCallback(() => setConfirmDelete(false), []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const result = await createPlaylist(name.trim());
    if (result?.error === 'limit_reached') {
      setIsCreating(false);
      setShowGuard(true);
    } else if (result) {
      setName('');
      setIsCreating(false);
      setActiveId(result.id);
    }
  };

  const active = userPlaylists.find((p) => p.id === activeId);
  const tracks = active?.playlist_songs?.map(toTrack) ?? [];

  const playAll = () => {
    if (!tracks.length) return;
    useStore.setState({ playlist: tracks, shuffleNextId: null });
    useStore.getState().setCurrentSong(tracks[0]);
  };

  return (
    <Page>
      {!active ? (
        <>
          <PageHeader
            eyebrow="Your mixes"
            title="Playlists"
            action={
              <button type="button" onClick={() => setIsCreating(true)} className="accent-fill sheen rounded-full px-5 py-2.5 text-sm font-bold flex items-center gap-2 active:scale-95 transition-transform">
                <Plus size={18} /> New playlist
              </button>
            }
          />
          {userPlaylists.length === 0 ? (
            <EmptyState icon={ListMusic} title="No playlists yet" hint="Sign in and create one to save your favourite tracks." />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
              {userPlaylists.map((p, i) => (
                <motion.button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveId(p.id)}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  whileHover={{ y: -6 }}
                  whileTap={{ scale: 0.96 }}
                  className="group glass-tile rounded-3xl p-3 text-left min-w-0"
                >
                  <span className="sheen aspect-square rounded-2xl bg-gradient-to-br from-[#fa2d48]/45 to-[#9b4dff]/45 flex items-center justify-center overflow-hidden">
                    {p.playlist_songs?.[0]?.thumbnail ? (
                      <img src={p.playlist_songs[0].thumbnail} alt="" className="absolute inset-0 w-full h-full object-cover" />
                    ) : (
                      <ListMusic size={48} />
                    )}
                  </span>
                  <span className="block mt-3 px-1 font-bold truncate">{p.name}</span>
                  <span className="block px-1 pb-1 text-xs text-white/45">{p.playlist_songs?.length || 0} songs</span>
                </motion.button>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <button type="button" onClick={() => setActiveId(null)} className={`${pill} mb-6`}>
            <ChevronLeft size={16} /> All playlists
          </button>
          <PageHeader eyebrow={`Playlist · ${tracks.length} songs`} title={active.name} />
          <div className="flex flex-wrap items-center gap-3 mb-8">
            <button type="button" onClick={playAll} disabled={!tracks.length} className="bg-white text-black rounded-full px-7 py-2.5 font-bold flex items-center gap-2 active:scale-95 transition-transform disabled:opacity-40">
              <Play size={18} fill="currentColor" /> Play all
            </button>
            <button type="button" onClick={() => sortPlaylist(active.id, 'name')} className={pill}>
              <SortAsc size={15} /> A–Z
            </button>
            <button type="button" onClick={() => sortPlaylist(active.id, 'date')} className={pill}>
              <Calendar size={15} /> Recent
            </button>
            <button type="button" onClick={() => setConfirmDelete(true)} className={`${pill} text-[#ff6b81]`}>
              <Trash2 size={15} /> Delete
            </button>
          </div>

          {tracks.length === 0 ? (
            <EmptyState icon={ListMusic} title="This playlist is empty" hint="Use the add-to-playlist button on any song." />
          ) : (
            <div className="max-w-4xl space-y-1">
              {tracks.map((track, i) => (
                <SongRow
                  key={active.playlist_songs[i].id}
                  song={track}
                  list={tracks}
                  index={i}
                  trailing={
                    <button
                      type="button"
                      onClick={() => removeSongFromPlaylist(active.id, active.playlist_songs[i].song_id)}
                      aria-label={`Remove ${track.title}`}
                      className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full text-white/35 hover:text-[#ff6b81] hover:bg-white/10"
                    >
                      <Trash2 size={16} />
                    </button>
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      <Modal open={isCreating} onClose={closeCreate} title="Name your playlist">
        <form onSubmit={handleCreate} className="px-6 pb-6">
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="My awesome mix" aria-label="Playlist name" className="glass-field w-full rounded-2xl px-4 py-3 mb-4" />
          <button type="submit" className="accent-fill w-full rounded-2xl py-3 font-bold active:scale-95 transition-transform">Create</button>
        </form>
      </Modal>

      <Modal open={confirmDelete} onClose={closeDelete} title="Delete playlist?">
        <div className="px-6 pb-6">
          <p className="text-sm text-white/55 mb-5">“{active?.name}” will be removed permanently.</p>
          <div className="flex gap-3">
            <button type="button" onClick={closeDelete} className="glass-tile flex-1 rounded-2xl py-3 font-bold">Cancel</button>
            <button
              type="button"
              onClick={() => {
                deletePlaylist(active.id);
                setConfirmDelete(false);
                setActiveId(null);
              }}
              className="flex-1 rounded-2xl py-3 font-bold bg-[#fa2d48] active:scale-95 transition-transform"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>

      <PremiumGuard isOpen={showGuard} onClose={() => setShowGuard(false)} featureName="Unlimited Playlists" />
    </Page>
  );
}
