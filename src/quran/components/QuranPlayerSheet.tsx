import React from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, SkipBack, SkipForward, Repeat, Square, X } from 'lucide-react';
import type { Reciter, RepeatSettings } from '../types/quran';
import { RECITERS } from '../services/quranData';
import { ReciterDownloads } from './ReciterDownloads';

interface QuranPlayerSheetProps {
  surahName: string;
  surahNumber: number;
  sleepMinutes: number;
  onSetSleepTimer: (minutes: number) => void;
  versesCount: number;
  startAyah: number;
  endAyah: number;
  onChangeRange: (startAyah: number, endAyah: number) => void;
  reciter: Reciter;
  onSelectReciter: (reciter: Reciter) => void;
  isPlaying: boolean;
  currentAyahIndex: number;
  currentVerseRepeat: number;
  currentRangeLoop: number;
  playbackRate: number;
  repeatSettings: RepeatSettings;
  onChangeRepeatSettings: (settings: RepeatSettings) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onNext: () => void;
  onPrev: () => void;
  onChangeSpeed: (speed: number) => void;
  onClose: () => void;
}

const FIELD =
  'min-h-11 w-full rounded-xl bg-secondary px-3 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring';

function Chips({
  label,
  options,
  value,
  format,
  onChange,
}: {
  label: string;
  options: number[];
  value: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <div role="group" aria-label={label} className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">{label}</p>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`min-h-10 min-w-12 flex-1 shrink-0 whitespace-nowrap rounded-xl px-3 text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
              value === option
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-foreground hover:bg-muted'
            }`}
          >
            {format(option)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Full listening controls: transport, ayah range, reciter, offline downloads, sleep timer, repeats, speed. */
export const QuranPlayerSheet: React.FC<QuranPlayerSheetProps> = ({
  surahName,
  surahNumber,
  sleepMinutes,
  onSetSleepTimer,
  versesCount,
  startAyah,
  endAyah,
  onChangeRange,
  reciter,
  onSelectReciter,
  isPlaying,
  currentAyahIndex,
  currentVerseRepeat,
  currentRangeLoop,
  playbackRate,
  repeatSettings,
  onChangeRepeatSettings,
  onTogglePlayPause,
  onStop,
  onNext,
  onPrev,
  onChangeSpeed,
  onClose,
}) => {
  const update = (patch: Partial<RepeatSettings>) => onChangeRepeatSettings({ ...repeatSettings, ...patch });
  const ayahs = Array.from({ length: versesCount }, (_, i) => i + 1);
  const cumulative = !!repeatSettings.cumulativeMemorizationMode;
  const round = 'flex shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer';

  const sheet = (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="إعدادات الاستماع"
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl bg-popover text-right text-popover-foreground animate-in slide-in-from-bottom duration-200 ease-out font-arabic-title"
      >
        <div className="shrink-0 space-y-4 px-5 pt-4 pb-4 border-b border-border">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="truncate text-base font-bold text-foreground">
                سورة {surahName} · آية {currentAyahIndex}
              </h3>
              <p className="truncate text-xs text-muted-foreground mt-0.5">
                {reciter.name}
                {repeatSettings.verseRepeats > 1 && ` · تكرار ${currentVerseRepeat}/${repeatSettings.verseRepeats}`}
                {repeatSettings.rangeRepeats > 1 && ` · المقطع ${currentRangeLoop}/${repeatSettings.rangeRepeats}`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className={`${round} size-10 bg-secondary text-muted-foreground hover:text-foreground`}
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={onStop}
              aria-label="إيقاف"
              className={`${round} size-11 bg-secondary text-muted-foreground hover:text-foreground`}
            >
              <Square className="size-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={onPrev}
              aria-label="الآية السابقة"
              className={`${round} size-11 bg-secondary text-foreground`}
            >
              <SkipForward className="size-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className={`${round} size-14 bg-primary text-primary-foreground`}
            >
              {isPlaying ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}
            </button>
            <button
              type="button"
              onClick={onNext}
              aria-label="الآية التالية"
              className={`${round} size-11 bg-secondary text-foreground`}
            >
              <SkipBack className="size-4" />
            </button>
            <span className="size-11 shrink-0" aria-hidden />
          </div>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">من الآية</span>
              <select
                className={FIELD}
                value={startAyah}
                onChange={(e) => {
                  const start = Number(e.target.value);
                  onChangeRange(start, Math.max(start, endAyah));
                }}
              >
                {ayahs.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground">إلى الآية</span>
              <select
                className={FIELD}
                value={endAyah}
                onChange={(e) => onChangeRange(startAyah, Number(e.target.value))}
              >
                {ayahs.slice(startAyah - 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-muted-foreground">القارئ</span>
            <select
              className={FIELD}
              value={reciter.id}
              onChange={(e) => {
                const found = RECITERS.find((r) => r.id === e.target.value);
                if (found) onSelectReciter(found);
              }}
            >
              {RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>

          <ReciterDownloads reciter={reciter} surahNumber={surahNumber} surahName={surahName} />

          <Chips
            label="مؤقت النوم"
            options={[0, 10, 20, 30, 60]}
            value={sleepMinutes}
            format={(n) => (n === 0 ? 'بدون' : `${n} د`)}
            onChange={onSetSleepTimer}
          />

          <button
            type="button"
            aria-pressed={!!repeatSettings.continueToNextSurah}
            onClick={() => update({ continueToNextSurah: !repeatSettings.continueToNextSurah })}
            className={`min-h-11 w-full rounded-xl px-3.5 text-right text-sm font-semibold transition-colors cursor-pointer ${
              repeatSettings.continueToNextSurah
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-foreground hover:bg-muted'
            }`}
          >
            متابعة التلاوة إلى السورة التالية تلقائياً
          </button>

          <Chips
            label="تكرار كل آية"
            options={[1, 2, 3, 5, 7, 10, 20]}
            value={repeatSettings.verseRepeats}
            format={(n) => `${n}×`}
            onChange={(verseRepeats) => update({ verseRepeats })}
          />
          <Chips
            label="تكرار المقطع"
            options={[1, 2, 3, 5, 10]}
            value={repeatSettings.rangeRepeats}
            format={(n) => `${n}×`}
            onChange={(rangeRepeats) => update({ rangeRepeats })}
          />
          <Chips
            label="السكوت للتسميع"
            options={[0, 1, 2, 3, 5, 8]}
            value={repeatSettings.delaySeconds}
            format={(n) => (n === 0 ? 'بدون' : `${n} ث`)}
            onChange={(delaySeconds) => update({ delaySeconds })}
          />
          <Chips
            label="سرعة التلاوة"
            options={[0.75, 1, 1.25, 1.5]}
            value={playbackRate}
            format={(n) => `${n}x`}
            onChange={onChangeSpeed}
          />

          <button
            type="button"
            aria-pressed={cumulative}
            onClick={() =>
              update(
                cumulative
                  ? { cumulativeMemorizationMode: false, blindMode: false }
                  : { verseRepeats: 3, delaySeconds: 4, cumulativeMemorizationMode: true, blindMode: true },
              )
            }
            className={`flex w-full items-center gap-3 rounded-xl p-3.5 text-right transition-colors cursor-pointer ${
              cumulative ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-muted'
            }`}
          >
            <Repeat className="size-4 shrink-0" />
            <span>
              <span className="block text-sm font-semibold">طريقة الحفظ التراكمي</span>
              <span className="block text-xs opacity-80 mt-0.5">
                تكرار الآية 3 مرات، ثم سكوت للتسميع، ثم ربط من أول المقطع
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(sheet, document.body) : sheet;
};
