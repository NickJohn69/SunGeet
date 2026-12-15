'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ListMusic, ListPlus, Play, Plus, Trash2 } from 'lucide-react';
import useStore, { getTopArtists, recordQuery } from '../../store/useStore';
import useAuthStore from '../../store/authStore';
import { searchMany } from '../Library';
import s from './Shell.module.css';

function useJson(url) {
  const [result, setResult] = useState({ url: null, data: [] });
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then((res) => res.json())
      .catch(() => [])
      .then((data) => !cancelled && setResult({ url, data: Array.isArray(data) ? data : [] }));
    return () => {
      cancelled = true;
    };
  }, [url]);
  return url && result.url === url ? result.data : null; // null while loading
}

const searchUrl = (q, type) => `/api/search?q=${encodeURIComponent(q)}${type ? `&type=${type}` : ''}`;

function Heading({ eyebrow, title, children }) {
  return (
    <div className={s.head}>
      <div>
        <div className={s.eyebrow}>{eyebrow}</div>
        <h1 className={s.title}>{title}</h1>
      </div>
      {children && <div className={s.chips}>{children}</div>}
    </div>
  );
}

const Note = ({ children }) => <div className={s.note}>{children}</div>;

function Card({ image, title, subtitle, current, round, onClick }) {
  return (
    <button type="button" className={`${s.card} ${current ? s.current : ''} ${round ? s.round : ''}`} onClick={onClick}>
      <span className={s.art}>{image ? <img src={image} alt="" loading="lazy" /> : <ListMusic size={28} />}</span>
      <span className={s.name}>{title}</span>
      <span className={s.sub}>{subtitle}</span>
    </button>
  );
}

function SongGrid({ songs, empty = 'Nothing found. Try something else.' }) {
  const playFrom = useStore((st) => st.playFrom);
  const currentId = useStore((st) => st.currentSong?.id);
  if (!songs) return <Note>Loading…</Note>;
  if (!songs.length) return <Note>{empty}</Note>;
  return (
    <div className={s.grid}>
      {songs.map((song) => (
        <Card key={song.id} image={song.thumbnail} title={song.title} subtitle={song.author} current={song.id === currentId} onClick={() => playFrom(song, songs)} />
      ))}
    </div>
  );
}

function SongRows({ songs, onRemove }) {
  const playFrom = useStore((st) => st.playFrom);
  const openPlaylistPicker = useStore((st) => st.openPlaylistPicker);
  const currentId = useStore((st) => st.currentSong?.id);
  return songs.map((song) => (
    <div key={song.id} className={`${s.row} ${song.id === currentId ? s.current : ''}`}>
      <button type="button" className={s.rowMain} onClick={() => playFrom(song, songs)}>
        <img src={song.thumbnail} alt="" loading="lazy" />
        <span>
          <span className={s.name}>{song.title}</span>
          <span className={s.sub}>{song.author}</span>
        </span>
      </button>
      {onRemove ? (
        <button type="button" className={s.icon} aria-label={`Remove ${song.title}`} onClick={() => onRemove(song)}><Trash2 size={14} /></button>
      ) : (
        <button type="button" className={s.icon} aria-label={`Add ${song.title} to a playlist`} onClick={() => openPlaylistPicker(song)}><ListPlus size={15} /></button>
      )}
    </div>
  ));
}

// ── Search ──────────────────────────────────────────────────
const CATEGORIES = ['Pop', 'Nepali', 'Dance', 'Rock', 'Chill', 'Electronic'];

function SearchView() {
  const router = useRouter();
  const query = useSearchParams().get('q') || '';
  const [text, setText] = useState(query);
  const songs = useJson(query ? searchUrl(query) : null);

  const search = (term) => {
    if (!term.trim()) return;
    setText(term);
    recordQuery(term);
    router.push(`/search?q=${encodeURIComponent(term.trim())}`);
  };

  return (
    <>
      <Heading eyebrow={query ? 'Results for' : 'Find your sound'} title={query || 'Search'} />
      <form onSubmit={(e) => { e.preventDefault(); search(text); }}>
        <input className={s.field} value={text} onChange={(e) => setText(e.target.value)} placeholder="Songs or artists, then press Enter" aria-label="Search songs" />
      </form>
      <div className={s.chips}>
        {CATEGORIES.map((name) => (
          <button key={name} type="button" className={s.chip} onClick={() => search(`${name} songs`)}>{name}</button>
        ))}
      </div>
      {query && <SongGrid songs={songs} />}
    </>
  );
}

