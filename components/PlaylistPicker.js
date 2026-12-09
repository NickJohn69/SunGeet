'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import useStore from '../store/useStore';
import PremiumGuard from './PremiumGuard';
import { Modal } from './ui';

export default function PlaylistPicker() {
  const song = useStore((s) => s.pickerSong);
  const close = useStore((s) => s.closePlaylistPicker);
  const playlists = useStore((s) => s.userPlaylists);
  const addSongToPlaylist = useStore((s) => s.addSongToPlaylist);
  const setNowPlayingOpen = useStore((s) => s.setNowPlayingOpen);
  const router = useRouter();
  const [showGuard, setShowGuard] = useState(false);

  const add = async (playlistId) => {
    const target = song;
    close();
    const result = await addSongToPlaylist(playlistId, target);
    if (result?.error === 'limit_reached') setShowGuard(true);
  };

  return (
    <>
      <Modal open={Boolean(song)} onClose={close} title="Add to playlist">
        <div className="px-3 pb-3 max-h-[50vh] overflow-y-auto no-scrollbar">
          {playlists.length === 0 ? (
            <div className="px-6 py-8 text-center">
              <p className="text-sm text-white/50 mb-5">You don’t have any playlists yet.</p>
              <button
                type="button"
                onClick={() => {
                  close();
                  setNowPlayingOpen(false);
                  router.push('/playlists');
                }}
                className="accent-fill rounded-full px-6 py-3 text-sm font-bold"
              >
                Create a playlist
              </button>
            </div>
          ) : (
            playlists.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => add(p.id)}
                className="w-full flex items-center gap-4 p-3 rounded-2xl text-left hover:bg-white/10 active:scale-[0.98] transition-all"
              >
                <span className="w-11 h-11 rounded-xl glass-tile flex items-center justify-center text-[#ff6b81]">
                  <Plus size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block font-bold truncate">{p.name}</span>
                  <span className="block text-xs text-white/40">{p.playlist_songs?.length || 0} tracks</span>
                </span>
              </button>
            ))
          )}
        </div>
      </Modal>
      <PremiumGuard isOpen={showGuard} onClose={() => setShowGuard(false)} featureName="Unlimited Songs per Playlist" />
    </>
  );
}
