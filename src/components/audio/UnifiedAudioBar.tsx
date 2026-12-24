import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Repeat,
  RotateCcw,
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
import { useAudioStore } from '../../stores/useAudioStore';
import { RECITERS, SURAHS } from '../../quran/services/quranData';
import type { Reciter } from '../../quran/types/quran';
import { ReciterDownloads } from '../../quran/components/ReciterDownloads';
import { formatTilawaErrorClass, formatTrackerState } from '../../lib/tilawaRecitation';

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

export function UnifiedAudioBar() {
  const quranState = useAudioStore((s) => s.quranState);
  const quranVoiceState = useAudioStore((s) => s.quranVoiceState);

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

  // Screens that fill the height (azkar) leave this much room
  const barRef = useRef<HTMLDivElement | null>(null);
  const visible = quranState !== null;
  useLayoutEffect(() => {
    const height = barRef.current?.offsetHeight ?? 0;
    document.documentElement.style.setProperty('--audio-bar', `${height}px`);
  }, [visible]);

  if (!quranState) return null;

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
        )}
        dir="rtl"
      >
        <div
          ref={barRef}
          className="relative overflow-hidden border-t border-[var(--md-sys-color-outline-variant)]/40 bg-[var(--md-sys-color-surface-container)] md:rounded-2xl md:border"
        >
          {/* Top hairline: breath-line while listening, or model download */}
          {isReadingMode && quranVoiceState?.status === 'loading' && (
            <div className="absolute top-0 right-0 left-0 h-0.5 bg-secondary">
              <div
                className="h-full bg-primary transition-[width] duration-200"
                style={{ width: `${Math.max(4, voiceProgressPercent)}%` }}
              />
            </div>
          )}

          {isReadingMode && quranVoiceState?.status === 'listening' && (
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
            {quranState && (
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
                      className="min-h-12 min-w-0 flex-1 text-right px-1 cursor-pointer"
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
                          className="inline-flex items-center justify-center gap-1.5 h-12 min-w-12 px-3.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-95 active:scale-95 transition-[transform,opacity] cursor-pointer"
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
                          className="inline-flex items-center justify-center gap-1.5 h-12 min-w-12 px-3.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-bold active:scale-95 transition-[transform,opacity] cursor-pointer disabled:opacity-60"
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
                        className="relative flex size-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] cursor-pointer"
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
                      // Beside the mode switcher a phone has no room for it; the page header names the surah
                      className={cn('min-h-12 min-w-0 flex-1 text-right px-1 cursor-pointer', quranVoiceState && 'hidden sm:block')}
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
                        onClick={quranState.onPrev}
                        aria-label="الآية السابقة"
                        className="flex size-12 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-[transform,colors] cursor-pointer"
                        title="الآية السابقة"
                      >
                        <SkipForward size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={quranState.onTogglePlayPause}
                        aria-label={quranState.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                        className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground hover:opacity-95 active:scale-95 transition-[transform,opacity] cursor-pointer"
                      >
                        {quranState.isPlaying ? (
                          <Pause size={16} />
                        ) : (
                          <Play size={16} className="translate-x-[-1px]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={quranState.onNext}
                        aria-label="الآية التالية"
                        className="flex size-12 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-90 transition-[transform,colors] cursor-pointer"
                        title="الآية التالية"
                      >
                        <SkipBack size={15} />
                      </button>

                      <button
                        type="button"
                        onClick={openOptionsSheet}
                        aria-label="إعدادات الاستماع والتحميل"
                        className="flex size-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground active:scale-95 transition-[transform,color] cursor-pointer"
                        title="إعدادات الاستماع والتحميل"
                      >
                        <SlidersHorizontal size={15} />
                      </button>

                    </div>
                  </>
                )}
              </>
            )}

          </div>
        </div>
      </div>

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
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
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
                          className="inline-flex size-12 items-center justify-center rounded-lg bg-card text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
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
                            'min-h-12 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50',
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
                              className="inline-flex items-center gap-1 min-h-12 px-2.5 rounded-lg bg-secondary text-foreground hover:bg-muted text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
                            >
                              <Save className="size-3.5" />
                              <span>{quranVoiceState.noteSaved ? 'تم الحفظ' : 'حفظ'}</span>
                            </button>
                          )}
                          {quranVoiceState.status === 'idle' && (
                            <button
                              type="button"
                              onClick={quranVoiceState.onResetVoice}
                              className="inline-flex items-center gap-1 min-h-12 px-2.5 rounded-lg bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold transition-colors cursor-pointer"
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
                className="w-full min-h-12 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-95 active:scale-[0.98] transition-[transform,opacity] cursor-pointer"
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
