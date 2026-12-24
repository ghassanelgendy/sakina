import { AUDIO_CATALOG, loadFullAudioCatalog } from '../data/audioCatalog';
import { isNativeAndroid } from '../lib/native';
import { Player, savedTrackBlob, type PlayerState } from '../lib/nativePlayer';
import { useAudioStore, type AudioState } from '../stores/useAudioStore';
import type { AudioTrack } from '../types/audio';

const OFFLINE_MESSAGE = 'تعذّر تشغيل التسجيل. تحقق من الإنترنت ثم أعد المحاولة.';
const SAVE_EVERY_SECONDS = 5;

interface Backend {
  load(state: AudioState): void;
  resume(): void;
  pause(): void;
  seek(time: number): void;
  setRate(rate: number): void;
  sleep(seconds: number): void;
}

/** True while the player is reporting to the store, so its own news is not sent back to it. */
let reporting = false;
let lastSaved = 0;

function report(update: Partial<AudioState>) {
  reporting = true;
  try {
    useAudioStore.setState(update);
  } finally {
    reporting = false;
  }
}

function fail() {
  report({ isPlaying: false, isBuffering: false, playbackError: OFFLINE_MESSAGE });
}

function saveProgress(force = false) {
  const { currentTrack, currentTime, duration, saveTrackProgress } = useAudioStore.getState();
  if (!currentTrack || duration <= 0) return;
  if (!force && Math.abs(currentTime - lastSaved) < SAVE_EVERY_SECONDS) return;
  lastSaved = currentTime;
  saveTrackProgress(currentTrack.id, currentTime, duration);
}

// ---------- Android ----------

function nativeBackend(): Backend {
  /** The track we just asked for. News about the previous one still in flight is dropped. */
  let expectedId: string | null = null;
  const run = (work: Promise<unknown>) => void work.catch(fail);

  const onState = async ({ id, playing, buffering, position = 0, duration = 0 }: PlayerState) => {
    if (!id || (expectedId && id !== expectedId)) return;
    expectedId = null;
    const store = useAudioStore.getState();
    const update: Partial<AudioState> = { isPlaying: Boolean(playing), isBuffering: Boolean(buffering), currentTime: position };
    if (duration > 0) update.duration = duration;
    if (playing) Object.assign(update, { playbackError: null, activeSource: 'podcast' });
    if (store.currentTrack?.id !== id) {
      const track = store.playlist.find((t) => t.id === id) ?? (await findTrack(id));
      if (!track) return;
      // Reopened while audio was playing: rebuild the queue so next and previous work.
      if (store.playlist.length === 0) update.playlist = [track];
      update.currentTrack = track;
      lastSaved = 0;
    }
    const stopped = store.isPlaying && !playing;
    report(update);
    saveProgress(stopped);
  };

  void Player.addListener('state', (state) => void onState(state));
  void Player.addListener('error', fail);
  void Player.addListener('download', ({ id, percent }) => {
    const { downloads, setDownloadPercent } = useAudioStore.getState();
    if (id in downloads) setDownloadPercent(id, percent);
  });
  void Player.getState().then(onState).catch(() => {});
  // The files on disk are the truth; earlier versions marked failed downloads as saved.
  void Player.listDownloads()
    .then(({ ids }) => useAudioStore.getState().setOfflineTrackIds(ids))
    .catch(() => {});

  const load: Backend['load'] = ({ currentTrack, playlist, currentTime, playbackRate }) => {
    if (!currentTrack) return;
    expectedId = currentTrack.id;
    run(
      Player.play({
        items: playlist.map((t) => ({ id: t.id, url: t.audioUrl, title: t.title, artist: t.reciterOrSpeaker })),
        index: Math.max(0, playlist.findIndex((t) => t.id === currentTrack.id)),
        position: currentTime,
        rate: playbackRate,
      }),
    );
  };

  return {
    load,
    resume: () => void Player.resume().catch(() => load(useAudioStore.getState())),
    pause: () => run(Player.pause()),
    seek: (position) => run(Player.seek({ position })),
    setRate: (rate) => run(Player.setRate({ rate })),
    sleep: (seconds) => run(Player.sleepAfter({ seconds })),
  };
}

