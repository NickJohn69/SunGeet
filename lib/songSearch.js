// Several searches merged into one shuffled list. Kept for the session so coming back
// to a screen is instant.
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
