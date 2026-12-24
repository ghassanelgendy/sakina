import { useEffect } from 'react';
import { isNativeAndroid } from '../../lib/native';
import { startPodcastEngine } from '../../services/podcastEngine';
import { useAudioStore } from '../../stores/useAudioStore';

const ARTWORK = [
  { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
  { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
];

/** Starts the podcast player and, in browsers, fills the system media controls. */
export function GlobalAudioController() {
  const activeSource = useAudioStore((s) => s.activeSource);
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const quranState = useAudioStore((s) => s.quranState);
  const sleepTimerEndsAt = useAudioStore((s) => s.sleepTimerEndsAt);

  useEffect(startPodcastEngine, []);

  // The player stops itself; this only takes the finished timer off the screen.
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const timer = window.setTimeout(
      () => useAudioStore.getState().setSleepTimer(null),
      Math.max(0, sleepTimerEndsAt - Date.now()) + 500,
    );
    return () => window.clearTimeout(timer);
  }, [sleepTimerEndsAt]);

  useEffect(() => {
    // Android's playback service publishes its own media session.
    if (isNativeAndroid() || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const store = useAudioStore.getState();
    const handlers: Partial<Record<MediaSessionAction, () => void>> = {};

    if (activeSource === 'quran' && quranState) {
      session.metadata = new MediaMetadata({
        title: `سورة ${quranState.surahName || quranState.surahNumber}، آية ${quranState.currentAyahIndex}`,
        artist: quranState.reciter.name,
        album: 'القرآن الكريم',
        artwork: ARTWORK,
      });
      handlers.play = store.toggleQuranPlay;
      handlers.pause = store.toggleQuranPlay;
      handlers.previoustrack = store.prevQuranAyah;
      handlers.nexttrack = store.nextQuranAyah;
    } else if (activeSource === 'podcast' && currentTrack) {
      session.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.reciterOrSpeaker,
        album: currentTrack.categoryLabel,
        artwork: ARTWORK,
      });
      handlers.play = store.resume;
      handlers.pause = store.pause;
      handlers.seekbackward = () => store.skip(-15);
      handlers.seekforward = () => store.skip(15);
      handlers.previoustrack = store.prevTrack;
      handlers.nexttrack = store.nextTrack;
    }

    const actions = Object.entries(handlers) as [MediaSessionAction, () => void][];
    actions.forEach(([action, handler]) => session.setActionHandler(action, handler));
    return () => actions.forEach(([action]) => session.setActionHandler(action, null));
  }, [activeSource, currentTrack, quranState]);

  return null;
}
