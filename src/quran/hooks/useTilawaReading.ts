import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearTilawaCache,
  formatTilawaFailure,
  getOrCreateTilawaEngine,
  inspectTilawaCache,
  isWordBeforeOrEqual,
  loadTilawaWebModule,
  mergeCheckerEvent,
  prepareTilawaMicSync,
  type EngineEvent,
  type LoadProgress,
  type Microphone,
  type RecitationMistake,
  type TilawaCacheSummary,
  type TilawaModelInfo,
  type TilawaSession,
  type TilawaTierPreference,
  type TrackerState,
  type WordRef,
} from '../../lib/tilawaRecitation';

const TIER_STORAGE_KEY = 'sakina_tilawa_tier_v1';

export type RecitationScope = 'free' | 'memorization';
export type WordAppearanceStyle = 'qalam' | 'veil';

interface UseTilawaReadingOptions {
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  onWordDetected?: (word: WordRef) => void;
}

export function useTilawaReading({
  surahNumber,
  startAyah,
  endAyah,
  onWordDetected,
}: UseTilawaReadingOptions) {
  const [scope, setScope] = useState<RecitationScope>('free');
  const [wordStyle, setWordStyle] = useState<WordAppearanceStyle>('qalam');
  const [tier, setTierState] = useState<TilawaTierPreference>(() => {
    try {
      const saved = localStorage.getItem(TIER_STORAGE_KEY);
      if (saved === 'auto' || saved === 'full' || saved === 'lite') return saved;
    } catch {}
    return 'auto';
  });

  const [cacheInfo, setCacheInfo] = useState<TilawaCacheSummary | null>(null);
  const [modelInfo, setModelInfo] = useState<TilawaModelInfo | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'listening' | 'stopping'>('idle');
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [trackerState, setTrackerState] = useState<TrackerState | null>(null);
  const [currentWord, setCurrentWord] = useState<WordRef | null>(null);
  const [furthestWord, setFurthestWord] = useState<WordRef | null>(null);
  const [mistakes, setMistakes] = useState<RecitationMistake[]>([]);
  const [peekedWords, setPeekedWords] = useState<Set<string>>(() => new Set());
  const [micLevelDb, setMicLevelDb] = useState<number>(-60);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const webModRef = useRef<typeof import('@tilawa/core/web') | null>(null);
  const sessionRef = useRef<TilawaSession | null>(null);
  const micRef = useRef<Microphone | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onWordDetectedRef = useRef(onWordDetected);
  onWordDetectedRef.current = onWordDetected;

  // Preload lightweight JS wrapper so `prepareMicrophone()` can run synchronously on tap (iOS Safari).
  useEffect(() => {
    let mounted = true;
    void loadTilawaWebModule()
      .then((mod) => {
        if (mounted) webModRef.current = mod;
      })
      .catch(() => {});
    void inspectTilawaCache().then((summary) => {
      if (mounted) setCacheInfo(summary);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      const mic = micRef.current;
      const session = sessionRef.current;
      micRef.current = null;
      sessionRef.current = null;
      if (mic) void mic.stop().catch(() => {});
      if (session) session.dispose();
    };
  }, []);

  const handleEngineEvent = useCallback((ev: EngineEvent) => {
    if (ev.type === 'position') {
      setTrackerState(ev.state);
      const top = ev.observed[0]?.word ?? ev.expected ?? null;
      if (top) {
        setCurrentWord(top);
        setFurthestWord((prev) => {
          if (!prev) return top;
          if (prev.surah !== top.surah) return top;
          return isWordBeforeOrEqual(prev, top) ? top : prev;
        });
        onWordDetectedRef.current?.(top);
      }
    } else if (ev.type === 'checker') {
      setMistakes((prev) => mergeCheckerEvent(prev, ev));
    }
  }, []);

  const start = useCallback(async () => {
    if (status !== 'idle') return;
    setErrorMsg(null);
    setMistakes([]);
    setCurrentWord(null);
    setFurthestWord(null);
    setTrackerState(null);
    setPeekedWords(new Set());

    // Synchronous mic acquisition inside tap handler for iOS Safari
    const prepared = prepareTilawaMicSync(webModRef.current);

    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('loading');
    setProgress(null);

    try {
      const engine = await getOrCreateTilawaEngine({
        tier,
        signal: controller.signal,
        onProgress: (p) => setProgress(p),
      });
      setModelInfo(engine.model);
      void inspectTilawaCache().then(setCacheInfo);

      const session =
        scope === 'memorization'
          ? engine.startMemorization(
              { surah: surahNumber, fromAyah: startAyah, toAyah: endAyah },
              { confirm: { after: 'next-word' } },
            )
          : engine.startFreeRecitation({ confirm: { after: 'next-word' } });

      sessionRef.current = session;
      session.subscribe(handleEngineEvent);

      const mic = await engine.listen(session, {
        prepared,
        vad: false,
        onLevel: (db) => setMicLevelDb(db),
        onError: (err) => {
          setErrorMsg(formatTilawaFailure(err));
        },
      });
      micRef.current = mic;
      setStatus('listening');
      setProgress(null);
    } catch (err) {
      prepared?.release();
      if (sessionRef.current) {
        sessionRef.current.dispose();
        sessionRef.current = null;
      }
      setErrorMsg(formatTilawaFailure(err));
      setStatus('idle');
      setProgress(null);
    } finally {
      abortRef.current = null;
    }
  }, [status, tier, scope, surahNumber, startAyah, endAyah, handleEngineEvent]);

  const stop = useCallback(async () => {
    if (status === 'loading') {
      abortRef.current?.abort();
      setStatus('idle');
      setProgress(null);
      return;
    }
    if (status !== 'listening') return;
    setStatus('stopping');
    try {
      if (micRef.current) {
        const finalEvents = await micRef.current.stop();
        finalEvents.forEach(handleEngineEvent);
        micRef.current = null;
      } else if (sessionRef.current) {
        const finalEvents = await sessionRef.current.end();
        finalEvents.forEach(handleEngineEvent);
      }
    } catch (err) {
      setErrorMsg(formatTilawaFailure(err));
    } finally {
      sessionRef.current?.dispose();
      sessionRef.current = null;
      setMicLevelDb(-60);
      setStatus('idle');
    }
  }, [status, handleEngineEvent]);

  const reset = useCallback(() => {
    setMistakes([]);
    setCurrentWord(null);
    setFurthestWord(null);
    setTrackerState(null);
    setPeekedWords(new Set());
    setErrorMsg(null);
  }, []);

  const setTier = useCallback((nextTier: TilawaTierPreference) => {
    setTierState(nextTier);
    try {
      localStorage.setItem(TIER_STORAGE_KEY, nextTier);
    } catch {}
  }, []);

  const clearCache = useCallback(async () => {
    if (status !== 'idle') return;
    await clearTilawaCache();
    setModelInfo(null);
    setCacheInfo(await inspectTilawaCache());
  }, [status]);

  const peekWord = useCallback((key: string) => {
    setPeekedWords((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const mistakeByWordKey = useMemo(() => {
    const map = new Map<string, RecitationMistake>();
    for (const m of mistakes) {
      if (m.state === 'uncertain') continue;
      const key = `${m.location.surah}:${m.location.ayah}:${m.location.word}`;
      const existing = map.get(key);
      if (!existing || m.state === 'confirmed') {
        map.set(key, m);
      }
    }
    return map;
  }, [mistakes]);

  const confirmedMistakes = useMemo(
    () => mistakes.filter((m) => m.state === 'confirmed' || m.state === 'suspected'),
    [mistakes],
  );

  const meterPercent =
    status === 'listening' ? Math.max(6, Math.min(100, Math.round(((micLevelDb + 55) / 50) * 100))) : 0;

  return {
    scope,
    setScope,
    wordStyle,
    setWordStyle,
    tier,
    setTier,
    cacheInfo,
    modelInfo,
    status,
    progress,
    trackerState,
    currentWord,
    furthestWord,
    mistakes,
    mistakeByWordKey,
    confirmedMistakes,
    peekedWords,
    peekWord,
    micLevelDb,
    meterPercent,
    errorMsg,
    start,
    stop,
    reset,
    clearCache,
  };
}
