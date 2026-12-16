/** Queue and play an audio file from this device. */
export function importLocalSong(file, { addToPlaylist, setCurrentSong }) {
  if (!file?.type.startsWith('audio/')) return;
  const song = {
    id: `local-${Date.now()}`,
    title: file.name.replace(/\.[^/.]+$/, ''),
    author: 'Local File',
    thumbnail: '/icons/icon-512.png',
    localUrl: URL.createObjectURL(file),
  };
  addToPlaylist(song);
  setCurrentSong(song);
}
