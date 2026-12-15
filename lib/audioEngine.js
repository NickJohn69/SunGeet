// One playback engine for the whole app, driven directly by the store.
//
// Two ways to play a track, chosen automatically:
//  • native  – an <audio> element fed by our stream server. Keeps playing with the
//              screen off and gives lock-screen controls. Needs a server YouTube
//              doesn't block.
//  • embed   – YouTube's official embedded player. Works anywhere, but phones pause
//              it when the screen locks.
//
// It deliberately lives outside React: store updates reach it synchronously, so
// play() runs inside the tap (or the `ended` event) that caused it. Mobile
// browsers require that, and it keeps track changes working with the screen off.
import useStore from '../store/useStore';
import usePlayback from '../store/usePlaybackStore';
import { YT_FALLBACK, streamInfoUrl, streamUrl } from './streamOrigin';
import { createYouTubePlayer } from './youtubeEmbed';

const POSITION_KEY = 'sungeet-position';
const MODE_KEY = 'sungeet-mode'; // 'embed' | 'native' forces a mode (handy for testing)
const VERDICT_KEY = 'sungeet-native'; // 'ok' | 'blocked': can our server reach YouTube?
const PROBE_ID = 'jNQXAC9IVRw';
const MAX_RETRIES = 2;
const MAX_EMBED_SKIPS = 3;

let audio = null;
let mode = 'native';
let loadedId = null;
let pendingSeek = null;
let retries = 0;
let skippedAfterFailure = false;
let hasPlayed = false;
let lastSaved = 0;
let warmedId = null;
let otherTabs = null;
let probeTimer = null;

const embed = {
  host: null,
  hostReady: null,
  resolveHost: null,
  player: null,
  creating: null,
  token: 0,
  poll: null,
  startWatch: null,
  pauseCheck: null,
  skips: 0,
};
embed.hostReady = new Promise((resolve) => {
  embed.resolveHost = resolve;
});

const setPlayback = (patch) => usePlayback.setState(patch);
const sourceFor = (song) => song.localUrl || streamUrl(song.id);
const store = () => useStore.getState();

// ── Mode selection ───────────────────────────────────────────
const read = (storage, key) => {
  try {
    return window[storage].getItem(key);
  } catch {
    return null;
  }
};

function chooseMode(song) {
  if (!YT_FALLBACK || song.localUrl) return 'native';
  const forced = read('localStorage', MODE_KEY);
  if (forced === 'embed' || forced === 'native') return forced;
  return read('sessionStorage', VERDICT_KEY) === 'blocked' ? 'embed' : 'native';
}

function setVerdict(value) {
  try {
    sessionStorage.setItem(VERDICT_KEY, value);
  } catch {}
}

/** Asks our stream server whether it can currently reach YouTube. */
async function probeStreamServer() {
  try {
    const res = await fetch(streamInfoUrl(PROBE_ID), { signal: AbortSignal.timeout(25000) });
    if (res.ok) return 'ok';
    const { code } = await res.json();
    return code === 'blocked' || code === 'extractor' ? 'blocked' : 'unknown';
  } catch {
    // Unreachable (e.g. the tunnel to a home server is down) is as good as blocked.
    return navigator.onLine ? 'blocked' : 'unknown';
  }
}

async function refreshVerdict() {
  if (!YT_FALLBACK) return;
  if (read('localStorage', MODE_KEY)) return;
  const verdict = await probeStreamServer();
  if (verdict === 'unknown') return;
  setVerdict(verdict);
  if (verdict === 'blocked') ensureEmbedPlayer().catch(() => {});
}

// ── Shared helpers ───────────────────────────────────────────
function readSavedPosition(id) {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY));
    return saved?.id === id ? saved.time : 0;
  } catch {
    return 0;
  }
}

function position() {
  if (mode === 'embed') return embed.player?.getCurrentTime?.() || 0;
  return audio ? audio.currentTime : 0;
}