// ── New and Radio ───────────────────────────────────────────
function NewView() {
  const [songs, setSongs] = useState(null);
  useEffect(() => {
    let cancelled = false;
    const year = new Date().getFullYear();
    searchMany([`new music releases ${year}`, `popular hits ${year}`, 'latest trending songs'], 48)
      .then((result) => !cancelled && setSongs(result));
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <>
      <Heading eyebrow="Fresh this week" title="New" />
      <SongGrid songs={songs} empty="Couldn’t load songs. Check your connection." />
    </>
  );
}

function RadioView() {
  const stations = useJson(searchUrl('radio mix hits'));
  return (
    <>
      <Heading eyebrow="Non-stop mixes" title="Radio" />
      <SongGrid songs={stations?.slice(0, 12) ?? null} empty="No stations right now." />
    </>
  );
}

// ── Artists ─────────────────────────────────────────────────
function ArtistsView() {
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [artist, setArtist] = useState(null);
  const [recent, setRecent] = useState(() => getTopArtists(12).map((name) => ({ id: name, name })));
  const found = useJson(query ? searchUrl(query, 'artist') : null);
  const songs = useJson(artist ? searchUrl(`${artist.name} songs`) : null);
  const artists = query ? found : recent;

  // Fill in photos for the recently played names, keeping the names as they were.
  useEffect(() => {
    let cancelled = false;
    getTopArtists(12).forEach((name) =>
      fetch(searchUrl(name, 'artist'))
        .then((res) => res.json())
        .then((data) => {
          const thumbnail = data?.[0]?.thumbnail;
          if (!cancelled && thumbnail) setRecent((list) => list.map((a) => (a.name === name ? { ...a, thumbnail } : a)));
        })
        .catch(() => {})
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (artist) {
    return (
      <>
        <Heading eyebrow="Artist" title={artist.name}>
          <button type="button" className={s.chip} onClick={() => setArtist(null)}>Back</button>
        </Heading>
        {songs ? <SongRows songs={songs} /> : <Note>Loading…</Note>}
      </>
    );
  }

  return (
    <>
      <Heading eyebrow={query ? 'Results' : 'Recently played'} title="Artists" />
      <form onSubmit={(e) => { e.preventDefault(); setQuery(text.trim()); }}>
        <input className={s.field} value={text} onChange={(e) => setText(e.target.value)} placeholder="Find an artist, then press Enter" aria-label="Search artists" />
      </form>
      {!artists ? (
        <Note>Searching…</Note>
      ) : !artists.length ? (
        <Note>{query ? 'No artists found.' : 'Play a song and its artist shows up here.'}</Note>
      ) : (
        <div className={s.grid}>
          {artists.map((a) => (
            <Card key={a.id} round image={a.thumbnail} title={a.name} subtitle={a.subscribers} onClick={() => setArtist(a)} />
          ))}
        </div>
      )}
    </>
  );
}

// ── Playlists ───────────────────────────────────────────────
function PlaylistsView({ onSignIn }) {
  const { userPlaylists, fetchPlaylists, createPlaylist, deletePlaylist, sortPlaylist, removeSongFromPlaylist } = useStore();
  const user = useAuthStore((st) => st.user);
  const [activeId, setActiveId] = useState(null);
  const [name, setName] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (user) fetchPlaylists();
  }, [user, fetchPlaylists]);

  if (!user) {
    return (
      <>
        <Heading eyebrow="Your mixes" title="Playlists" />
        <Note>
          Sign in to create and keep playlists.
          <br />
          <button type="button" className={`${s.chip} ${s.solid}`} onClick={onSignIn}>Sign in</button>
        </Note>
      </>
    );
  }

  const create = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    const result = await createPlaylist(name.trim());
    if (result?.error === 'limit_reached') setMessage('The free plan allows 3 playlists. See Plans for more.');
    else if (!result) setMessage('Couldn’t create the playlist. Try again.');
    else {
      setName('');
      setMessage('');
      setActiveId(result.id);
    }
  };

  const active = userPlaylists.find((p) => p.id === activeId);
  const tracks = active?.playlist_songs?.map((t) => ({ id: t.song_id?.trim(), title: t.title, author: t.author, thumbnail: t.thumbnail })) ?? [];

  if (active) {
    const playAll = () => {
      useStore.setState({ playlist: tracks, shuffleNextId: null });
      useStore.getState().setCurrentSong(tracks[0]);
    };
    return (
      <>
        <Heading eyebrow={`Playlist · ${tracks.length} songs`} title={active.name}>
          <button type="button" className={s.chip} onClick={() => { setActiveId(null); setConfirming(false); }}>Back</button>
          <button type="button" className={`${s.chip} ${s.solid}`} disabled={!tracks.length} onClick={playAll}><Play size={11} fill="currentColor" /> Play all</button>
          <button type="button" className={s.chip} onClick={() => sortPlaylist(active.id, 'name')}>A–Z</button>
          <button type="button" className={s.chip} onClick={() => sortPlaylist(active.id, 'date')}>Recent</button>
          <button
            type="button"
            className={s.chip}
            onClick={() => {
              if (!confirming) return setConfirming(true);
              deletePlaylist(active.id);
              setActiveId(null);
              setConfirming(false);
            }}
          >
            {confirming ? 'Press again to delete' : 'Delete'}
          </button>
        </Heading>
        {tracks.length ? (
          <SongRows songs={tracks} onRemove={(song) => removeSongFromPlaylist(active.id, active.playlist_songs.find((t) => t.song_id?.trim() === song.id).song_id)} />
        ) : (
          <Note>This playlist is empty. Use the add-to-playlist button on any song.</Note>
        )}
      </>
    );
  }

  return (
    <>
      <Heading eyebrow="Your mixes" title="Playlists" />
      <form className={s.form} onSubmit={create}>
        <input className={s.field} value={name} onChange={(e) => setName(e.target.value)} placeholder="New playlist name" aria-label="Playlist name" />
        <button type="submit" className={`${s.chip} ${s.solid}`}><Plus size={12} /> Create</button>
      </form>
      {message && <p className={s.sub}>{message}</p>}
      {userPlaylists.length ? (
        <div className={s.grid}>
          {userPlaylists.map((p) => (
            <Card key={p.id} image={p.playlist_songs?.[0]?.thumbnail} title={p.name} subtitle={`${p.playlist_songs?.length || 0} songs`} onClick={() => setActiveId(p.id)} />
          ))}
        </div>
      ) : (
        <Note>No playlists yet.</Note>
      )}
    </>
  );
}

// ── Plans ───────────────────────────────────────────────────
const PLANS = [
  { id: 'free', name: 'Free', price: '0', period: 'forever', features: ['Unlimited streaming', 'Up to 3 playlists', '10 songs per playlist', 'Search and discover'] },
  { id: 'premium', name: 'Premium', price: '100', period: 'a month', features: ['Everything in Free', 'Unlimited playlists', 'High-fidelity audio (320kbps)', 'Offline downloads', 'Ad-free experience', 'Lyrics and visualizer'] },
];

function PlansView({ onSignIn }) {
  const { user, userPlan, upgradePlan, downgradePlan } = useAuthStore();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const choose = async (id) => {
    if (!user) return onSignIn();
    setBusy(true);
    try {
      await (id === 'premium' ? upgradePlan() : downgradePlan());
      setMessage(id === 'premium' ? 'You’re on Premium now.' : 'You’re on the Free plan now.');
    } catch {
      setMessage('Couldn’t change your plan. Try again.');
    }
    setBusy(false);
  };

  return (
    <>
      <Heading eyebrow="Choose your plan" title="Plans" />
      {message && <p className={s.sub}>{message}</p>}
      <div className={s.plans}>
        {PLANS.map((plan) => {
          const current = userPlan === plan.id;
          return (
            <div key={plan.id} className={s.plan}>
              <div className={s.eyebrow}>{plan.name}</div>
              <span className={s.price}>NPR {plan.price}</span> <span className={s.eyebrow}>{plan.period}</span>
              <ul>{plan.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <button type="button" className={`${s.chip} ${s.solid}`} disabled={current || busy} onClick={() => choose(plan.id)}>
                {current ? 'Current plan' : plan.id === 'premium' ? 'Upgrade' : 'Downgrade'}
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ── Settings ────────────────────────────────────────────────
function SettingsView() {
  const { user, logout, updateProfile, resetPassword } = useAuthStore();
  const [name, setName] = useState(user?.user_metadata?.display_name || '');
  const [message, setMessage] = useState('');

  const attempt = async (action, done) => {
    setMessage('Working…');
    try {
      await action();
      setMessage(done);
    } catch (err) {
      setMessage(err.message);
    }
  };

  if (!user) return <Heading eyebrow="Account" title="Signed out" />;

  return (
    <>
      <Heading eyebrow={user.email} title="Settings" />
      <form className={s.form} onSubmit={(e) => { e.preventDefault(); attempt(() => updateProfile(name), 'Name saved.'); }}>
        <input className={s.field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Profile name" />
        <button type="submit" className={`${s.chip} ${s.solid}`}>Save</button>
      </form>
      <div className={s.chips}>
        <button type="button" className={s.chip} onClick={() => attempt(() => resetPassword(user.email), 'Reset link sent to your email.')}>Reset password</button>
        <button type="button" className={s.chip} onClick={logout}>Sign out</button>
      </div>
      <p className={s.sub}>{message}</p>
    </>
  );
}

const VIEWS = {
  '/search': SearchView,
  '/new': NewView,
  '/radio': RadioView,
  '/artists': ArtistsView,
  '/playlists': PlaylistsView,
  '/plans': PlansView,
  '/settings': SettingsView,
};

export default function Views({ pathname, onSignIn, children }) {
  const View = VIEWS[pathname];
  if (!View) return <div className={s.inverted}>{children}</div>;
  return (
    <Suspense fallback={<Note>Loading…</Note>}>
      <View onSignIn={onSignIn} />
    </Suspense>
  );
}
