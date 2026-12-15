// One <audio> element for the whole app, driven directly by the store.
//
// It deliberately lives outside React: store updates reach it synchronously, so
// play() runs inside the tap (or the `ended` event) that caused it. Mobile
// browsers require that, and it keeps track changes working with the screen off.
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';

const POSITION_KEY = 'sungeet-position';
const MAX_RETRIES = 2;

let audio = null;
let loadedId = null;
let pendingSeek = null;
let retries = 0;
let skippedAfterFailure = false;
let hasPlayed = false;
let lastSaved = 0;
let warmedId = null;
let otherTabs = null;

const setPlayback = (patch) => usePlayback.setState(patch);
const sourceFor = (song) => song.localUrl || `/api/stream-proxy?id=${encodeURIComponent(song.id)}`;

function readSavedPosition(id) {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY));
    return saved?.id === id ? saved.time : 0;
  } catch {
    return 0;
  }
}

function savePosition() {
  if (!loadedId || !audio) return;
  try {
    localStorage.setItem(POSITION_KEY, JSON.stringify({ id: loadedId, time: audio.currentTime }));
  } catch {}
}

// iOS Safari can report double the real length for YouTube's m4a files.
function realDuration() {
  const reported = audio.duration;
  if (!Number.isFinite(reported) || reported <= 0) return 0;
  const known = useStore.getState().currentSong?.durationSeconds;
  if (known && known !== 210 && Math.abs(reported / known - 2) < 0.05) return known;
  return reported;
}

function play() {
  audio.play().catch((err) => {
    if (err?.name === 'NotAllowedError') {
      setPlayback({ isLoading: false });
      useStore.getState().setIsPlaying(false);
    }
  });
}

function updatePositionState() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  const duration = realDuration();
  if (!duration) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime, duration),
    });
  } catch {}
}

function updateMetadata(song) {
  if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
  navigator.mediaSession.metadata = new window.MediaMetadata({
    title: song.title,
    artist: song.author || 'SunGeet',
    album: 'SunGeet',
    artwork: song.thumbnail
      ? [{ src: song.thumbnail, sizes: '512x512' }]
      : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
}

function load(song, autoplay, startAt = 0) {
  loadedId = song.id;
  retries = 0;
  pendingSeek = startAt > 0 ? startAt : null;
  setPlayback({
    currentTime: startAt,
    duration: song.durationSeconds || 0,
    buffered: 0,
    isLoading: autoplay,
    error: null,
  });
  audio.src = sourceFor(song);
  updateMetadata(song);
  if (autoplay) play();
}

function reload() {
  const song = useStore.getState().currentSong;
  if (!song) return;
  const resumeAt = pendingSeek ?? audio.currentTime;
  pendingSeek = resumeAt > 0 ? resumeAt : null;
  setPlayback({ isLoading: true, error: null });
  const src = sourceFor(song);
  audio.src = song.localUrl ? src : `${src}&r=${Date.now()}`;
  if (useStore.getState().isPlaying) play();
}

// ── Public controls ──────────────────────────────────────────
export function seek(time) {
  if (!audio || !Number.isFinite(time)) return;
  const duration = realDuration() || usePlayback.getState().duration;
  const target = Math.max(0, duration > 0 ? Math.min(time, duration - 0.25) : time);
  setPlayback({ currentTime: target });
  if (loadedId && audio.readyState >= 1) {
    audio.currentTime = target;
    pendingSeek = null;
  } else {
    pendingSeek = target;
  }
}

/** The audio clock itself, for things (lyrics) that must stay frame-accurate. */
export const audioTime = () => (audio ? audio.currentTime : 0);

export const seekBy = (delta) => seek(usePlayback.getState().currentTime + delta);

export function togglePlay() {
  const { isPlaying, setIsPlaying, currentSong } = useStore.getState();
  if (!currentSong) return;
  if (usePlayback.getState().error) {
    retries = 0;
    setIsPlaying(true);
    reload();
    return;
  }
  setIsPlaying(!isPlaying);
}

export const next = () => useStore.getState().playNext();

export function previous() {
  const { playlist, playPrev } = useStore.getState();
  // Like most players: restart the song first, go back on a second press.
  if (usePlayback.getState().currentTime > 3 || playlist.length === 0) seek(0);
  else playPrev();
}

function handleEnded() {
  const store = useStore.getState();
  if (store.repeat === 'one') {
    audio.currentTime = 0;
    play();
    return;
  }
  const finished = loadedId;
  store.playNext();
  // A one-song queue on repeat resolves to the same track: start it over.
  const after = useStore.getState();
  if (after.currentSong?.id === finished && after.repeat === 'all') {
    audio.currentTime = 0;
    play();
  }
}

// Line up the next track while this one plays, so nothing has to be fetched
// at the moment of transition (when a locked phone is least cooperative).
async function prepareNext() {
  const store = useStore.getState();
  if (!store.peekNext() && store.repeat !== 'one') await store.extendQueue();
  const upcoming = useStore.getState().peekNext();
  if (upcoming && !upcoming.localUrl && upcoming.id !== warmedId) {
    warmedId = upcoming.id;
    fetch(`/api/stream-proxy?id=${encodeURIComponent(upcoming.id)}&warm=1`).catch(() => {});
  }
}

// The <audio> element can't say why a request failed, so ask the server.
async function explainFailure(song) {
  if (!song || song.localUrl) return;
  try {
    const res = await fetch(`/api/stream?id=${encodeURIComponent(song.id)}`);
    const { error } = await res.json();
    if (error && loadedId === song.id) setPlayback({ error });
  } catch {}
}

function attachListeners() {
  const on = (event, handler) => audio.addEventListener(event, handler);

  on('timeupdate', () => {
    if (audio.seeking || pendingSeek !== null) return;
    const duration = realDuration();
    setPlayback({ currentTime: audio.currentTime });
    if (Date.now() - lastSaved > 5000) {
      lastSaved = Date.now();
      savePosition();
      updatePositionState();
    }
    // Doubled-duration files never fire `ended` at the real end.
    if (duration && duration < audio.duration - 5 && audio.currentTime >= duration - 0.3) handleEnded();
  });

  on('loadedmetadata', () => {
    if (pendingSeek !== null) {
      audio.currentTime = pendingSeek;
      pendingSeek = null;
    }
  });

  on('durationchange', () => {
    const duration = realDuration();
    if (duration) setPlayback({ duration });
    updatePositionState();
  });

  on('progress', () => {
    const { buffered, currentTime } = audio;
    for (let i = 0; i < buffered.length; i++) {
      if (buffered.start(i) <= currentTime + 0.5 && buffered.end(i) >= currentTime) {
        setPlayback({ buffered: buffered.end(i) });
        return;
      }
    }
  });

  on('seeked', updatePositionState);
  on('waiting', () => setPlayback({ isLoading: true }));
  on('canplay', () => setPlayback({ isLoading: false }));

  on('playing', () => {
    otherTabs?.postMessage('playing');
    retries = 0;
    hasPlayed = true;
    skippedAfterFailure = false;
    setPlayback({ isLoading: false, error: null });
    updatePositionState();
    prepareNext();
  });

  // Keep the UI honest when the OS pauses us (call, headphones unplugged, …).
  on('play', () => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
    if (!useStore.getState().isPlaying) useStore.getState().setIsPlaying(true);
  });
  on('pause', () => {
    if (!audio.paused || audio.ended || audio.error) return;
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    savePosition();
    if (useStore.getState().isPlaying) useStore.getState().setIsPlaying(false);
  });

  on('ended', () => {
    const duration = realDuration();
    // A dropped connection can look like the end of the song: resume instead.
    if (duration && audio.currentTime < duration - 3 && retries < MAX_RETRIES) {
      retries += 1;
      reload();
      return;
    }
    handleEnded();
  });

  on('error', () => {
    if (!loadedId) return;
    if (retries < MAX_RETRIES) {
      retries += 1;
      reload();
      return;
    }
    setPlayback({ isLoading: false, error: 'Couldn’t play this track' });
    const store = useStore.getState();
    // Skip past one bad track, but only if streaming has worked this session.
    // Otherwise the server is the problem and skipping just burns the queue.
    if (store.isPlaying && hasPlayed && !skippedAfterFailure && navigator.onLine && store.peekNext()) {
      skippedAfterFailure = true;
      store.playNext();
    } else {
      store.setIsPlaying(false);
      explainFailure(store.currentSong);
    }
  });
}

function attachMediaSession() {
  if (!('mediaSession' in navigator)) return;
  // No seekforward/seekbackward on purpose: iOS would show those on the lock
  // screen *instead of* the previous/next track buttons.
  const handlers = {
    play: () => useStore.getState().setIsPlaying(true),
    pause: () => useStore.getState().setIsPlaying(false),
    stop: () => useStore.getState().setIsPlaying(false),
    previoustrack: previous,
    nexttrack: next,
    seekto: ({ seekTime }) => seek(seekTime),
  };
  for (const [action, handler] of Object.entries(handlers)) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {}
  }
}

