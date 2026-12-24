import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  CloudDownload,
  Download,
  HardDrive,
  Loader2,
  RefreshCw,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { RECITERS, SURAHS } from '../services/quranData';
import type { Reciter } from '../types/quran';
import {
  forceRedownloadQuranFromServer,
  getAyahAudioUrl,
  getOfflineQuranStatus,
} from '../services/quranApi';
import { useMediaDownload } from '../../hooks/useMediaDownload';
import { QURAN_AUDIO_CACHE, removeMedia } from '../../lib/mediaCache';
import { getNetworkOnline, hapticImpact, subscribeNetworkStatus } from '../../lib/native';
import { animateSheetOpen } from '../../lib/motion';

const JUZ_RANGES = Array.from({ length: 30 }, (_, idx) => {
  const juz = idx + 1;
  const startPage = juz === 1 ? 1 : (juz - 2) * 20 + 22;
  const endPage = juz === 30 ? 604 : (juz - 1) * 20 + 21;
  return { juz, startPage, endPage };
});

function surahAudioUrls(subfolder: string, surahNumber: number): string[] {
  const count = SURAHS[surahNumber - 1]?.versesCount ?? 0;
  return Array.from({ length: count }, (_, i) => getAyahAudioUrl(subfolder, surahNumber, i + 1));
}

function DownloadItemRow({ label, subtitle, urls }: { label: string; subtitle?: string; urls: string[] }) {
  const files = useMediaDownload(QURAN_AUDIO_CACHE, urls);
  const complete = files.total > 0 && files.saved >= files.total;
  const pct = files.total ? Math.floor((files.saved / files.total) * 100) : 0;

  return (
    <div className="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground truncate">{label}</p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {subtitle ? `${subtitle} · ` : ''}
            {complete ? 'محفوظ بالكامل أوفلاين' : `${files.saved} / ${files.total} آية`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {complete && !files.busy ? (
            <span className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)] px-3 text-xs font-bold text-[var(--md-sys-color-on-primary-container)]">
              <CheckCircle2 size={14} />
              <span>جاهز</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                void hapticImpact('light');
                if (files.busy) files.cancel();
                else void files.start();
              }}
              className={cn(
                'inline-flex min-h-12 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold cursor-pointer active:scale-95 transition-transform',
                files.busy
                  ? 'bg-destructive/15 text-destructive'
                  : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]',
              )}
            >
              {files.busy ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
              <span>{files.busy ? `إيقاف ${pct}%` : files.saved > 0 ? 'متابعة' : 'تنزيل'}</span>
            </button>
          )}

          {files.saved > 0 && !files.busy && (
            <button
              type="button"
              aria-label={`حذف ${label}`}
              onClick={() => {
                void hapticImpact('medium');
                void files.remove();
              }}
              className="flex size-12 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground hover:text-destructive cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      </div>

      {(files.busy || (files.saved > 0 && !complete)) && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-high)]">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-200"
            style={{ width: `${Math.max(3, pct)}%` }}
          />
        </div>
      )}

      {files.error && (
        <p className="text-xs font-semibold text-destructive">تعذر التحميل، تحقق من الاتصال وأعد المحاولة.</p>
      )}
    </div>
  );
}

export interface QuranDownloadHubProps {
  open: boolean;
  onClose: () => void;
  initialReciter?: Reciter;
  currentSurahNumber?: number;
}

