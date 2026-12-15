import { create } from 'zustand';

// Fast-changing playback values live apart from the main store so that only the
// timeline and lyrics re-render several times a second.
const usePlaybackStore = create(() => ({
  currentTime: 0,
  duration: 0,
  buffered: 0,
  isLoading: false,
  error: null,
  mode: 'native', // 'native' <audio> or YouTube's 'embed' player
}));

export default usePlaybackStore;
