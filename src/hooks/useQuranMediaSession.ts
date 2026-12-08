import { useEffect, useRef } from 'react';
import { clearNowPlaying, onMediaAction, showNowPlaying, type MediaAction } from '../lib/quranMediaSession';

interface QuranMediaSessionArgs {
  active: boolean;
  isPlaying: boolean;
  title: string;
  artist: string;
  onAction: (action: MediaAction) => void;
}

/** Keeps the browser/lock-screen media notification synced with Quran audio playback. */
export function useQuranMediaSession({
  active,
  isPlaying,
  title,
  artist,
  onAction,
}: QuranMediaSessionArgs) {
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    if (!active) {
      clearNowPlaying();
      return;
    }
    showNowPlaying({ title, artist, playing: isPlaying });
  }, [active, isPlaying, title, artist]);

  useEffect(() => {
    if (!active) return;
    return onMediaAction((action) => onActionRef.current(action));
  }, [active]);

  useEffect(() => () => clearNowPlaying(), []);
}