async function findTrack(id: string): Promise<AudioTrack | undefined> {
  return AUDIO_CATALOG.find((t) => t.id === id) ?? (await loadFullAudioCatalog()).find((t) => t.id === id);
}

// ---------- Browser ----------

function webBackend(): Backend {
  const audio = new Audio();
  audio.preload = 'metadata';
  let objectUrl: string | null = null;
  let sleepTimer = 0;
  let loadId = 0;

  const play = () =>
    void audio.play().catch((error: Error) => {
      // Loading another track interrupts the previous play(); that is not a failure.
      if (error.name !== 'AbortError') fail();
    });

  audio.addEventListener('timeupdate', () => {
    if (audio.paused) return;
    report({ currentTime: audio.currentTime });
    saveProgress();
  });
  audio.addEventListener('durationchange', () => {
    if (Number.isFinite(audio.duration)) report({ duration: audio.duration });
  });
  audio.addEventListener('waiting', () => report({ isBuffering: true }));
  audio.addEventListener('playing', () => report({ isPlaying: true, isBuffering: false, playbackError: null }));
  audio.addEventListener('pause', () => {
    if (audio.ended) return;
    report({ isPlaying: false, isBuffering: false });
    saveProgress(true);
  });
  audio.addEventListener('ended', () => {
    const { currentTrack, playlist, nextTrack, clearTrackProgress } = useAudioStore.getState();
    if (currentTrack) clearTrackProgress(currentTrack.id);
    if (playlist.length > 1 && playlist.at(-1)?.id !== currentTrack?.id) nextTrack();
    else report({ isPlaying: false, currentTime: 0 });
  });

  return {
    async load({ currentTrack, currentTime, playbackRate }) {
      if (!currentTrack) return;
      const id = ++loadId;
      const saved = useAudioStore.getState().offlineTrackIds.includes(currentTrack.id)
        ? await savedTrackBlob(currentTrack)
        : null;
      if (id !== loadId) return;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = saved ? URL.createObjectURL(saved) : null;
      audio.src = objectUrl ?? currentTrack.audioUrl;
      audio.currentTime = currentTime;
      audio.defaultPlaybackRate = playbackRate;
      audio.playbackRate = playbackRate;
      if (useAudioStore.getState().isPlaying) play();
    },
    resume: play,
    pause: () => audio.pause(),
    seek: (time) => {
      audio.currentTime = time;
    },
    setRate: (rate) => {
      audio.playbackRate = rate;
    },
    sleep: (seconds) => {
      window.clearTimeout(sleepTimer);
      if (seconds > 0) sleepTimer = window.setTimeout(() => audio.pause(), seconds * 1000);
    },
  };
}

// ---------- Store → player ----------

let started = false;

/** Connects the audio store to the player. Runs once for the life of the page. */
export function startPodcastEngine(): void {
  if (started) return;
  started = true;
  const backend = isNativeAndroid() ? nativeBackend() : webBackend();
  useAudioStore.subscribe((state, previous) => {
    if (reporting) return;
    if (state.loadRequest !== previous.loadRequest) {
      lastSaved = 0;
      backend.load(state);
    } else {
      if (state.isPlaying !== previous.isPlaying && state.currentTrack) {
        // Retrying after an error loads the track again from where it stopped.
        if (!state.isPlaying) backend.pause();
        else if (state.playbackError) {
          report({ playbackError: null, isBuffering: true });
          backend.load(useAudioStore.getState());
        } else backend.resume();
      }
      if (state.seekRequest && state.seekRequest !== previous.seekRequest) backend.seek(state.seekRequest.time);
    }
    if (state.playbackRate !== previous.playbackRate) backend.setRate(state.playbackRate);
    if (state.sleepTimerEndsAt !== previous.sleepTimerEndsAt) {
      backend.sleep(state.sleepTimerEndsAt ? (state.sleepTimerEndsAt - Date.now()) / 1000 : 0);
    }
  });
}