function savePosition() {
  if (!loadedId) return;
  try {
    localStorage.setItem(POSITION_KEY, JSON.stringify({ id: loadedId, time: position() }));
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

function setSessionState(state) {
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = state;
}

function setMode(next) {
  mode = next;
  setPlayback({ mode: next });
}

// ── Native <audio> ───────────────────────────────────────────
// iOS Safari can report double the real length for YouTube's m4a files.
function realDuration() {
  const reported = audio.duration;
  if (!Number.isFinite(reported) || reported <= 0) return 0;
  const known = store().currentSong?.durationSeconds;
  if (known && known !== 210 && Math.abs(reported / known - 2) < 0.05) return known;
  return reported;
}

function playNative() {
  audio.play().catch((err) => {
    if (err?.name === 'NotAllowedError') {
      setPlayback({ isLoading: false });
      store().setIsPlaying(false);
    }
  });
}

function stopNative() {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

function updatePositionState() {
  if (mode !== 'native' || !('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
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

function loadNative(song, autoplay, startAt = 0) {
  stopEmbed();
  setMode('native');
  loadedId = song.id;
  retries = 0;
  pendingSeek = startAt > 0 ? startAt : null;
  setPlayback({ currentTime: startAt, duration: song.durationSeconds || 0, buffered: 0, isLoading: autoplay, error: null });
  audio.src = sourceFor(song);
  updateMetadata(song);
  if (autoplay) playNative();
}

function reloadNative() {
  const song = store().currentSong;
  if (!song) return;
  const resumeAt = pendingSeek ?? audio.currentTime;
  pendingSeek = resumeAt > 0 ? resumeAt : null;
  setPlayback({ isLoading: true, error: null });
  const src = sourceFor(song);
  audio.src = song.localUrl ? src : `${src}&r=${Date.now()}`;
  if (store().isPlaying) playNative();
}

// ── YouTube embedded player ──────────────────────────────────
/** Called by the visible player tile so the engine knows where to draw it. */
export function registerEmbedHost(element) {
  embed.host = element;
  if (element) embed.resolveHost(element);
}

function ensureEmbedPlayer() {
  if (embed.player) return Promise.resolve(embed.player);
  if (!embed.creating) {
    embed.creating = embed.hostReady
      .then((host) =>
        createYouTubePlayer(host, {
          onStateChange: onEmbedState,
          onError: onEmbedError,
          onAutoplayBlocked: onEmbedAutoplayBlocked,
        })
      )
      .then((player) => {
        embed.player = player;
        player.setVolume(Math.round(store().volume * 100));
        return player;
      })
      .catch((err) => {
        embed.creating = null;
        throw err;
      });
  }
  return embed.creating;
}

function startPolling() {
  if (embed.poll) return;
  embed.poll = setInterval(() => {
    const player = embed.player;
    if (mode !== 'embed' || !player?.getCurrentTime) return;
    const duration = player.getDuration?.() || 0;
    setPlayback({
      currentTime: player.getCurrentTime(),
      ...(duration > 0 && { duration }),
      buffered: (player.getVideoLoadedFraction?.() || 0) * duration,
    });
    if (Date.now() - lastSaved > 5000) {
      lastSaved = Date.now();
      savePosition();
    }
  }, 250);
}

function stopPolling() {
  clearInterval(embed.poll);
  embed.poll = null;
}

function stopEmbed() {
  embed.token += 1; // anything still loading is now out of date
  clearTimeout(embed.startWatch);
  clearTimeout(embed.pauseCheck);
  stopPolling();
  try {
    embed.player?.pauseVideo?.();
  } catch {}
}

function loadEmbed(song, autoplay, startAt = 0) {
  stopNative();
  setMode('embed');
  loadedId = song.id;
  const token = ++embed.token;
  clearTimeout(embed.startWatch);
  setPlayback({ currentTime: startAt, duration: song.durationSeconds || 0, buffered: 0, isLoading: autoplay, error: null });
  updateMetadata(song);

  ensureEmbedPlayer()
    .then((player) => {
      if (token !== embed.token) return;
      const video = { videoId: song.id, startSeconds: Math.floor(startAt) };
      if (autoplay) player.loadVideoById(video);
      else player.cueVideoById(video);
      player.setVolume(Math.round(store().volume * 100));
      // If the browser refused to autoplay, say so instead of spinning forever.
      embed.startWatch = setTimeout(() => {
        if (token !== embed.token || !store().isPlaying) return;
        const state = player.getPlayerState?.();
        if (state !== 1 && state !== 3) onEmbedAutoplayBlocked();
      }, 5000);
    })
    .catch(() => {
      if (token !== embed.token) return;
      setPlayback({ isLoading: false, error: 'The YouTube player couldn’t load' });
      store().setIsPlaying(false);
    });
}

function onEmbedAutoplayBlocked() {
  if (mode !== 'embed') return;
  setPlayback({ isLoading: false, error: 'Tap ▶ on the video to start' });
  store().setIsPlaying(false);
}

function onEmbedState({ data }) {
  if (mode !== 'embed') return;
  switch (data) {
    case 1: // playing
      embed.skips = 0;
      hasPlayed = true;
      clearTimeout(embed.startWatch);
      clearTimeout(embed.pauseCheck);
      setPlayback({ isLoading: false, error: null, duration: embed.player.getDuration?.() || usePlayback.getState().duration });
      if (!store().isPlaying) store().setIsPlaying(true);
      setSessionState('playing');
      otherTabs?.postMessage('playing');
      startPolling();
      prepareNext();
      break;
    case 2: {
      // Paused: by us, or by the phone (screen lock, call, …). YouTube also emits a
      // brief "paused" while switching tracks, so only believe it if it lasts.
      const token = embed.token;
      clearTimeout(embed.pauseCheck);
      embed.pauseCheck = setTimeout(() => {
        if (token !== embed.token || mode !== 'embed' || embed.player?.getPlayerState?.() !== 2) return;
        savePosition();
        setSessionState('paused');
        if (store().isPlaying) store().setIsPlaying(false);
      }, 700);
      break;
    }
    case 3: // buffering
      setPlayback({ isLoading: true });
      break;
    case 5: // cued
      setPlayback({ isLoading: false });
      break;
    case 0: // ended
      handleEnded();
      break;
    default:
      break;
  }
}

function onEmbedError({ data }) {
  if (mode !== 'embed') return;
  const message =
    data === 101 || data === 150
      ? 'The owner doesn’t allow this video to be played here'
      : data === 100
        ? 'This video is unavailable'
        : 'This video can’t be played';
  setPlayback({ isLoading: false, error: message });
  // Skip a bad track or two, but don't burn through the whole queue.
  if (store().isPlaying && embed.skips < MAX_EMBED_SKIPS && store().peekNext()) {
    embed.skips += 1;
    store().playNext();
  } else {
    store().setIsPlaying(false);
  }
}

// ── Mode-independent controls ────────────────────────────────
function load(song, autoplay, startAt = 0) {
  if (chooseMode(song) === 'embed') loadEmbed(song, autoplay, startAt);
  else loadNative(song, autoplay, startAt);
}

function pausePlayback() {
  if (mode === 'embed') embed.player?.pauseVideo?.();
  else if (!audio.paused) audio.pause();
}

function resumePlayback() {
  if (mode === 'embed') embed.player?.playVideo?.();
  else if (audio.paused) playNative();
}

function restartTrack() {
  if (mode === 'embed') {
    embed.player?.seekTo?.(0, true);
    embed.player?.playVideo?.();
  } else {
    audio.currentTime = 0;
    playNative();
  }
}

function applyVolume(volume) {
  if (audio) audio.volume = volume;
  embed.player?.setVolume?.(Math.round(volume * 100));
}

function reload() {
  const song = store().currentSong;
  if (!song) return;
  if (mode === 'embed') loadEmbed(song, true, position());
  else reloadNative();
}

export function seek(time) {
  if (!audio || !Number.isFinite(time)) return;
  const known = usePlayback.getState().duration;
  const duration = mode === 'native' ? realDuration() || known : known;
  const target = Math.max(0, duration > 0 ? Math.min(time, duration - 0.25) : time);
  setPlayback({ currentTime: target });

  if (mode === 'embed') {
    embed.player?.seekTo?.(target, true);
  } else if (loadedId && audio.readyState >= 1) {
    audio.currentTime = target;
    pendingSeek = null;
  } else {
    pendingSeek = target;
  }
}

/** The playback clock itself, for things (lyrics) that must stay frame-accurate. */
export const audioTime = () => position();

export const seekBy = (delta) => seek(usePlayback.getState().currentTime + delta);

export function togglePlay() {
  const { isPlaying, setIsPlaying, currentSong } = store();
  if (!currentSong) return;
  if (usePlayback.getState().error) {
    retries = 0;
    embed.skips = 0;
    setIsPlaying(true);
    reload();
    return;
  }
  setIsPlaying(!isPlaying);
}

export const next = () => store().playNext();

export function previous() {
  const { playlist, playPrev } = store();
  // Like most players: restart the song first, go back on a second press.
  if (usePlayback.getState().currentTime > 3 || playlist.length === 0) seek(0);
  else playPrev();
}

function handleEnded() {
  if (store().repeat === 'one') {
    restartTrack();
    return;
  }
  const finished = loadedId;
  store().playNext();
  // A one-song queue on repeat resolves to the same track: start it over.
  const after = store();
  if (after.currentSong?.id === finished && after.repeat === 'all') restartTrack();
}

// Line up the next track while this one plays, so nothing has to be fetched
// at the moment of transition (when a locked phone is least cooperative).
async function prepareNext() {
  const current = store();
  if (!current.peekNext() && current.repeat !== 'one') await current.extendQueue();
  const upcoming = store().peekNext();
  if (mode === 'native' && upcoming && !upcoming.localUrl && upcoming.id !== warmedId) {
    warmedId = upcoming.id;
    fetch(streamUrl(upcoming.id, '&warm=1'), { mode: 'no-cors' }).catch(() => {});
  }
}

/** The <audio> element can't say why a request failed, so ask the server. */
async function diagnose(song) {
  try {
    const res = await fetch(streamInfoUrl(song.id));
    if (res.ok) return { code: 'ok' };
    return await res.json();
  } catch {
    return { code: navigator.onLine ? 'unreachable' : 'offline' };
  }
}

async function handleNativeError() {
  const song = store().currentSong;
  if (!song || loadedId !== song.id || mode !== 'native') return;

  if (retries < MAX_RETRIES) {
    // Only worth retrying if the server itself is fine.
    const { code } = await diagnose(song);
    if (loadedId !== song.id || mode !== 'native') return;
    if (code === 'ok') {
      retries += 1;
      reloadNative();
      return;
    }
    if (code === 'offline') {
      setPlayback({ isLoading: false, error: 'You’re offline' });
      store().setIsPlaying(false);
      return;
    }
    if (code === 'blocked' || code === 'extractor' || code === 'unreachable') setVerdict('blocked');
  }

  // Streaming isn't working for this track: let YouTube's own player take over,
  // but only if that has been switched on.
  if (YT_FALLBACK && !song.localUrl) {
    loadEmbed(song, store().isPlaying, pendingSeek ?? audio.currentTime ?? 0);
    return;
  }

  setPlayback({ isLoading: false, error: song.localUrl ? 'Couldn’t play this file' : 'Streaming is unavailable right now. Try again soon.' });
  store().setIsPlaying(false);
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
    if (duration && mode === 'native') setPlayback({ duration });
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
  on('waiting', () => mode === 'native' && setPlayback({ isLoading: true }));
  on('canplay', () => mode === 'native' && setPlayback({ isLoading: false }));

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
    if (mode !== 'native') return;
    setSessionState('playing');
    if (!store().isPlaying) store().setIsPlaying(true);
  });
  on('pause', () => {
    if (mode !== 'native' || !audio.paused || audio.ended || audio.error) return;
    setSessionState('paused');
    savePosition();
    if (store().isPlaying) store().setIsPlaying(false);
  });

  on('ended', () => {
    if (mode !== 'native') return;
    const duration = realDuration();
    // A dropped connection can look like the end of the song: resume instead.
    if (duration && audio.currentTime < duration - 3 && retries < MAX_RETRIES) {
      retries += 1;
      reloadNative();
      return;
    }
    handleEnded();
  });

  on('error', () => {
    if (loadedId && mode === 'native' && audio.getAttribute('src')) handleNativeError();
  });
}

function attachMediaSession() {
  if (!('mediaSession' in navigator)) return;
  // No seekforward/seekbackward on purpose: iOS would show those on the lock
  // screen *instead of* the previous/next track buttons.
  const handlers = {
    play: () => store().setIsPlaying(true),
    pause: () => store().setIsPlaying(false),
    stop: () => store().setIsPlaying(false),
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
    otherTabs.onmessage = () => store().setIsPlaying(false);
  }

  const initial = store();
  audio.volume = initial.volume;
  if (initial.currentSong) {
    // Restored from a previous visit: show it, but don't fetch until play.
    setPlayback({
      currentTime: readSavedPosition(initial.currentSong.id),
      duration: initial.currentSong.durationSeconds || 0,
    });
    updateMetadata(initial.currentSong);
  }

  // Find out now, not on the first tap, which way to play: starting the embed
  // inside the tap is what lets phones allow autoplay.
  if (YT_FALLBACK && (read('sessionStorage', VERDICT_KEY) === 'blocked' || read('localStorage', MODE_KEY) === 'embed')) {
    ensureEmbedPlayer().catch(() => {});
  }
  if (YT_FALLBACK) {
    refreshVerdict();
    probeTimer = setInterval(refreshVerdict, 5 * 60 * 1000);
  }

  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.volume !== prev.volume) applyVolume(state.volume);

    const song = state.currentSong;
    if (!song) {
      if (prev.currentSong) {
        loadedId = null;
        stopEmbed();
        stopNative();
        setPlayback({ currentTime: 0, duration: 0, buffered: 0, isLoading: false, error: null });
      }
      return;
    }

    if (song.id !== prev.currentSong?.id) {
      load(song, state.isPlaying);
    } else if (state.isPlaying !== prev.isPlaying) {
      if (!state.isPlaying) pausePlayback();
      else if (loadedId !== song.id) load(song, true, pendingSeek ?? readSavedPosition(song.id));
      else resumePlayback();
    }
  });

  const own = audio;
  window.__sungeetDispose = () => {
    unsubscribe();
    clearInterval(probeTimer);
    stopPolling();
    own.pause();
    own.removeAttribute('src');
    own.load();
    try {
      embed.player?.destroy?.();
    } catch {}
    otherTabs?.close();
  };

  window.addEventListener('pagehide', savePosition);
  window.addEventListener('online', () => {
    refreshVerdict();
    if (mode === 'native' && (usePlayback.getState().error || (audio.error && store().isPlaying))) {
      retries = 0;
      reloadNative();
    }
  });
}
