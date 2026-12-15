// Fallback player: YouTube's own IFrame player, used when our server can't fetch
// a track's audio (YouTube often blocks data-centre addresses). The browser then
// talks to YouTube directly. It stays visible, as YouTube's player terms require.
let apiPromise = null;
let player = null;
let ready = false;
let box = null;
let wanted = null; // { videoId, start, autoplay, volume } – the latest request wins
let events = {};
let ticker = null;

function loadApi() {
  apiPromise ||= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve();
    window.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      apiPromise = null;
      script.remove();
      reject(new Error('Could not load the YouTube player'));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

function apply() {
  const { videoId, start, autoplay, volume } = wanted;
  player.setVolume(Math.round(volume * 100));
  const request = { videoId, startSeconds: start };
  if (autoplay) player.loadVideoById(request);
  else player.cueVideoById(request);
}

function onStateChange({ data }) {
  clearInterval(ticker);
  const State = window.YT.PlayerState;
  if (data === State.PLAYING) {
    events.playing?.();
    ticker = setInterval(() => events.time?.(), 250);
  } else if (data === State.PAUSED) events.paused?.();
  else if (data === State.BUFFERING) events.waiting?.();
  else if (data === State.ENDED) events.ended?.();
}

export async function embedLoad(request, handlers) {
  wanted = request;
  events = handlers;
  if (!box) {
    box = document.createElement('div');
    box.className = 'yt-fallback';
    box.appendChild(document.createElement('div'));
    document.body.appendChild(box);
  }
  box.hidden = false;
  await loadApi();
  if (ready) return apply();
  if (player) return; // still starting; onReady applies the latest request

  player = new window.YT.Player(box.firstChild, {
    width: '100%',
    height: '100%',
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: () => {
        ready = true;
        if (!box.hidden) apply();
      },
      onStateChange,
      onError: () => events.error?.(),
    },
  });
}

export function embedStop() {
  clearInterval(ticker);
  events = {};
  if (box) box.hidden = true;
  if (ready) player.stopVideo();
}

export const embedPlay = () => {
  if (wanted) wanted.autoplay = true;
  if (ready) player.playVideo();
};
export const embedPause = () => {
  if (wanted) wanted.autoplay = false;
  if (ready) player.pauseVideo();
};
export const embedSeek = (time) => {
  if (wanted) wanted.start = time;
  if (ready) player.seekTo(time, true);
};
export const embedVolume = (volume) => {
  if (wanted) wanted.volume = volume;
  if (ready) player.setVolume(Math.round(volume * 100));
};
export const embedTime = () => (ready ? player.getCurrentTime() || 0 : wanted?.start || 0);
export const embedDuration = () => (ready ? player.getDuration() || 0 : 0);
export const embedBuffered = () => (ready ? player.getVideoLoadedFraction() * embedDuration() : 0);
export const embedIsStarting = () => {
  if (!ready) return true;
  return player.getPlayerState() === window.YT.PlayerState.BUFFERING;
};
