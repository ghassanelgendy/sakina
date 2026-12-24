/**
 * Lock screen and notification controls for Quran playback using the Media Session API.
 */

export type MediaAction = 'play' | 'pause' | 'next' | 'previous' | 'stop';

export interface NowPlaying {
  title: string;
  artist: string;
  playing: boolean;
}

const WEB_ACTIONS = {
  play: 'play',
  pause: 'pause',
  nexttrack: 'next',
  previoustrack: 'previous',
  stop: 'stop',
} as const;

const ignore = () => undefined;

export function showNowPlaying(info: NowPlaying): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (typeof MediaMetadata !== 'undefined') {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: info.title,
      artist: info.artist,
      album: 'القرآن الكريم',
    });
  }
  navigator.mediaSession.playbackState = info.playing ? 'playing' : 'paused';
}

export function clearNowPlaying(): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  navigator.mediaSession.playbackState = 'none';
}

export function onMediaAction(handler: (action: MediaAction) => void): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return ignore;
  const set = (name: string, callback: (() => void) | null) => {
    try {
      navigator.mediaSession.setActionHandler(name as MediaSessionAction, callback);
    } catch {
      // Browser doesn't support this action
    }
  };
  Object.entries(WEB_ACTIONS).forEach(([name, action]) => set(name, () => handler(action)));
  return () => Object.keys(WEB_ACTIONS).forEach((name) => set(name, null));
}