export function initAudioEngine() {
  if (audio || typeof window === 'undefined') return;

  // A hot reload in development re-runs this file: silence the previous player first.
  window.__sungeetDispose?.();
  audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('x-webkit-airplay', 'allow');

  attachListeners();
  attachMediaSession();

  // Starting a song here pauses any other open SunGeet tab, so two never overlap.
  if (window.BroadcastChannel) {
    otherTabs = new BroadcastChannel('sungeet-player');
    otherTabs.onmessage = () => useStore.getState().setIsPlaying(false);
  }

  const initial = useStore.getState();
  audio.volume = initial.volume;
  if (initial.currentSong) {
    // Restored from a previous visit: show it, but don't fetch until play.
    setPlayback({
      currentTime: readSavedPosition(initial.currentSong.id),
      duration: initial.currentSong.durationSeconds || 0,
    });
    updateMetadata(initial.currentSong);
  }

  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.volume !== prev.volume) audio.volume = state.volume;

    const song = state.currentSong;
    if (!song) {
      if (prev.currentSong) {
        loadedId = null;
        audio.removeAttribute('src');
        audio.load();
        setPlayback({ currentTime: 0, duration: 0, buffered: 0, isLoading: false, error: null });
      }
      return;
    }

    if (song.id !== prev.currentSong?.id) {
      load(song, state.isPlaying);
    } else if (state.isPlaying !== prev.isPlaying) {
      if (!state.isPlaying) {
        if (!audio.paused) audio.pause();
      } else if (loadedId !== song.id) {
        load(song, true, pendingSeek ?? readSavedPosition(song.id));
      } else if (audio.paused) {
        play();
      }
    }
  });

  const own = audio;
  window.__sungeetDispose = () => {
    unsubscribe();
    own.pause();
    own.removeAttribute('src');
    own.load();
    otherTabs?.close();
  };

  window.addEventListener('pagehide', savePosition);
  window.addEventListener('online', () => {
    if (usePlayback.getState().error || (audio.error && useStore.getState().isPlaying)) {
      retries = 0;
      reload();
    }
  });
}
