// Thin wrapper around YouTube's official IFrame Player API.
let apiPromise = null;

export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve(window.YT);
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        apiPromise = null;
        reject(new Error('The YouTube player could not be loaded'));
      };
      document.head.appendChild(tag);
    });
  }
  return apiPromise;
}

/** Create a player inside `host`. Resolves once it is ready to take commands. */
export async function createYouTubePlayer(host, events) {
  const YT = await loadYouTubeApi();
  const mount = document.createElement('div');
  host.replaceChildren(mount);

  return new Promise((resolve) => {
    const player = new YT.Player(mount, {
      width: '100%',
      height: '100%',
      playerVars: {
        playsinline: 1, // stay inline on iPhone instead of jumping to full screen
        rel: 0,
        modestbranding: 1,
        iv_load_policy: 3,
        origin: window.location.origin,
      },
      events: { ...events, onReady: () => resolve(player) },
    });
  });
}
