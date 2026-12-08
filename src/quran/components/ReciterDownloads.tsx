import React from 'react';
import { Check, Download, Trash2 } from 'lucide-react';
import type { Reciter } from '../types/quran';
import { SURAHS } from '../services/quranData';
import { getAyahAudioUrl } from '../services/quranApi';
import { useMediaDownload } from '../../hooks/useMediaDownload';
import { QURAN_AUDIO_CACHE } from '../../lib/mediaCache';

export const surahAudioUrls = (subfolder: string, surahNumber: number) =>
  Array.from({ length: SURAHS[surahNumber - 1]?.versesCount ?? 0 }, (_, i) =>
    getAyahAudioUrl(subfolder, surahNumber, i + 1),
  );

function DownloadRow({ label, urls }: { label: string; urls: string[] }) {
  const files = useMediaDownload(QURAN_AUDIO_CACHE, urls);
  const complete = files.saved === files.total && files.total > 0;
  const percent = files.total ? Math.floor((files.saved / files.total) * 100) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={complete && !files.busy}
          onClick={() => (files.busy ? files.cancel() : void files.start())}
          className="flex min-h-11 flex-1 items-center gap-2.5 rounded-xl bg-secondary px-3.5 text-sm font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer disabled:cursor-default"
        >
          {complete ? (
            <Check className="size-4 text-primary shrink-0" />
          ) : (
            <Download className="size-4 text-muted-foreground shrink-0" />
          )}
          <span className="flex-1 text-right">{label}</span>
          <span className="text-xs tabular-nums text-muted-foreground">
            {complete ? 'محفوظ' : files.busy ? `إيقاف · ${percent}%` : files.saved > 0 ? `${percent}%` : ''}
          </span>
        </button>
        {files.saved > 0 && !files.busy && (
          <button
            type="button"
            aria-label={`حذف: ${label}`}
            onClick={() => void files.remove()}
            className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      {files.busy && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
          <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${Math.max(2, percent)}%` }} />
        </div>
      )}
      {files.error && (
        <p role="alert" className="text-xs text-destructive">
          تعذر إكمال التحميل. أعد المحاولة للمتابعة من حيث توقف.
        </p>
      )}
    </div>
  );
}

/** Saves the chosen reciter's audio on the device: this surah, or the whole Mushaf. */
export const ReciterDownloads: React.FC<{ reciter: Reciter; surahNumber: number; surahName: string }> = ({
  reciter,
  surahNumber,
  surahName,
}) => {
  const surah = React.useMemo(() => surahAudioUrls(reciter.subfolder, surahNumber), [reciter.subfolder, surahNumber]);
  const all = React.useMemo(
    () => SURAHS.flatMap((s) => surahAudioUrls(reciter.subfolder, s.id)),
    [reciter.subfolder],
  );
  if (typeof caches === 'undefined') return null;

  return (
    <div role="group" aria-label="الاستماع بدون إنترنت" className="space-y-2">
      <p className="text-xs font-semibold text-muted-foreground">الاستماع بدون إنترنت</p>
      <DownloadRow label={`تحميل سورة ${surahName}`} urls={surah} />
      <DownloadRow label="تحميل المصحف كاملاً" urls={all} />
      <p className="text-xs text-muted-foreground leading-relaxed">
        المصحف كاملاً حجمه كبير وقد يتجاوز جيجابايت؛ يُنصح بشبكة واي فاي وإبقاء الصفحة مفتوحة.
      </p>
    </div>
  );
};