export function QuranDownloadHub({
  open,
  onClose,
  initialReciter = RECITERS[0],
  currentSurahNumber = 1,
}: QuranDownloadHubProps) {
  const [selectedReciter, setSelectedReciter] = useState<Reciter>(initialReciter);
  const [tab, setTab] = useState<'current' | 'surahs' | 'juz'>('current');
  const [isOnline, setIsOnline] = useState(true);
  const [textStatus, setTextStatus] = useState<{ bundledReady: boolean; cachedPagesCount: number; totalPages: number }>({
    bundledReady: true,
    cachedPagesCount: 604,
    totalPages: 604,
  });
  const [refreshingText, setRefreshingText] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [clearingAudio, setClearingAudio] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    animateSheetOpen(backdropRef.current, cardRef.current);
    void getOfflineQuranStatus().then(setTextStatus);
    void getNetworkOnline().then(setIsOnline);
    return subscribeNetworkStatus(setIsOnline);
  }, [open]);

  const currentSurah = SURAHS.find((s) => s.id === currentSurahNumber) || SURAHS[0];
  const currentSurahUrls = useMemo(
    () => surahAudioUrls(selectedReciter.subfolder, currentSurah.id),
    [selectedReciter.subfolder, currentSurah.id],
  );
  const allUrls = useMemo(
    () => SURAHS.flatMap((s) => surahAudioUrls(selectedReciter.subfolder, s.id)),
    [selectedReciter.subfolder],
  );

  const handleRefreshText = async () => {
    setRefreshingText(true);
    setRefreshMsg('جاري تحديث المصحف والتفسير من الإنترنت...');
    try {
      await forceRedownloadQuranFromServer((_step, _pct, text) => setRefreshMsg(text));
      const updated = await getOfflineQuranStatus();
      setTextStatus(updated);
    } catch (err: any) {
      setRefreshMsg(err?.message || 'تعذر التحديث الآن.');
    } finally {
      setRefreshingText(false);
    }
  };

  const handleClearAllAudio = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    setClearingAudio(true);
    try {
      if (typeof caches !== 'undefined') {
        await caches.delete(QURAN_AUDIO_CACHE);
      } else {
        await removeMedia(QURAN_AUDIO_CACHE, allUrls);
      }
      void hapticImpact('medium');
    } finally {
      setClearingAudio(false);
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      ref={backdropRef}
      onClick={onClose}
      dir="rtl"
      className="fixed inset-0 z-[10004] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
    >
      <div
        ref={cardRef}
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88dvh] w-full max-w-lg flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] p-5 pb-safe space-y-4"
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[var(--md-sys-color-outline-variant)] shrink-0" />

        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <CloudDownload size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">مركز تنزيلات القرآن الكريم</h2>
              <p className="text-xs text-muted-foreground">احفظ المصحف والتلاوات للعمل بدون إنترنت</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="flex size-12 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {!isOnline && (
          <div className="flex items-center gap-2 rounded-2xl bg-[var(--md-sys-color-tertiary-container)]/60 px-3.5 py-2.5 text-xs font-bold text-foreground shrink-0">
            <WifiOff size={15} className="shrink-0" />
            <span>أنت الآن بدون إنترنت — يمكنك تشغيل كل ما تم تنزيله مسبقاً بشكل طبيعي.</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto overscroll-contain space-y-4 pl-1">
          {/* 1. Bundled Offline Text & Tafsir */}
          <div className="rounded-[20px] bg-[var(--md-sys-color-primary-container)]/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 size={18} className="text-primary shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">المصحف والتفسير الميسر</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {textStatus.cachedPagesCount} / {textStatus.totalPages} صفحة · مدمج وجاهز بدون إنترنت
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!isOnline || refreshingText}
                onClick={() => void handleRefreshText()}
                className="inline-flex min-h-12 shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 text-xs font-bold text-foreground disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw size={13} className={refreshingText ? 'animate-spin' : ''} />
                <span>تحديث</span>
              </button>
            </div>
            {refreshMsg && <p className="text-xs font-semibold text-primary">{refreshMsg}</p>}
          </div>

          {/* 2. Reciter Audio Offline Downloads */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-muted-foreground">اختر القارئ للتنزيل:</label>
              <select
                value={selectedReciter.id}
                onChange={(e) => {
                  const found = RECITERS.find((r) => r.id === e.target.value);
                  if (found) setSelectedReciter(found);
                }}
                className="h-12 w-full rounded-2xl bg-[var(--md-sys-color-surface-container-high)] px-4 text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              >
                {RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 text-xs font-bold">
              {([
                { id: 'current' as const, label: 'السورة / الكل' },
                { id: 'surahs' as const, label: 'السور (١١٤)' },
                { id: 'juz' as const, label: 'الأجزاء (٣٠)' },
              ]).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'min-h-12 rounded-full transition-colors cursor-pointer',
                    tab === t.id
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'current' && (
              <div className="space-y-2.5">
                <DownloadItemRow
                  label={`سورة ${currentSurah.name}`}
                  subtitle={`${currentSurah.versesCount} آية`}
                  urls={currentSurahUrls}
                />
                <DownloadItemRow
                  label={`المصحف كاملاً (${selectedReciter.name})`}
                  subtitle="6236 آية · يُنصح بواي فاي"
                  urls={allUrls}
                />
              </div>
            )}

            {tab === 'surahs' && (
              <div className="space-y-2">
                {SURAHS.map((s) => (
                  <DownloadItemRow
                    key={s.id}
                    label={`${s.id}. سورة ${s.name}`}
                    subtitle={s.type === 'Meccan' ? 'مكية' : 'مدنية'}
                    urls={surahAudioUrls(selectedReciter.subfolder, s.id)}
                  />
                ))}
              </div>
            )}

            {tab === 'juz' && (
              <div className="space-y-2">
                {JUZ_RANGES.map((j) => {
                  const surahsInJuz = SURAHS.filter((s, idx) => {
                    const nextStart = SURAHS[idx + 1]?.pageStart ?? 605;
                    return s.pageStart <= j.endPage && nextStart - 1 >= j.startPage;
                  });
                  const urls = surahsInJuz.flatMap((s) => surahAudioUrls(selectedReciter.subfolder, s.id));
                  return (
                    <DownloadItemRow
                      key={j.juz}
                      label={`الجزء ${j.juz}`}
                      subtitle={`صفحة ${j.startPage} - ${j.endPage}`}
                      urls={urls}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Storage Management */}
          <div className="rounded-[20px] bg-[var(--md-sys-color-surface-container)] p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <HardDrive size={18} className="text-muted-foreground shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-foreground">مسح التلاوات المحفوظة</p>
                <p className="text-[11px] text-muted-foreground">يُبقي نص المصحف والتفسير والأذكار محفوظة بالكامل</p>
              </div>
            </div>
            <button
              type="button"
              disabled={clearingAudio}
              onClick={() => void handleClearAllAudio()}
              onBlur={() => setConfirmClear(false)}
              className="min-h-12 shrink-0 rounded-full bg-destructive/15 px-4 text-xs font-bold text-destructive cursor-pointer disabled:opacity-50"
            >
              {clearingAudio ? 'جارٍ المسح' : confirmClear ? 'تأكيد المسح' : 'مسح'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
