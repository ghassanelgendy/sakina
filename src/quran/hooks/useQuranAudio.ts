import { useState, useEffect, useRef, useCallback } from 'react';
import type { Reciter, RepeatSettings } from '../types/quran';
import { getAyahAudioUrl } from '../services/quranApi';
import { QURAN_AUDIO_CACHE, cachedBlob } from '../../lib/mediaCache';

/** Saved ayahs kept ready to play without waiting. */
const READY_LIMIT = 8;

interface UseQuranAudioProps {
  reciter: Reciter;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  initialAyahIndex?: number;
  repeatSettings: RepeatSettings;
  onAyahChange?: (ayahNumber: number) => void;
  /** Called when the range is finished. Return true after moving to a new surah to keep playing. */
  onRangeEnd?: () => boolean;
}

export function useQuranAudio({
  reciter,
  surahNumber,
  startAyah,
  endAyah,
  initialAyahIndex,
  repeatSettings,
  onAyahChange,
  onRangeEnd,
}: UseQuranAudioProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentAyahIndex, setCurrentAyahIndex] = useState(initialAyahIndex ?? startAyah);
  const [currentVerseRepeat, setCurrentVerseRepeat] = useState(1);
  const [currentRangeLoop, setCurrentRangeLoop] = useState(1);
  const [isDelaying, setIsDelaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [sessionActive, setSessionActive] = useState(false);
  /** Minutes chosen for the sleep timer; 0 = off. */
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sleepAtRef = useRef(0);
  const readyRef = useRef(new Map<string, string>());
  const attemptRef = useRef(0);

  const verseRepeatRef = useRef(1);
  const rangeLoopRef = useRef(1);
  const currentAyahRef = useRef(initialAyahIndex ?? startAyah);
  const repeatSettingsRef = useRef(repeatSettings);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cumulativePhaseRef = useRef<'verse_repeat' | 'recite_pause' | 'review_chain'>('verse_repeat');
  const targetChainVerseRef = useRef<number>(initialAyahIndex ?? startAyah);

  const isPlayingRef = useRef(false);
  const latestRef = useRef({ reciter, surahNumber, startAyah, endAyah, playbackRate, onAyahChange, onRangeEnd });
  latestRef.current = { reciter, surahNumber, startAyah, endAyah, playbackRate, onAyahChange, onRangeEnd };
  const playAyahTrackRef = useRef<(ayahNum: number) => void>(() => {});
  const rangeRef = useRef({ surahNumber, startAyah, endAyah });

  const setPlaying = useCallback((playing: boolean) => {
    isPlayingRef.current = playing;
    setIsPlaying(playing);
    if (playing) setSessionActive(true);
  }, []);

  const clearDelay = () => {
    if (delayTimerRef.current) clearTimeout(delayTimerRef.current);
    delayTimerRef.current = null;
    setIsDelaying(false);
  };

  const finish = useCallback(() => {
    setPlaying(false);
    setSessionActive(false);
  }, [setPlaying]);

  /** Reads a downloaded ayah into memory so it starts instantly & offline. */
  const prepare = useCallback(async (url: string) => {
    const ready = readyRef.current;
    const existing = ready.get(url);
    if (existing) return existing;
    const blob = await cachedBlob(QURAN_AUDIO_CACHE, url);
    if (!blob) return undefined;
    const local = ready.get(url) ?? URL.createObjectURL(blob);
    ready.set(url, local);
    for (const [key, value] of ready) {
      if (ready.size <= READY_LIMIT) break;
      if (value === audioRef.current?.src) continue;
      URL.revokeObjectURL(value);
      ready.delete(key);
    }
    return local;
  }, []);

  useEffect(() => {
    void prepare(getAyahAudioUrl(reciter.subfolder, surahNumber, currentAyahIndex));
  }, [reciter.subfolder, surahNumber, currentAyahIndex, prepare]);

  useEffect(() => {
    repeatSettingsRef.current = repeatSettings;
  }, [repeatSettings]);

  // A new surah, or a range that no longer contains the current ayah, restarts at the range start.
  useEffect(() => {
    const previous = rangeRef.current;
    rangeRef.current = { surahNumber, startAyah, endAyah };
    const surahChanged = previous.surahNumber !== surahNumber;
    const rangeChanged = previous.startAyah !== startAyah || previous.endAyah !== endAyah;
    if (!surahChanged && !rangeChanged) return;
    const current = currentAyahRef.current;
    if (!surahChanged && current >= startAyah && current <= endAyah) return;
    currentAyahRef.current = startAyah;
    verseRepeatRef.current = 1;
    rangeLoopRef.current = 1;
    cumulativePhaseRef.current = 'verse_repeat';
    setCurrentAyahIndex(startAyah);
    setCurrentVerseRepeat(1);
    setCurrentRangeLoop(1);
    if (isPlayingRef.current) {
      clearDelay();
      playAyahTrackRef.current(startAyah);
    }
  }, [surahNumber, startAyah, endAyah]);

  // Clean up audio on unmount
  useEffect(() => {
    const ready = readyRef.current;
    return () => {
      if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
      for (const local of ready.values()) URL.revokeObjectURL(local);
      ready.clear();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
      }
    };
  }, []);

  const sleepNowRef = useRef<() => void>(() => {});

  const playAyahTrack = useCallback(
    (ayahNum: number) => {
      const { reciter, surahNumber, playbackRate, onAyahChange } = latestRef.current;
      const audio = audioRef.current ?? new Audio();
      audio.pause();
      const url = getAyahAudioUrl(reciter.subfolder, surahNumber, ayahNum);
      const local = readyRef.current.get(url);
      audio.src = local ?? url;
      const attempt = ++attemptRef.current;
      audio.playbackRate = playbackRate;
      audioRef.current = audio;
      currentAyahRef.current = ayahNum;

      if (onAyahChange) {
        onAyahChange(ayahNum);
      }

      audio.play().catch((err) => {
        if (err?.name === 'AbortError') return;
        const giveUp = () => {
          console.warn('Playback error or interrupted:', err);
          setPlaying(false);
        };
        if (local) return giveUp();
        void prepare(url).then((saved) => {
          if (attempt !== attemptRef.current || !isPlayingRef.current) return;
          if (!saved) return giveUp();
          audio.src = saved;
          audio.playbackRate = latestRef.current.playbackRate;
          audio.play().catch(giveUp);
        });
      });

      for (const next of [ayahNum + 1, latestRef.current.startAyah]) {
        if (next <= latestRef.current.endAyah) {
          void prepare(getAyahAudioUrl(reciter.subfolder, surahNumber, next));
        }
      }

      audio.onended = () => {
        const settings = repeatSettingsRef.current;
        const { startAyah, endAyah } = latestRef.current;
        const playAyahTrack = playAyahTrackRef.current;

        if (sleepAtRef.current && Date.now() >= sleepAtRef.current) {
          sleepNowRef.current();
          return;
        }

        // --- CUMULATIVE MEMORIZATION METHOD ---
        if (settings.cumulativeMemorizationMode) {
          if (cumulativePhaseRef.current === 'verse_repeat') {
            const targetRepeats = settings.verseRepeats > 1 ? settings.verseRepeats : 3;
            if (verseRepeatRef.current < targetRepeats) {
              verseRepeatRef.current += 1;
              setCurrentVerseRepeat(verseRepeatRef.current);
              playAyahTrack(ayahNum);
              return;
            } else {
              verseRepeatRef.current = 1;
              setCurrentVerseRepeat(1);
              cumulativePhaseRef.current = 'recite_pause';

              setIsDelaying(true);
              const pauseSec = Math.max(3, settings.delaySeconds || 4);
              delayTimerRef.current = setTimeout(() => {
                setIsDelaying(false);
                if (ayahNum > startAyah) {
                  cumulativePhaseRef.current = 'review_chain';
                  targetChainVerseRef.current = ayahNum;
                  currentAyahRef.current = startAyah;
                  setCurrentAyahIndex(startAyah);
                  playAyahTrack(startAyah);
                } else {
                  cumulativePhaseRef.current = 'verse_repeat';
                  if (ayahNum < endAyah) {
                    const next = ayahNum + 1;
                    currentAyahRef.current = next;
                    setCurrentAyahIndex(next);
                    playAyahTrack(next);
                  } else {
                    finish();
                  }
                }
              }, pauseSec * 1000);
              return;
            }
          } else if (cumulativePhaseRef.current === 'review_chain') {
            if (ayahNum < targetChainVerseRef.current) {
              const nextInChain = ayahNum + 1;
              currentAyahRef.current = nextInChain;
              setCurrentAyahIndex(nextInChain);
              playAyahTrack(nextInChain);
              return;
            } else {
              const target = targetChainVerseRef.current;
              cumulativePhaseRef.current = 'verse_repeat';
              if (target < endAyah) {
                const nextFreshAyah = target + 1;
                targetChainVerseRef.current = nextFreshAyah;
                currentAyahRef.current = nextFreshAyah;
                setCurrentAyahIndex(nextFreshAyah);
                playAyahTrack(nextFreshAyah);
                return;
              } else {
                finish();
                return;
              }
            }
          }
        }

        // --- STANDARD REPEAT MODE ---
        if (verseRepeatRef.current < settings.verseRepeats) {
          verseRepeatRef.current += 1;
          setCurrentVerseRepeat(verseRepeatRef.current);

          if (settings.delaySeconds > 0) {
            setIsDelaying(true);
            delayTimerRef.current = setTimeout(() => {
              setIsDelaying(false);
              playAyahTrack(ayahNum);
            }, settings.delaySeconds * 1000);
          } else {
            playAyahTrack(ayahNum);
          }
        } else {
          verseRepeatRef.current = 1;
          setCurrentVerseRepeat(1);

          if (ayahNum < endAyah) {
            const nextAyah = ayahNum + 1;
            currentAyahRef.current = nextAyah;
            setCurrentAyahIndex(nextAyah);

            if (settings.delaySeconds > 0) {
              setIsDelaying(true);
              delayTimerRef.current = setTimeout(() => {
                setIsDelaying(false);
                playAyahTrack(nextAyah);
              }, settings.delaySeconds * 1000);
            } else {
              playAyahTrack(nextAyah);
            }
          } else {
            if (rangeLoopRef.current < settings.rangeRepeats) {
              rangeLoopRef.current += 1;
              setCurrentRangeLoop(rangeLoopRef.current);

              const firstAyah = startAyah;
              currentAyahRef.current = firstAyah;
              setCurrentAyahIndex(firstAyah);

              if (settings.delaySeconds > 0) {
                setIsDelaying(true);
                delayTimerRef.current = setTimeout(() => {
                  setIsDelaying(false);
                  playAyahTrack(firstAyah);
                }, settings.delaySeconds * 1000);
              } else {
                playAyahTrack(firstAyah);
              }
            } else {
              if (!latestRef.current.onRangeEnd?.()) finish();
              verseRepeatRef.current = 1;
              rangeLoopRef.current = 1;
              setCurrentVerseRepeat(1);
              setCurrentRangeLoop(1);
            }
          }
        }
      };
    },
    [finish, setPlaying, prepare],
  );
  playAyahTrackRef.current = playAyahTrack;

  const play = useCallback(() => {
    if (isPlayingRef.current) return;
    setPlaying(true);
    playAyahTrack(currentAyahRef.current);
  }, [playAyahTrack, setPlaying]);

  const pause = useCallback(() => {
    attemptRef.current += 1;
    audioRef.current?.pause();
    clearDelay();
    setPlaying(false);
  }, [setPlaying]);

  const setSleepTimer = useCallback((minutes: number) => {
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    sleepTimerRef.current = null;
    sleepAtRef.current = minutes ? Date.now() + minutes * 60_000 : 0;
    setSleepMinutes(minutes);
    if (minutes) sleepTimerRef.current = setTimeout(() => sleepNowRef.current(), minutes * 60_000);
  }, []);

  sleepNowRef.current = () => {
    pause();
    setSleepTimer(0);
  };

  const togglePlayPause = useCallback(() => (isPlayingRef.current ? pause() : play()), [pause, play]);

  const stop = useCallback(() => {
    pause();
    setSleepTimer(0);
    if (audioRef.current) audioRef.current.currentTime = 0;
    setSessionActive(false);
    verseRepeatRef.current = 1;
    rangeLoopRef.current = 1;
    cumulativePhaseRef.current = 'verse_repeat';
    currentAyahRef.current = latestRef.current.startAyah;
    setCurrentAyahIndex(latestRef.current.startAyah);
    setCurrentVerseRepeat(1);
    setCurrentRangeLoop(1);
  }, [pause, setSleepTimer]);

  const selectAyah = useCallback(
    (ayahNum: number) => {
      verseRepeatRef.current = 1;
      cumulativePhaseRef.current = 'verse_repeat';
      currentAyahRef.current = ayahNum;
      setCurrentAyahIndex(ayahNum);
      setCurrentVerseRepeat(1);
      if (isPlayingRef.current) {
        clearDelay();
        playAyahTrack(ayahNum);
      }
    },
    [playAyahTrack],
  );

  const nextAyah = useCallback(() => {
    if (currentAyahRef.current < latestRef.current.endAyah) selectAyah(currentAyahRef.current + 1);
  }, [selectAyah]);

  const prevAyah = useCallback(() => {
    if (currentAyahRef.current > latestRef.current.startAyah) selectAyah(currentAyahRef.current - 1);
  }, [selectAyah]);

  const changePlaybackRate = useCallback((rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  }, []);

  return {
    isPlaying,
    isDelaying,
    sessionActive,
    currentAyahIndex,
    setCurrentAyahIndex: selectAyah,
    selectAyah,
    currentVerseRepeat,
    currentRangeLoop,
    playbackRate,
    sleepMinutes,
    setSleepTimer,
    play,
    pause,
    togglePlayPause,
    stop,
    nextAyah,
    prevAyah,
    changePlaybackRate,
  };
}
