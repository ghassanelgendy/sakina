import React, { useState } from 'react';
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
  RotateCcw,
  Save,
  Settings2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {
  formatTilawaErrorClass,
  formatTrackerState,
  type LoadProgress,
  type RecitationMistake,
  type TilawaCacheSummary,
  type TilawaModelInfo,
  type TilawaTierPreference,
  type TrackerState,
  type WordRef,
} from '../../lib/tilawaRecitation';
import type { Reciter } from '../types/quran';
import { RECITERS, SURAHS } from '../services/quranData';
import type { RecitationScope, WordAppearanceStyle } from '../hooks/useTilawaReading';

export type MushafExperienceMode = 'reading' | 'listening';

interface MushafModeBarProps {
  mode: MushafExperienceMode;
  onModeChange: (mode: MushafExperienceMode) => void;

  // Reading (Tilawa) state
  scope: RecitationScope;
  onScopeChange: (scope: RecitationScope) => void;
  wordStyle: WordAppearanceStyle;
  onWordStyleChange: (style: WordAppearanceStyle) => void;
  tier: TilawaTierPreference;
  onTierChange: (tier: TilawaTierPreference) => void;
  cacheInfo: TilawaCacheSummary | null;
  modelInfo: TilawaModelInfo | null;
  status: 'idle' | 'loading' | 'listening' | 'stopping';
  progress: LoadProgress | null;
  trackerState: TrackerState | null;
  currentWord: WordRef | null;
  mistakes: RecitationMistake[];
  meterPercent: number;
  errorMsg: string | null;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onResetVoice: () => void;
  onClearCache: () => void;
  onSaveMistakesNote?: () => void;
  noteSaved?: boolean;
  findWordText?: (loc: WordRef) => string | null;

  // Listening state
  reciter: Reciter;
  onSelectReciter: (reciter: Reciter) => void;
  isAudioPlaying: boolean;
  currentAyahIndex: number;
  surahName: string;
  sleepMinutes: number;
  onTogglePlayPause: () => void;
  onNextAyah: () => void;
  onPrevAyah: () => void;
  onOpenPlayerSheet: () => void;
}

