import { useEffect, useState } from 'react';
import { CheckCircle2, CloudDownload } from 'lucide-react';
import { getOfflineQuranStatus } from '../services/quranApi';
import { QuranDownloadHub } from './QuranDownloadHub';

/** Shown only in a browser that has not stored the whole text yet. */
export function OfflineDownload() {
  const [cachedCount, setCachedCount] = useState<number | null>(null);
  const [hubOpen, setHubOpen] = useState(false);

  useEffect(() => {
    void getOfflineQuranStatus().then((status) => setCachedCount(status.cachedPagesCount));
  }, []);

  if (cachedCount === null || cachedCount >= 604) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-[var(--md-sys-color-primary-container)]/40 px-4 py-3.5">
        <div className="flex items-center gap-2.5 text-[13px] font-bold text-foreground min-w-0">
          <CheckCircle2 size={18} className="shrink-0 text-primary" />
          <span className="truncate">
            حُفظت {cachedCount} من 604 صفحة للقراءة بدون إنترنت
          </span>
        </div>

        <button
          type="button"
          onClick={() => setHubOpen(true)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-xs font-bold text-[var(--md-sys-color-on-primary)] active:scale-95 transition-transform cursor-pointer"
        >
          <CloudDownload size={14} />
          <span>إدارة التنزيلات والتلاوات</span>
        </button>
      </div>

      <QuranDownloadHub open={hubOpen} onClose={() => setHubOpen(false)} />
    </>
  );
}
