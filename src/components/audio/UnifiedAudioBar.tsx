import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Download,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Save,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useBackHandler } from '../../lib/native';
import type { AudioTrack } from '../../types/audio';
import { Sheet } from '../Sheet';
import { useAudioStore } from '../../stores/useAudioStore';
import { RECITERS, SURAHS } from '../../quran/services/quranData';
import type { Reciter } from '../../quran/types/quran';
import { ReciterDownloads } from '../../quran/components/ReciterDownloads';
import { formatTilawaErrorClass, formatTrackerState } from '../../lib/tilawaRecitation';

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '00:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const pMins = mins.toString().padStart(2, '0');
  const pSecs = secs.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pMins}:${pSecs}`;
  }
  return `${pMins}:${pSecs}`;
}

function getSheikhLastName(reciter: Reciter): string {
  const map: Record<string, string> = {
    husary: 'الحصري',
    alafasy: 'العفاسي',
    minshawi: 'المنشاوي',
    minshawi_mujawwad: 'المنشاوي',
    abdulbasit: 'عبد الباسط',
    shatri: 'الشاطري',
    ghamadi: 'الغامدي',
    sudais: 'السديس',
    shuraym: 'الشريم',
    muaiqly: 'المعيقلي',
    dussary: 'الدوسري',
    qatami: 'القطامي',
    ajamy: 'العجمي',
    hudhaify: 'الحذيفي',
    rifai: 'الرفاعي',
    ayyoub: 'أيوب',
    jibreel: 'جبريل',
    basfar: 'بصفر',
    budair: 'البدير',
    juhany: 'الجهني',
    ali_jaber: 'علي جابر',
    fares: 'فارس عباد',
    tablawi: 'الطبلاوي',
    husary_muallim: 'الحصري',
    husary_mujawwad: 'الحصري',
    abdulbasit_mujawwad: 'عبد الباسط',
    alafasy_64: 'العفاسي',
    husary_64: 'الحصري',
    abdulbasit_64: 'عبد الباسط',
  };
  if (map[reciter.id]) return map[reciter.id];
  return reciter.name.split(' ').pop() || reciter.name;
}

function OptionChips({
  label,
  valueLabel,
  options,
  value,
  format,
  onChange,
}: {
  label: string;
  valueLabel?: string;
  options: number[];
  value: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-muted-foreground">{label}</span>
        {valueLabel && <span className="font-semibold text-primary tabular-nums">{valueLabel}</span>}
      </div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {options.map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={value === opt}
            onClick={() => onChange(opt)}
            className={cn(
              'min-h-10 min-w-11 flex-1 shrink-0 rounded-xl px-2.5 text-xs font-bold tabular-nums transition-colors cursor-pointer',
              value === opt
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-foreground hover:bg-muted',
            )}
          >
            {format(opt)}
          </button>
        ))}
      </div>
    </div>
  );
}

const PLAYBACK_RATES = [1, 1.25, 1.5, 2];
const SLEEP_MINUTES = [0, 15, 30, 60];

function MiniProgress() {
  const percent = useAudioStore((s) => (s.duration > 0 ? Math.round((s.currentTime / s.duration) * 500) / 5 : 0));
  return (
    <div className="absolute inset-x-0 top-0 h-0.5 bg-secondary">
      <div className="h-full origin-right bg-primary" style={{ transform: `scaleX(${percent / 100})` }} />
    </div>
  );
}

function SeekBar() {
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const seek = useAudioStore((s) => s.seek);
  // While dragging, the thumb follows the finger; the player jumps once, on release.
  const [dragging, setDragging] = useState<number | null>(null);
  const shown = dragging ?? currentTime;
  const release = () => {
    if (dragging !== null) seek(dragging);
    setDragging(null);
  };
  return (
    <div>
      <input
        type="range"
        min={0}
        max={Math.max(1, Math.floor(duration))}
        value={Math.floor(shown)}
        onChange={(e) => setDragging(Number(e.target.value))}
        onPointerUp={release}
        onTouchEnd={release}
        onKeyUp={release}
        aria-label="موضع التشغيل"
        aria-valuetext={formatTime(shown)}
        className="h-11 w-full accent-primary cursor-pointer"
      />
      <div className="flex justify-between text-sm tabular-nums text-muted-foreground">
        <span>{formatTime(shown)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
}

function PodcastPlayer({ track, onClose }: { track: AudioTrack; onClose: () => void }) {
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const isBuffering = useAudioStore((s) => s.isBuffering);
  const error = useAudioStore((s) => s.playbackError);
  const playbackRate = useAudioStore((s) => s.playbackRate);
  const sleepMinutes = useAudioStore((s) => s.sleepTimerMinutes);
  const isSaved = useAudioStore((s) => s.offlineTrackIds.includes(track.id));
  const percent = useAudioStore((s) => s.downloads[track.id]);
  const { togglePlay, skip, nextTrack, prevTrack, setPlaybackRate, setSleepTimer, downloadTrack, removeDownload } =
    useAudioStore.getState();
  const [downloadFailed, setDownloadFailed] = useState(false);
  const round = 'flex size-12 items-center justify-center rounded-full cursor-pointer';

  const toggleSaved = () => {
    setDownloadFailed(false);
    (isSaved ? removeDownload(track) : downloadTrack(track)).catch(() => setDownloadFailed(true));
  };

  return (
    <Sheet title={track.categoryLabel} onClose={onClose}>
      <h3 className="font-arabic-title text-xl font-bold leading-8">{track.title}</h3>
      <p className="mt-1 text-base text-muted-foreground">{track.reciterOrSpeaker}</p>
      {error && (
        <p role="alert" className="mt-3 text-sm leading-7 text-destructive">
          {error}
        </p>
      )}

      <div className="mt-4">
        <SeekBar />
      </div>

      <div className="mt-3 flex items-center justify-between">
        <button type="button" onClick={prevTrack} aria-label="السابق" className={round}>
          <SkipForward size={22} />
        </button>
        <button type="button" onClick={() => skip(-15)} aria-label="رجوع 15 ثانية" className={round}>
          <RotateCcw size={22} />
        </button>
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
          className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground cursor-pointer"
        >
          {isPlaying && isBuffering ? (
            <Loader2 size={26} className="animate-spin" />
          ) : isPlaying ? (
            <Pause size={26} className="fill-current" />
          ) : (
            <Play size={26} className="fill-current" />
          )}
        </button>
        <button type="button" onClick={() => skip(15)} aria-label="تقديم 15 ثانية" className={round}>
          <RotateCw size={22} />
        </button>
        <button type="button" onClick={nextTrack} aria-label="التالي" className={round}>
          <SkipBack size={22} />
        </button>
      </div>

      <div className="mt-6 space-y-5">
        <OptionChips label="السرعة" options={PLAYBACK_RATES} value={playbackRate} format={(v) => `${v}×`} onChange={setPlaybackRate} />
        <OptionChips
          label="إيقاف تلقائي بعد"
          options={SLEEP_MINUTES}
          value={sleepMinutes ?? 0}
          format={(v) => (v === 0 ? 'بدون' : `${v} د`)}
          onChange={(v) => setSleepTimer(v || null)}
        />
        <button
          type="button"
          onClick={toggleSaved}
          disabled={percent !== undefined}
          className="min-h-12 w-full rounded-full bg-secondary text-sm font-bold cursor-pointer"
        >
          {percent !== undefined ? `جارٍ التنزيل ${percent}%` : isSaved ? 'حذف التنزيل' : 'تنزيل للاستماع دون إنترنت'}
        </button>
        {downloadFailed && <p role="alert" className="text-sm text-destructive">تعذّر التنزيل. تحقق من الإنترنت ثم أعد المحاولة.</p>}
      </div>
    </Sheet>
  );
}

export function UnifiedAudioBar() {
  const activeSource = useAudioStore((s) => s.activeSource);
  const currentTab = useAudioStore((s) => s.currentTab);
  const forcedMode = useAudioStore((s) => s.forcedMode);
  const setForcedMode = useAudioStore((s) => s.setForcedMode);

  // Podcast State & Actions
  const currentTrack = useAudioStore((s) => s.currentTrack);
  const isPodcastPlaying = useAudioStore((s) => s.isPlaying);
  const isBuffering = useAudioStore((s) => s.isBuffering);
  const playbackError = useAudioStore((s) => s.playbackError);
  const isExpanded = useAudioStore((s) => s.isExpanded);

  const togglePodcastPlay = useAudioStore((s) => s.togglePlay);
  const skipPodcast = useAudioStore((s) => s.skip);
  const setIsExpanded = useAudioStore((s) => s.setIsExpanded);

  // Quran Audio & Voice Reading State
  const quranState = useAudioStore((s) => s.quranState);
  const quranVoiceState = useAudioStore((s) => s.quranVoiceState);
  const toggleQuranPlay = useAudioStore((s) => s.toggleQuranPlay);
  const nextQuranAyah = useAudioStore((s) => s.nextQuranAyah);
  const prevQuranAyah = useAudioStore((s) => s.prevQuranAyah);

  // Animated mount/unmount state + pull-down-to-close gesture for the enhanced Quran options card
  const [sheetMounted, setSheetMounted] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const sheetBodyRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const dragFromBodyRef = useRef<boolean>(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openOptionsSheet = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    setSheetDragY(0);
    setIsDraggingSheet(false);
    setSheetMounted(true);
    setSheetOpen(true);
  };

  const closeOptionsSheet = () => {
    setIsDraggingSheet(false);
    setSheetDragY(0);
    setSheetOpen(false);
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setSheetMounted(false);
    }, 200);
  };

  const handleSheetTouchStart = (e: React.TouchEvent, fromBody: boolean) => {
    if (e.touches.length !== 1) return;
    if (fromBody && sheetBodyRef.current && sheetBodyRef.current.scrollTop > 2) {
      touchStartYRef.current = null;
      return;
    }
    dragFromBodyRef.current = fromBody;
    touchStartYRef.current = e.touches[0].clientY;
    touchStartTimeRef.current = Date.now();
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY <= 0) {
      if (isDraggingSheet) setSheetDragY(0);
      return;
    }
    if (dragFromBodyRef.current && sheetBodyRef.current && sheetBodyRef.current.scrollTop > 2) {
      touchStartYRef.current = null;
      setIsDraggingSheet(false);
      setSheetDragY(0);
      return;
    }
    setIsDraggingSheet(true);
    setSheetDragY(deltaY);
  };

  const handleSheetTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const elapsed = Date.now() - touchStartTimeRef.current;
    const shouldClose = sheetDragY > 85 || (sheetDragY > 40 && elapsed < 220);
    touchStartYRef.current = null;
    if (shouldClose) {
      closeOptionsSheet();
    } else {
      setIsDraggingSheet(false);
      setSheetDragY(0);
    }
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeOptionsSheet();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetOpen]);

  useBackHandler(sheetOpen, closeOptionsSheet);

  // Determine Effective Display Mode
  let displayMode: 'quran' | 'podcast' | 'hidden' = 'hidden';

  if (forcedMode) {
    displayMode = forcedMode;
  } else if (currentTab === 'quran') {
    if (isPodcastPlaying && activeSource === 'podcast') {
      displayMode = 'podcast';
    } else if (quranState) {
      displayMode = 'quran';
    }
  } else if (currentTab === 'audio') {
    if (quranState?.isPlaying && activeSource === 'quran') {
      displayMode = 'quran';
    } else if (currentTrack) {
      displayMode = 'podcast';
    }
  } else if (currentTab === 'azkar') {
    if (quranState?.isPlaying) {
      displayMode = 'quran';
    } else if (isPodcastPlaying && currentTrack) {
      displayMode = 'podcast';
    } else {
      displayMode = 'hidden';
    }
  }

  // Screens that fill the height (azkar) leave this much room
  const barRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const height = displayMode === 'hidden' ? 0 : (barRef.current?.offsetHeight ?? 0);
    document.documentElement.style.setProperty('--audio-bar', `${height}px`);
  }, [displayMode]);

  if (displayMode === 'hidden') return null;

  const isReadingMode = Boolean(quranVoiceState && quranVoiceState.mode === 'reading');

  // Voice Reading derived labels
  const voiceProgressPercent = quranVoiceState?.progress
    ? Math.min(100, Math.round(quranVoiceState.progress.fraction * 100))
    : 0;
  const voiceProgressLabel =
    quranVoiceState?.progress?.stage === 'model'
      ? 'تنزيل نموذج التلاوة'
      : quranVoiceState?.progress?.stage === 'reference'
        ? 'تنزيل فهرس القرآن'
        : quranVoiceState?.progress?.stage === 'warmup'
          ? 'تجهيز المحرك'
          : 'جاري التهيئة…';
  const detectedSurahName = quranVoiceState?.currentWord
    ? SURAHS.find((s) => s.id === quranVoiceState.currentWord!.surah)?.name ??
      `سورة ${quranVoiceState.currentWord.surah}`
    : null;
  const confirmedMistakes =
    quranVoiceState?.mistakes.filter((m) => m.state === 'confirmed' || m.state === 'suspected') ?? [];

  const versesCount =
    quranState?.versesCount ??
    (quranState ? SURAHS.find((s) => s.id === quranState.surahNumber)?.versesCount ?? 7 : 7);
  const ayahsList = Array.from({ length: versesCount }, (_, i) => i + 1);
  const cumulative = Boolean(quranState?.repeatSettings.cumulativeMemorizationMode);

  return (
    <>
      {/* =========================================================================
          THE UNIFIED DOCKED BOTTOM CONTROLLER BAR
         ========================================================================= */}
      <div
        className={cn(
          'fixed inset-x-0 z-40 mx-auto transition-[transform,opacity] duration-300',
          'bottom-[calc(73px+env(safe-area-inset-bottom,0px))] md:bottom-4 md:max-w-xl',
          isExpanded ? 'translate-y-28 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100',
        )}
        dir="rtl"
      >
        <div
          ref={barRef}
          className="relative overflow-hidden border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] md:rounded-2xl md:border"
        >
          {/* Top hairline: Podcast progress OR Reading acoustic breath-line / model download */}
          {displayMode === 'podcast' && <MiniProgress />}

          {displayMode === 'quran' && isReadingMode && quranVoiceState?.status === 'loading' && (
            <div className="absolute top-0 right-0 left-0 h-0.5 bg-secondary">
              <div
                className="h-full bg-primary transition-[width] duration-200"
                style={{ width: `${Math.max(4, voiceProgressPercent)}%` }}
              />
            </div>
          )}

          {displayMode === 'quran' && isReadingMode && quranVoiceState?.status === 'listening' && (
            <div className="absolute top-0 right-0 left-0 h-0.5 bg-secondary flex justify-center">
              <div
                className="h-full bg-primary transition-[width] duration-75"
                style={{ width: `${quranVoiceState.meterPercent}%` }}
              />
            </div>
          )}

          <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-2 px-3">
            {/* -----------------------------------------------------------------
                MODE 1: QURAN CONTROLLER (READING OR LISTENING)
               ----------------------------------------------------------------- */}
            {displayMode === 'quran' && quranState && (
              <>
                {/* Compact 2-Mode Switcher directly on the bottom bar */}
                {quranVoiceState && (
                  <div role="tablist" aria-label="وضع المصحف" className="flex h-full shrink-0">
                    {([
                      { id: 'reading' as const, label: 'قراءة' },
                      { id: 'listening' as const, label: 'استماع' },
                    ]).map(({ id, label }) => {
                      const active = quranVoiceState.mode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => quranVoiceState.onModeChange(id)}
                          className={cn(
                            'h-full border-b-2 px-2.5 text-sm font-bold cursor-pointer',
                            active ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground',
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {isReadingMode && quranVoiceState ? (
                  /* --- READING MODE BAR --- */
                  <>
                    <button
                      type="button"
                      onClick={openOptionsSheet}
                      className="min-w-0 flex-1 text-right px-1 cursor-pointer"
                      title="إعدادات القراءة والتتبع الصوتي"
                    >
                      {quranVoiceState.status === 'loading' ? (
                        <div className="text-xs font-bold text-foreground truncate tabular-nums">
                          {voiceProgressLabel} · {voiceProgressPercent}%
                        </div>
                      ) : quranVoiceState.status === 'listening' ? (
                        <>
                          <div className="text-xs font-bold text-primary truncate">
                            {quranVoiceState.trackerState
                              ? formatTrackerState(quranVoiceState.trackerState)
                              : formatTrackerState('acquiring')}
                          </div>
                          {detectedSurahName && quranVoiceState.currentWord && (
                            <div className="text-[11px] text-muted-foreground truncate tabular-nums">
                              سورة {detectedSurahName} · آية {quranVoiceState.currentWord.ayah}
                            </div>
                          )}
                        </>
                      ) : quranVoiceState.errorMsg ? (
                        <div className="text-xs font-semibold text-destructive truncate">
                          {quranVoiceState.errorMsg}
                        </div>
                      ) : (
                        <>
                          <div className="text-xs font-bold text-foreground truncate">
                            {quranVoiceState.scope === 'free' ? 'تلاوة حرة' : 'تسميع المقطع'}
                          </div>
                          <div className="text-[11px] text-muted-foreground truncate">
                            {confirmedMistakes.length > 0
                              ? `${confirmedMistakes.length} ملاحظة في التلاوة`
                              : 'اقرأ ويتابعك المصحف'}
                          </div>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {quranVoiceState.status === 'idle' ? (
                        <button
                          type="button"
                          onClick={quranVoiceState.onStartVoice}
                          aria-label="بدء التلاوة المباشرة"
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-95 active:scale-95 transition-[transform,opacity] cursor-pointer"
                        >
                          <Mic size={15} />
                          <span className="hidden xs:inline sm:inline">ابدأ</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={quranVoiceState.onStopVoice}
                          disabled={quranVoiceState.status === 'stopping'}
                          aria-label={quranVoiceState.status === 'loading' ? 'إلغاء التنزيل' : 'إيقاف التلاوة'}
                          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold active:scale-95 transition-[transform,opacity] cursor-pointer disabled:opacity-60"
                        >
                          {quranVoiceState.status === 'loading' || quranVoiceState.status === 'stopping' ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <MicOff size={15} />
                          )}
                          <span className="hidden xs:inline sm:inline">
                            {quranVoiceState.status === 'loading' ? 'إلغاء' : 'إيقاف'}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={openOptionsSheet}
                        aria-label="إعدادات القراءة"
                        title="إعدادات القراءة"
                        className="relative flex size-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] cursor-pointer"
                      >
                        <SlidersHorizontal size={15} />
                        {confirmedMistakes.length > 0 && (
                          <span className="absolute -top-1 -left-1 size-4 rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground flex items-center justify-center tabular-nums">
                            {confirmedMistakes.length}
                          </span>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  /* --- LISTENING MODE BAR --- */
                  <>
                    <button
                      type="button"
                      onClick={openOptionsSheet}
                      className="min-w-0 flex-1 text-right px-1 cursor-pointer"
                      title="تغيير القارئ وإعدادات الاستماع"
                    >
                      <div className="text-xs font-bold text-foreground truncate flex items-center gap-1.5">
                        <span className="truncate">
                          {quranState.surahName ? `سورة ${quranState.surahName}` : 'المصحف'}
                        </span>
                        <span className="text-primary text-[11px] tabular-nums shrink-0">
                          آية {quranState.currentAyahIndex}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {getSheikhLastName(quranState.reciter)}
                        {quranState.repeatSettings.verseRepeats > 1 &&
                          ` · تكرار ${quranState.currentVerseRepeat}/${quranState.repeatSettings.verseRepeats}`}
                        {quranState.sleepMinutes ? ` · مؤقت ${quranState.sleepMinutes} د` : ''}
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={prevQuranAyah}
                        aria-label="الآية السابقة"
                        className="flex size-8 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-[transform,colors] cursor-pointer"
                        title="الآية السابقة"
                      >
                        <SkipForward size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={toggleQuranPlay}
                        aria-label={quranState.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                        className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground hover:opacity-95 active:scale-95 transition-[transform,opacity] cursor-pointer"
                      >
                        {quranState.isPlaying ? (
                          <Pause size={16} />
                        ) : (
                          <Play size={16} className="translate-x-[-1px]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={nextQuranAyah}
                        aria-label="الآية التالية"
                        className="flex size-8 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-[transform,colors] cursor-pointer"
                        title="الآية التالية"
                      >
                        <SkipBack size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={openOptionsSheet}
                        aria-label="إعدادات الاستماع والتحميل"
                        className="flex size-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] cursor-pointer"
                        title="إعدادات الاستماع والتحميل"
                      >
                        <SlidersHorizontal size={15} />
                      </button>

                      {currentTrack && (
                        <button
                          type="button"
                          onClick={() => setForcedMode('podcast')}
                          className="px-2 py-1 rounded-lg bg-secondary text-[10px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          title="التبديل إلى مشغل البودكاست"
                        >
                          البودكاست
                        </button>
                      )}
                    </div>
                  </>
                )}
              </>
            )}

            {/* -----------------------------------------------------------------
                MODE 2: PODCAST & HISTORIC RECITER CONTROLS
               ----------------------------------------------------------------- */}
            {displayMode === 'podcast' && currentTrack && (
              <>
                <button
                  type="button"
                  onClick={() => setIsExpanded(true)}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-bold text-foreground truncate">
                      {currentTrack.title}
                    </div>
                    <div className={cn('truncate text-xs', playbackError ? 'text-destructive' : 'text-muted-foreground')}>
                      {playbackError ? 'تعذّر التشغيل' : currentTrack.reciterOrSpeaker}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => skipPodcast(-15)}
                    aria-label="تأخير 15 ثانية"
                    className="flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-colors cursor-pointer"
                    title="تأخير 15 ثانية"
                  >
                    <RotateCcw size={15} />
                  </button>

                  <button
                    type="button"
                    onClick={togglePodcastPlay}
                    aria-label={isPodcastPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                    className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground active:scale-95 transition-transform cursor-pointer"
                  >
                    {isPodcastPlaying && isBuffering ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : isPodcastPlaying ? (
                      <Pause size={18} className="fill-current" />
                    ) : (
                      <Play size={18} className="fill-current" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => skipPodcast(15)}
                    aria-label="تقديم 15 ثانية"
                    className="flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-colors cursor-pointer"
                    title="تقديم 15 ثانية"
                  >
                    <RotateCw size={15} />
                  </button>

                  {quranState && currentTab === 'quran' && (
                    <button
                      type="button"
                      onClick={() => setForcedMode('quran')}
                      className="px-2 py-1 rounded-lg bg-secondary text-[10px] font-bold text-muted-foreground hover:text-foreground transition-colors cursor-pointer ml-1"
                      title="التبديل إلى تلاوة المصحف"
                    >
                      المصحف
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {isExpanded && currentTrack && <PodcastPlayer track={currentTrack} onClose={() => setIsExpanded(false)} />}

      {/* =========================================================================
          ENHANCED QURAN OPTIONS CARD (CONTEXT-AWARE: READING OR LISTENING)
         ========================================================================= */}
      {sheetMounted && quranState && (
        <div
          className={cn(
            'fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4',
            sheetOpen ? 'sheet-backdrop-open' : 'sheet-backdrop-closed pointer-events-none',
          )}
          onClick={closeOptionsSheet}
          dir="rtl"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isReadingMode ? 'إعدادات القراءة والتتبع الصوتي' : 'إعدادات الاستماع والتكرار'}
            onClick={(e) => e.stopPropagation()}
            style={
              isDraggingSheet || sheetDragY > 0
                ? {
                    transform: `translate3d(0, ${sheetDragY}px, 0)`,
                    transition: isDraggingSheet ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }
                : undefined
            }
            className={cn(
              'flex w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-popover border border-border text-right text-popover-foreground max-h-[88dvh] overflow-hidden font-arabic-title',
              !isDraggingSheet && sheetDragY === 0 && (sheetOpen ? 'sheet-card-open' : 'sheet-card-closed'),
            )}
          >
            {/* Card Header — pull down anywhere here on mobile to dismiss */}
            <div
              onTouchStart={(e) => handleSheetTouchStart(e, false)}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
              className="shrink-0 px-5 pt-3.5 pb-3.5 border-b border-border space-y-3 touch-none"
            >
              <div className="mx-auto h-1.5 w-11 rounded-full bg-muted-foreground/30 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-foreground truncate">
                    {isReadingMode ? 'إعدادات القراءة المباشرة' : 'إعدادات الاستماع والتكرار'}
                  </h3>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">
                    {isReadingMode
                      ? 'تتبع صوتي محلي كلمةً بكلمة على جهازك'
                      : `سورة ${quranState.surahName ?? ''} · آية ${quranState.currentAyahIndex}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeOptionsSheet}
                  aria-label="إغلاق"
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>

            {/* Card Body — Strictly Reading Settings OR Listening Settings */}
            <div
              ref={sheetBodyRef}
              onTouchStart={(e) => handleSheetTouchStart(e, true)}
              onTouchMove={handleSheetTouchMove}
              onTouchEnd={handleSheetTouchEnd}
              className="overflow-y-auto px-5 py-4 space-y-5 sheet-stagger"
            >
              {isReadingMode && quranVoiceState ? (
                /* ================= READING SETTINGS ONLY ================= */
                <>
                  {/* Scope: Free Recitation vs Memorization Passage */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-muted-foreground">نطاق القراءة</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={quranVoiceState.status !== 'idle'}
                        onClick={() => quranVoiceState.onScopeChange('free')}
                        className={cn(
                          'rounded-xl p-3 text-right transition-colors cursor-pointer disabled:opacity-50',
                          quranVoiceState.scope === 'free'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="block text-xs font-bold">تلاوة حرة</span>
                        <span className="block text-[11px] opacity-80 mt-0.5">
                          اقرأ من أي سورة ويتابعك المصحف
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={quranVoiceState.status !== 'idle'}
                        onClick={() => quranVoiceState.onScopeChange('memorization')}
                        className={cn(
                          'rounded-xl p-3 text-right transition-colors cursor-pointer disabled:opacity-50',
                          quranVoiceState.scope === 'memorization'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="block text-xs font-bold">تسميع المقطع</span>
                        <span className="block text-[11px] opacity-80 mt-0.5">
                          مراجعة الآيات {quranState.startAyah} – {quranState.endAyah}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Word Appearance Style */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-muted-foreground">ظهور الكلمات أثناء التلاوة</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => quranVoiceState.onWordStyleChange('qalam')}
                        className={cn(
                          'rounded-xl p-3 text-right transition-colors cursor-pointer',
                          quranVoiceState.wordStyle === 'qalam'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="block text-xs font-bold">خط القلم</span>
                        <span className="block text-[11px] opacity-80 mt-0.5">
                          مصحف مفتوح مع خط يلاحق الكلمة
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => quranVoiceState.onWordStyleChange('veil')}
                        className={cn(
                          'rounded-xl p-3 text-right transition-colors cursor-pointer',
                          quranVoiceState.wordStyle === 'veil'
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="block text-xs font-bold">كشف بالتلاوة</span>
                        <span className="block text-[11px] opacity-80 mt-0.5">
                          تظهر كل كلمة بحبرها عند نطقها
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Offline Model Tier & Cache */}
                  <div className="space-y-2.5 rounded-2xl bg-secondary/70 p-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-foreground font-semibold min-w-0">
                        {quranVoiceState.cacheInfo?.hasModel ? (
                          <Check className="size-4 text-primary shrink-0" />
                        ) : (
                          <Download className="size-4 text-muted-foreground shrink-0" />
                        )}
                        <span className="truncate">
                          {quranVoiceState.cacheInfo?.hasModel
                            ? `محفوظ دون إنترنت (${Math.round(quranVoiceState.cacheInfo.totalBytes / (1024 * 1024))} MB)`
                            : 'نموذج التلاوة المحلي (مرة واحدة)'}
                        </span>
                      </div>
                      {quranVoiceState.cacheInfo?.hasModel && quranVoiceState.status === 'idle' && (
                        <button
                          type="button"
                          onClick={quranVoiceState.onClearCache}
                          aria-label="حذف النموذج المحفوظ"
                          title="حذف النموذج المحفوظ"
                          className="inline-flex size-8 items-center justify-center rounded-lg bg-card text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(['auto', 'full', 'lite'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={quranVoiceState.status !== 'idle'}
                          onClick={() => quranVoiceState.onTierChange(opt)}
                          className={cn(
                            'h-9 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50',
                            quranVoiceState.tier === opt
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-card text-muted-foreground hover:text-foreground',
                          )}
                        >
                          {opt === 'auto' ? 'تلقائي' : opt === 'full' ? 'كامل 68MB' : 'خفيف 25MB'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Error Alert if any */}
                  {quranVoiceState.errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive"
                    >
                      {typeof navigator !== 'undefined' && !navigator.onLine ? (
                        <WifiOff className="size-4 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                      )}
                      <span>{quranVoiceState.errorMsg}</span>
                    </div>
                  )}

                  {/* Mistakes Ledger */}
                  {confirmedMistakes.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-border">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-foreground tabular-nums">
                          ملاحظات التلاوة ({confirmedMistakes.length})
                        </span>
                        <div className="flex items-center gap-1.5">
                          {quranVoiceState.onSaveMistakesNote && (
                            <button
                              type="button"
                              disabled={quranVoiceState.noteSaved}
                              onClick={quranVoiceState.onSaveMistakesNote}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-secondary text-foreground hover:bg-muted text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <Save className="size-3.5" />
                              <span>{quranVoiceState.noteSaved ? 'تم الحفظ' : 'حفظ'}</span>
                            </button>
                          )}
                          {quranVoiceState.status === 'idle' && (
                            <button
                              type="button"
                              onClick={quranVoiceState.onResetVoice}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <RotateCcw className="size-3.5" />
                              <span>إعادة</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {confirmedMistakes.slice(0, 8).map((m) => {
                          const wordText = quranVoiceState.findWordText?.(m.location);
                          return (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1 text-xs text-foreground"
                            >
                              <span className="font-arabic-quran text-sm">
                                {wordText ?? `آية ${m.location.ayah}`}
                              </span>
                              <span className="text-muted-foreground">
                                · {formatTilawaErrorClass(m.errorClass)}
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                /* ================= LISTENING / PLAYBACK SETTINGS ONLY ================= */
                <>
                  {/* Reciter Selector */}
                  <label className="block space-y-2">
                    <span className="text-xs font-semibold text-muted-foreground">القارئ</span>
                    <select
                      value={quranState.reciter.id}
                      onChange={(e) => {
                        const found = RECITERS.find((r) => r.id === e.target.value);
                        if (found) quranState.onSelectReciter(found);
                      }}
                      className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      {RECITERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Ayah Range */}
                  {quranState.onChangeRange && (
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1.5">
                        <span className="text-xs font-semibold text-muted-foreground">من الآية</span>
                        <select
                          className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm font-semibold text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                          value={quranState.startAyah}
                          onChange={(e) => {
                            const s = Number(e.target.value);
                            quranState.onChangeRange?.(s, Math.max(s, quranState.endAyah));
                          }}
                        >
                          {ayahsList.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1.5">
                        <span className="text-xs font-semibold text-muted-foreground">إلى الآية</span>
                        <select
                          className="min-h-11 w-full rounded-xl bg-secondary px-3 text-sm font-semibold text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring"
                          value={quranState.endAyah}
                          onChange={(e) =>
                            quranState.onChangeRange?.(quranState.startAyah, Number(e.target.value))
                          }
                        >
                          {ayahsList.slice(quranState.startAyah - 1).map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {/* Offline Reciter Downloads (Current Surah / Full Mushaf) */}
                  <ReciterDownloads
                    reciter={quranState.reciter}
                    surahNumber={quranState.surahNumber}
                    surahName={quranState.surahName ?? ''}
                  />

                  {/* Sleep Timer */}
                  {quranState.onSetSleepTimer && (
                    <OptionChips
                      label="مؤقت النوم"
                      valueLabel={quranState.sleepMinutes ? `${quranState.sleepMinutes} دقيقة` : 'بدون'}
                      options={[0, 10, 20, 30, 60]}
                      value={quranState.sleepMinutes ?? 0}
                      format={(n) => (n === 0 ? 'بدون' : `${n} د`)}
                      onChange={quranState.onSetSleepTimer}
                    />
                  )}

                  {/* Continue to Next Surah */}
                  <button
                    type="button"
                    aria-pressed={Boolean(quranState.repeatSettings.continueToNextSurah)}
                    onClick={() =>
                      quranState.onChangeRepeatSettings({
                        ...quranState.repeatSettings,
                        continueToNextSurah: !quranState.repeatSettings.continueToNextSurah,
                      })
                    }
                    className={cn(
                      'min-h-11 w-full rounded-xl px-3.5 text-right text-sm font-semibold transition-colors cursor-pointer',
                      quranState.repeatSettings.continueToNextSurah
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-foreground hover:bg-muted',
                    )}
                  >
                    متابعة التلاوة إلى السورة التالية تلقائياً
                  </button>

                  {/* Verse Repeats */}
                  <OptionChips
                    label="تكرار كل آية"
                    valueLabel={`${quranState.repeatSettings.verseRepeats}×`}
                    options={[1, 2, 3, 5, 7, 10, 20]}
                    value={quranState.repeatSettings.verseRepeats}
                    format={(n) => `${n}×`}
                    onChange={(verseRepeats) =>
                      quranState.onChangeRepeatSettings({ ...quranState.repeatSettings, verseRepeats })
                    }
                  />

                  {/* Range Repeats */}
                  <OptionChips
                    label="تكرار المقطع"
                    valueLabel={`${quranState.repeatSettings.rangeRepeats}×`}
                    options={[1, 2, 3, 5, 10]}
                    value={quranState.repeatSettings.rangeRepeats}
                    format={(n) => `${n}×`}
                    onChange={(rangeRepeats) =>
                      quranState.onChangeRepeatSettings({ ...quranState.repeatSettings, rangeRepeats })
                    }
                  />

                  {/* Recitation Silence Pause */}
                  <OptionChips
                    label="السكوت للتسميع الذاتي"
                    valueLabel={
                      quranState.repeatSettings.delaySeconds === 0
                        ? 'بدون'
                        : `${quranState.repeatSettings.delaySeconds} ث`
                    }
                    options={[0, 1, 2, 3, 5, 8]}
                    value={quranState.repeatSettings.delaySeconds}
                    format={(n) => (n === 0 ? 'بدون' : `${n} ث`)}
                    onChange={(delaySeconds) =>
                      quranState.onChangeRepeatSettings({ ...quranState.repeatSettings, delaySeconds })
                    }
                  />

                  {/* Playback Speed */}
                  <OptionChips
                    label="سرعة التلاوة"
                    valueLabel={`${quranState.playbackRate}x`}
                    options={[0.75, 1, 1.25, 1.5]}
                    value={quranState.playbackRate}
                    format={(n) => `${n}x`}
                    onChange={quranState.onChangeSpeed}
                  />

                  {/* Cumulative Memorization Method */}
                  <button
                    type="button"
                    aria-pressed={cumulative}
                    onClick={() =>
                      quranState.onChangeRepeatSettings(
                        cumulative
                          ? { ...quranState.repeatSettings, cumulativeMemorizationMode: false, blindMode: false }
                          : {
                              ...quranState.repeatSettings,
                              verseRepeats: 3,
                              delaySeconds: 4,
                              cumulativeMemorizationMode: true,
                              blindMode: true,
                            },
                      )
                    }
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl p-3.5 text-right transition-colors cursor-pointer',
                      cumulative
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-foreground hover:bg-muted',
                    )}
                  >
                    <Repeat className="size-4 shrink-0" />
                    <span>
                      <span className="block text-sm font-semibold">طريقة الحفظ التراكمي</span>
                      <span className="block text-xs opacity-80 mt-0.5">
                        تكرار الآية 3 مرات، ثم سكوت للتسميع، ثم ربط من أول المقطع
                      </span>
                    </span>
                  </button>
                </>
              )}
            </div>

            {/* Card Footer */}
            <div className="shrink-0 px-5 py-3 border-t border-border bg-popover">
              <button
                type="button"
                onClick={closeOptionsSheet}
                className="w-full h-11 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] cursor-pointer"
              >
                تم
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