export const MushafModeBar: React.FC<MushafModeBarProps> = ({
  mode,
  onModeChange,
  scope,
  onScopeChange,
  wordStyle,
  onWordStyleChange,
  tier,
  onTierChange,
  cacheInfo,
  modelInfo,
  status,
  progress,
  trackerState,
  currentWord,
  mistakes,
  meterPercent,
  errorMsg,
  onStartVoice,
  onStopVoice,
  onResetVoice,
  onClearCache,
  onSaveMistakesNote,
  noteSaved,
  findWordText,
  reciter,
  onSelectReciter,
  isAudioPlaying,
  currentAyahIndex,
  surahName,
  sleepMinutes,
  onTogglePlayPause,
  onNextAyah,
  onPrevAyah,
  onOpenPlayerSheet,
}) => {
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);

  const progressLabel =
    progress?.stage === 'model'
      ? 'جاري تنزيل نموذج التلاوة'
      : progress?.stage === 'reference'
        ? 'جاري تنزيل فهرس القرآن'
        : progress?.stage === 'warmup'
          ? 'جاري تجهيز المحرك'
          : 'جاري التهيئة…';
  const progressPercent = progress ? Math.min(100, Math.round(progress.fraction * 100)) : 0;

  const detectedSurahName = currentWord
    ? SURAHS.find((s) => s.id === currentWord.surah)?.name ?? `سورة ${currentWord.surah}`
    : null;

  const confirmedMistakes = mistakes.filter((m) => m.state === 'confirmed' || m.state === 'suspected');

  return (
    <section
      dir="rtl"
      aria-label="وضع المصحف"
      className="rounded-2xl bg-card border border-border overflow-hidden font-arabic-title"
    >
      {/* Top row: 2-Mode Switcher (القراءة | الاستماع) + Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
        <div
          role="tablist"
          aria-label="اختيار وضع المصحف"
          className="inline-flex rounded-xl bg-secondary p-1 gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'reading'}
            onClick={() => onModeChange('reading')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 h-9 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              mode === 'reading'
                ? 'bg-card text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <BookOpen className={`size-4 shrink-0 ${mode === 'reading' ? 'text-primary' : ''}`} />
            <span>وضع القراءة</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'listening'}
            onClick={() => onModeChange('listening')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 h-9 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              mode === 'listening'
                ? 'bg-card text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Headphones className={`size-4 shrink-0 ${mode === 'listening' ? 'text-primary' : ''}`} />
            <span>وضع الاستماع</span>
          </button>
        </div>

        {mode === 'reading' ? (
          <div className="flex items-center gap-1.5">
            {status === 'idle' ? (
              <button
                type="button"
                onClick={onStartVoice}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Mic className="size-4 shrink-0" />
                <span>ابدأ التلاوة</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopVoice}
                disabled={status === 'stopping'}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-destructive text-destructive-foreground text-xs sm:text-sm font-bold transition-opacity cursor-pointer disabled:opacity-60"
              >
                {status === 'loading' || status === 'stopping' ? (
                  <Loader2 className="size-4 shrink-0 animate-spin" />
                ) : (
                  <MicOff className="size-4 shrink-0" />
                )}
                <span>{status === 'loading' ? 'إلغاء' : 'إيقاف'}</span>
              </button>
            )}

            {(currentWord || mistakes.length > 0) && status === 'idle' && (
              <button
                type="button"
                onClick={onResetVoice}
                aria-label="إعادة التتبع"
                title="إعادة التتبع"
                className="inline-flex size-9 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <RotateCcw className="size-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowVoiceSettings((v) => !v)}
              aria-expanded={showVoiceSettings}
              aria-label="إعدادات التتبع الصوتي"
              title="إعدادات التتبع الصوتي"
              className={`inline-flex size-9 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                showVoiceSettings
                  ? 'bg-accent text-accent-foreground'
                  : 'bg-secondary text-muted-foreground hover:text-foreground'
              }`}
            >
              <Settings2 className="size-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onPrevAyah}
              aria-label="الآية السابقة"
              className="inline-flex size-9 items-center justify-center rounded-xl bg-secondary text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <SkipForward className="size-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isAudioPlaying ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
              className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-xs sm:text-sm font-bold hover:opacity-95 transition-opacity cursor-pointer"
            >
              {isAudioPlaying ? (
                <Pause className="size-4 fill-current shrink-0" />
              ) : (
                <Play className="size-4 fill-current shrink-0" />
              )}
              <span>{isAudioPlaying ? 'إيقاف' : 'استماع'}</span>
            </button>
            <button
              type="button"
              onClick={onNextAyah}
              aria-label="الآية التالية"
              className="inline-flex size-9 items-center justify-center rounded-xl bg-secondary text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <SkipBack className="size-4" />
            </button>
            <button
              type="button"
              onClick={onOpenPlayerSheet}
              aria-label="إعدادات المشغل والتحميل"
              title="إعدادات المشغل والتحميل"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-secondary text-foreground hover:bg-muted text-xs font-semibold transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">التحكم والتحميل</span>
            </button>
          </div>
        )}
      </div>

      {/* Mode-specific secondary bar */}
      {mode === 'reading' ? (
        <div className="border-t border-border px-3.5 py-2 space-y-2.5 bg-background/40">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {/* Scope: Free recitation (anywhere) vs Memorization passage */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={status !== 'idle'}
                onClick={() => onScopeChange('free')}
                className={`h-7 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  scope === 'free'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                تلاوة حرة
              </button>
              <button
                type="button"
                disabled={status !== 'idle'}
                onClick={() => onScopeChange('memorization')}
                className={`h-7 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  scope === 'memorization'
                    ? 'bg-accent text-accent-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                تسميع المقطع
              </button>
            </div>

            {/* Word appearance style: Qalam ink-flow vs Parchment veil */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onWordStyleChange('qalam')}
                className={`h-7 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  wordStyle === 'qalam'
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                خط القلم
              </button>
              <button
                type="button"
                onClick={() => onWordStyleChange('veil')}
                className={`h-7 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  wordStyle === 'veil'
                    ? 'bg-secondary text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                كشف بالتلاوة
              </button>
            </div>
          </div>

          {/* Idle brief explanation */}
          {status === 'idle' && !currentWord && !errorMsg && (
            <p className="text-xs text-muted-foreground">
              {scope === 'free'
                ? 'اقرأ من أي سورة؛ المصحف يحدد موضعك تلقائياً ويتابعك كلمةً بكلمة على جهازك دون إنترنت.'
                : 'اقرأ المقطع المحدد للتسميع؛ يُتابعك المصحف كلمةً بكلمة ويؤشّر على الأخطاء محلياً.'}
            </p>
          )}

          {/* Model loading progress */}
          {status === 'loading' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-foreground">
                <span>{progressLabel}</span>
                <span className="tabular-nums text-muted-foreground">{progressPercent}%</span>
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-primary transition-[width] duration-200"
                  style={{ width: `${Math.max(4, progressPercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* Live tracker status + quiet acoustic hairline */}
          {status === 'listening' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-primary">
                  {trackerState ? formatTrackerState(trackerState) : formatTrackerState('acquiring')}
                </span>
                {detectedSurahName && currentWord && (
                  <span className="text-muted-foreground tabular-nums">
                    سورة {detectedSurahName} · آية {currentWord.ayah}
                  </span>
                )}
              </div>
              <div className="h-0.5 w-full overflow-hidden rounded-full bg-secondary flex justify-center">
                <div
                  className="h-full bg-primary transition-[width] duration-75"
                  style={{ width: `${meterPercent}%` }}
                />
              </div>
            </div>
          )}

          {/* Collapsible voice model & offline cache settings */}
          {showVoiceSettings && (
            <div className="pt-2 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                {cacheInfo?.hasModel ? (
                  <Check className="size-3.5 text-primary shrink-0" />
                ) : (
                  <Download className="size-3.5 shrink-0" />
                )}
                <span>
                  {cacheInfo?.hasModel
                    ? `نموذج التلاوة محفوظ محلياً (${Math.round(cacheInfo.totalBytes / (1024 * 1024))} MB)`
                    : 'يُحمَّل النموذج مرة واحدة ثم يعمل 100% دون إنترنت'}
                </span>
                {modelInfo && (
                  <span className="text-muted-foreground/80">· {modelInfo.tier ?? 'full'}</span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {(['auto', 'full', 'lite'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={status !== 'idle'}
                    onClick={() => onTierChange(opt)}
                    className={`h-7 px-2.5 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      tier === opt
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {opt === 'auto' ? 'تلقائي' : opt === 'full' ? 'كامل (68MB)' : 'خفيف (25MB)'}
                  </button>
                ))}
                {cacheInfo?.hasModel && status === 'idle' && (
                  <button
                    type="button"
                    onClick={onClearCache}
                    aria-label="حذف النموذج المحفوظ"
                    title="حذف النموذج المحفوظ"
                    className="inline-flex size-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Error alert */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {typeof navigator !== 'undefined' && !navigator.onLine ? (
                <WifiOff className="size-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              )}
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quiet mistakes ledger */}
          {confirmedMistakes.length > 0 && (
            <div className="pt-2 border-t border-border space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-foreground tabular-nums">
                  ملاحظات التلاوة ({confirmedMistakes.length})
                </span>
                {onSaveMistakesNote && (
                  <button
                    type="button"
                    disabled={noteSaved}
                    onClick={onSaveMistakesNote}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg bg-secondary text-foreground hover:bg-muted font-semibold transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Save className="size-3.5" />
                    <span>{noteSaved ? 'تم الحفظ' : 'حفظ في الملاحظات'}</span>
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {confirmedMistakes.slice(0, 6).map((m) => {
                  const wordText = findWordText?.(m.location);
                  return (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-2.5 py-1 text-xs text-foreground"
                    >
                      <span className="font-arabic-quran text-sm">{wordText ?? `آية ${m.location.ayah}`}</span>
                      <span className="text-muted-foreground">
                        · {formatTilawaErrorClass(m.errorClass)}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Listening mode secondary bar */
        <div className="border-t border-border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs bg-background/40">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <label className="sr-only" htmlFor="mushaf-reciter-select">
              القارئ
            </label>
            <select
              id="mushaf-reciter-select"
              value={reciter.id}
              onChange={(e) => {
                const found = RECITERS.find((r) => r.id === e.target.value);
                if (found) onSelectReciter(found);
              }}
              className="h-8 max-w-[240px] rounded-lg bg-secondary px-2.5 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
            <span className="text-muted-foreground truncate">
              سورة {surahName} · آية {currentAyahIndex}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {sleepMinutes > 0 && (
              <span className="text-primary font-semibold tabular-nums">مؤقت النوم {sleepMinutes} د</span>
            )}
            <button
              type="button"
              onClick={onOpenPlayerSheet}
              className="text-primary font-semibold hover:underline cursor-pointer"
            >
              التحميل والتكرار
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
