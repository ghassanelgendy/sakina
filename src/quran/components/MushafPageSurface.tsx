import React, { useMemo, useRef } from 'react';
import { Award, Bookmark, BookmarkPlus, EyeOff, Target } from 'lucide-react';
import { Ayah, MemorizationStatus, RepeatSettings } from '../types/quran';
import { SURAHS } from '../services/quranData';

export const getSurahForPage = (page: number) => {
  let found = SURAHS[0];
  for (const s of SURAHS) {
    if (s.pageStart <= page) {
      found = s;
    } else {
      break;
    }
  }
  return found;
};

export const getJuzForPage = (page: number) => {
  if (page < 22) return 1;
  return Math.min(30, Math.floor((page - 22) / 20) + 2);
};

// ─── Tajweed Color System ────────────────────────────────────────────────────
const TAJWEED_COLORS = {
  green: '#22c55e',
  cyan: '#22d3ee',
  darkBlue: '#3b82f6',
  red: '#ef4444',
  orange: '#f97316',
  grey: '#9ca3af',
};

const canConnectForward = (text: string): boolean => {
  if (!text) return false;
  const clean = text.replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06EC\u06ED]/g, '');
  if (!clean) return false;
  const lastChar = clean.slice(-1);
  return !['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', 'ء', 'ٱ'].includes(lastChar);
};

const canConnectBackward = (text: string): boolean => {
  if (!text) return false;
  const clean = text.replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06EC\u06ED]/g, '');
  if (!clean) return false;
  return clean.charAt(0) !== 'ء';
};

const getPartColor = (part: string): string | null => {
  if (/نّ|مّ/.test(part)) return TAJWEED_COLORS.green;
  if (/[قطبجد]ْ/.test(part)) return TAJWEED_COLORS.cyan;
  if (/رَّ|رُّ|[ر]َ|[ر]ُ|[ر]ً|[ر]ٌ/.test(part)) return TAJWEED_COLORS.darkBlue;
  if (/[اوي][~ٓ]|[~ٓ]/.test(part)) return TAJWEED_COLORS.red;
  if (/ٰ/.test(part)) return TAJWEED_COLORS.orange;
  if (/ٱ/.test(part)) return TAJWEED_COLORS.grey;
  return null;
};

const renderTajweedWord = (word: string, wordIdx: number) => {
  const parts = word.split(/(نّ|مّ|[قطبجد]ْ|[اوي][~ٓ]|[~ٓ]|ٰ|ٱ|رَّ|رُّ|[ر]َ|[ر]ُ|[ر]ً|[ر]ٌ)/g);
  if (parts.length <= 1) {
    return <React.Fragment key={wordIdx}>{word} </React.Fragment>;
  }
  return (
    <span key={wordIdx} className="inline">
      {parts.map((part, idx) => {
        if (!part) return null;
        const color = getPartColor(part);
        const prevPart = parts[idx - 1];
        const nextPart = parts[idx + 1];
        let formatted = part;
        if (color) {
          if (prevPart && canConnectForward(prevPart) && canConnectBackward(part)) {
            formatted = '\u200D' + formatted;
          }
          if (nextPart && canConnectForward(part) && canConnectBackward(nextPart)) {
            formatted = formatted + '\u200D';
          }
          return (
            <span key={idx} style={{ color }} className="inline p-0 m-0">
              {formatted}
            </span>
          );
        }
        if (idx > 0 && prevPart && getPartColor(prevPart) && canConnectForward(prevPart) && canConnectBackward(part)) {
          formatted = '\u200D' + formatted;
        }
        if (nextPart && getPartColor(nextPart) && canConnectForward(part) && canConnectBackward(nextPart)) {
          formatted = formatted + '\u200D';
        }
        return <React.Fragment key={idx}>{formatted}</React.Fragment>;
      })}{' '}
    </span>
  );
};

export const renderTajweedText = (text: string) =>
  text.split(/\s+/).map((word, idx) => renderTajweedWord(word, idx));

export interface WirdMarkerRef {
  surahNumber: number;
  ayahNumber: number;
  page: number;
}

export interface MushafPageSurfaceProps {
  pageNum: number;
  pageAyahs: Ayah[];
  surahNumber: number;
  effectiveSurahId: number;
  currentAyahIndex: number;
  endAyah: number;
  isAudioPlaying: boolean;
  isDelaying: boolean;
  repeatSettings: RepeatSettings;
  showTajweed: boolean;
  showTranslation: boolean;
  isVoiceWordTrackingActive: boolean;
  renderVoiceTrackedAyah: (ayah: Ayah, prefix: 'qalam-word' | 'fs-qalam-word') => React.ReactNode;
  wordIdPrefix?: 'qalam-word' | 'fs-qalam-word';
  idPrefix?: '' | 'fs-';
  hiddenAyahs: Set<number>;
  onRevealHiddenAyah: (globalAyahNum: number) => void;
  memorizationMarker?: WirdMarkerRef;
  readingMarker?: WirdMarkerRef;
  getVerseMastery?: (surahNumber: number, ayahNumber: number) => { status: MemorizationStatus; masteryScore: number } | null;
  onSelectSurah: (surahNumber: number) => void;
  onSelectAyah: (ayahNumber: number) => void;
  wasLongPress: (ayahNumber: number) => boolean;
  startLongPress: (
    e: React.PointerEvent,
    ayahNumber: number,
    surah: { name: string; id: number },
    ayahs: Ayah[],
  ) => void;
  cancelLongPress: () => void;
  openAyahContextMenu: (
    e: React.MouseEvent | React.TouchEvent | null,
    ayahNumber: number,
    surah: { name: string; id: number },
    ayahs: Ayah[],
  ) => void;
  onBookmarkAyah?: (surahName: string, surahNumber: number, ayahNumber: number, ayahText: string) => void;
  onSetMemorizationMarker?: (surahNumber: number, ayahNumber: number, page: number) => void;
  onSetReadingMarker?: (surahNumber: number, ayahNumber: number, page: number) => void;
  onMarkMemorized?: (surahNumber: number, startAyah: number, endAyah: number) => void;
  onShowToast?: (surahName: string, ayahNumber: number) => void;
  onDoubleClick?: () => void;
  fontSizeScale: number;
  fullscreen?: boolean;
  mushafTint?: 'default' | 'parchment' | 'amoled';
  className?: string;
  showPageDivider?: boolean;
}

const HANDLERS = [
  'onSelectSurah',
  'onSelectAyah',
  'wasLongPress',
  'startLongPress',
  'cancelLongPress',
  'openAyahContextMenu',
  'onRevealHiddenAyah',
  'onBookmarkAyah',
  'onSetMemorizationMarker',
  'onSetReadingMarker',
  'onMarkMemorized',
  'onShowToast',
  'onDoubleClick',
] as const;

type SurfaceHandlers = Pick<MushafPageSurfaceProps, (typeof HANDLERS)[number]>;

/** The same functions on every render, always running the newest version: a page never re-renders for a handler. */
export function useStableSurfaceHandlers(handlers: SurfaceHandlers): SurfaceHandlers {
  const latest = useRef(handlers);
  latest.current = handlers;
  return useMemo(() => {
    const stable: Record<string, unknown> = {};
    for (const name of HANDLERS) {
      if (!latest.current[name]) continue;
      stable[name] = (...args: unknown[]) => (latest.current[name] as (...a: unknown[]) => unknown)(...args);
    }
    return stable as unknown as SurfaceHandlers;
  }, []);
}

/** Which ayah of this page is selected and which ends the study range, as far as the page shows it. */
function marksOnPage(p: MushafPageSurfaceProps): string {
  const { pageAyahs, surahNumber, effectiveSurahId, currentAyahIndex, endAyah } = p;
  const selected = pageAyahs.findIndex(
    (a) => a.numberInSurah === currentAyahIndex && (a.surahNumber === surahNumber || a.surahNumber === effectiveSurahId),
  );
  const end = pageAyahs.findIndex((a) => a.numberInSurah === endAyah && a.surahNumber === surahNumber);
  const audio = p.repeatSettings.blindMode ? `${p.isAudioPlaying}${p.isDelaying}` : '';
  return `${selected}|${selected >= 0 ? `${surahNumber}${p.showTranslation}` : ''}|${end}|${audio}`;
}

const LOOK = [
  'pageNum',
  'pageAyahs',
  'showTajweed',
  'isVoiceWordTrackingActive',
  'hiddenAyahs',
  'memorizationMarker',
  'readingMarker',
  'getVerseMastery',
  'fontSizeScale',
  'fullscreen',
  'mushafTint',
  'className',
  'showPageDivider',
] as const satisfies readonly (keyof MushafPageSurfaceProps)[];

/** Every scroll step and audio tick reaches all mounted pages; only those that change are drawn again. */
function looksTheSame(before: MushafPageSurfaceProps, after: MushafPageSurfaceProps): boolean {
  return (
    LOOK.every((key) => before[key] === after[key]) &&
    before.repeatSettings.blindMode === after.repeatSettings.blindMode &&
    (!after.isVoiceWordTrackingActive || before.renderVoiceTrackedAyah === after.renderVoiceTrackedAyah) &&
    marksOnPage(before) === marksOnPage(after)
  );
}

export const MushafPageSurface = React.memo(function MushafPageSurface({
  pageNum,
  pageAyahs,
  surahNumber,
  effectiveSurahId,
  currentAyahIndex,
  endAyah,
  isAudioPlaying,
  isDelaying,
  repeatSettings,
  showTajweed,
  showTranslation,
  isVoiceWordTrackingActive,
  renderVoiceTrackedAyah,
  wordIdPrefix = 'qalam-word',
  idPrefix = '',
  hiddenAyahs,
  onRevealHiddenAyah,
  memorizationMarker,
  readingMarker,
  getVerseMastery,
  onSelectSurah,
  onSelectAyah,
  wasLongPress,
  startLongPress,
  cancelLongPress,
  openAyahContextMenu,
  onBookmarkAyah,
  onSetMemorizationMarker,
  onSetReadingMarker,
  onMarkMemorized,
  onShowToast,
  onDoubleClick,
  fontSizeScale,
  fullscreen = false,
  mushafTint = 'default',
  className = '',
  showPageDivider = false,
}: MushafPageSurfaceProps) {
  const firstSurahOnPage =
    pageAyahs.length > 0
      ? SURAHS.find((s) => s.id === pageAyahs[0].surahNumber) || getSurahForPage(pageNum)
      : getSurahForPage(pageNum);
  const juzNum = pageAyahs[0]?.juz ?? getJuzForPage(pageNum);

  return (
    <article
      data-mushaf-page={pageNum}
      data-mushaf-tint={mushafTint === 'default' ? undefined : mushafTint}
      onDoubleClick={onDoubleClick}
      className={`mushaf-paper relative mx-auto w-full rounded-[24px] px-4 pb-6 pt-5 sm:px-10 sm:pb-8 sm:pt-7 space-y-4 transition-colors ${
        fullscreen ? 'max-w-4xl flex-1 flex flex-col justify-between p-4 sm:p-10 md:p-12' : 'max-w-3xl'
      } ${className}`}
    >
      {/* Quiet Mushaf Header: Surah | Juz */}
      <div className="flex items-center justify-between font-arabic-title text-xs sm:text-[13px] font-semibold opacity-70">
        <span>سورة {firstSurahOnPage.name}</span>
        <span>الجزء {juzNum}</span>
      </div>

      {/* Continuous Uthmani Text Flow */}
      <div
        className={`dir-rtl mushaf-page select-none ${fullscreen ? 'flex-1 flex flex-col justify-center' : ''}`}
        style={{
          fontSize: `calc(${fullscreen ? '1.65rem' : '1.6rem'} * ${fontSizeScale})`,
          lineHeight: fullscreen ? 2.3 : 2.25,
          color: 'var(--sk-mushaf-fg)',
        }}
      >
        <div>
          {pageAyahs.map((ayah, idx) => {
            const ayahSurah = SURAHS.find((s) => s.id === ayah.surahNumber) || firstSurahOnPage;
            const prevAyah = pageAyahs[idx - 1];
            const isNewSurahStart =
              ayah.numberInSurah === 1 || (prevAyah && prevAyah.surahNumber !== ayah.surahNumber && ayah.numberInSurah === 1);

            const isActive =
              currentAyahIndex === ayah.numberInSurah &&
              (surahNumber === ayah.surahNumber || effectiveSurahId === ayah.surahNumber);
            const mastery = getVerseMastery ? getVerseMastery(ayahSurah.id, ayah.numberInSurah) : null;
            const isMemorized = mastery?.status === 'memorized';

            const isMemMarker =
              memorizationMarker?.surahNumber === ayahSurah.id &&
              memorizationMarker?.ayahNumber === ayah.numberInSurah;
            const isReadMarker =
              readingMarker?.surahNumber === ayahSurah.id &&
              readingMarker?.ayahNumber === ayah.numberInSurah;
            const isMemWirdEnd = ayah.numberInSurah === endAyah && surahNumber === ayah.surahNumber;
            const words = ayah.textUthmani.trim().split(/\s+/);

            return (
              <React.Fragment key={`${idPrefix}${ayah.surahNumber}-${ayah.numberInSurah}-${ayah.number}`}>
                {isNewSurahStart && (
                  <div className="block w-full my-5 sm:my-7">
                    <div className="rounded-2xl bg-[var(--md-sys-color-primary-container)]/50 px-4 py-3.5 sm:py-4 text-center font-arabic-title">
                      <div className="text-xl sm:text-2xl font-extrabold" style={{ color: 'var(--sk-mushaf-fg)' }}>
                        سُورَةُ {ayahSurah.name}
                      </div>
                      <div className="mt-1 text-xs sm:text-[13px] font-semibold text-primary">
                        {ayahSurah.type === 'Meccan' ? 'مَكِّيَّةٌ' : 'مَدَنِيَّةٌ'} · آيَاتُهَا {ayahSurah.versesCount}
                      </div>
                    </div>
                    {ayahSurah.id !== 9 && ayahSurah.id !== 1 && (
                      <div
                        className="pt-3 text-center font-arabic-quran text-[1.18em] select-none"
                        style={{ color: 'var(--sk-mushaf-fg)' }}
                      >
                        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                      </div>
                    )}
                  </div>
                )}

                {hiddenAyahs.has(ayah.number) ? (
                  <span
                    onClick={() => onRevealHiddenAyah(ayah.number)}
                    className="inline-flex items-center gap-1.5 mx-1 px-3 py-1 rounded-full bg-secondary text-[13px] font-bold text-muted-foreground cursor-pointer hover:text-foreground transition-colors select-none align-middle font-arabic-title"
                    title="اضغط لإظهار الآية"
                  >
                    <EyeOff className="size-3 text-muted-foreground" />
                    <span>آية {ayah.numberInSurah} مخفية · اضغط للإظهار</span>
                  </span>
                ) : (
                  <>
                    <span
                      id={`${idPrefix}ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                      data-ayah={ayah.numberInSurah}
                      onClick={() => {
                        if (wasLongPress(ayah.numberInSurah)) return;
                        onSelectSurah(ayah.surahNumber);
                        onSelectAyah(ayah.numberInSurah);
                      }}
                      onPointerDown={(e) => startLongPress(e, ayah.numberInSurah, ayahSurah, pageAyahs)}
                      onPointerUp={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onPointerMove={cancelLongPress}
                      onContextMenu={(e) => openAyahContextMenu(e, ayah.numberInSurah, ayahSurah, pageAyahs)}
                      className={`ayah-text ${
                        isMemMarker && isReadMarker
                          ? 'hl-mem hl-read'
                          : isMemMarker
                            ? 'hl-mem'
                            : isReadMarker
                              ? 'hl-read'
                              : isActive
                                ? 'hl-active'
                                : ''
                      }`}
                    >
                      {isVoiceWordTrackingActive ? (
                        renderVoiceTrackedAyah(ayah, wordIdPrefix)
                      ) : repeatSettings.blindMode && (isActive ? isDelaying : !isAudioPlaying) ? (
                        words.map((w, wIdx) => (
                          <span
                            key={wIdx}
                            className="inline mx-1 px-1 rounded transition duration-300 text-primary/20 bg-primary/20 blur-[6px] hover:blur-none hover:text-foreground hover:bg-transparent select-none cursor-pointer"
                          >
                            {w}{' '}
                          </span>
                        ))
                      ) : showTajweed ? (
                        renderTajweedText(ayah.textUthmani)
                      ) : (
                        ayah.textUthmani
                      )}
                    </span>
                    <span
                      onClick={() => {
                        if (wasLongPress(ayah.numberInSurah)) return;
                        onSelectSurah(ayah.surahNumber);
                        onSelectAyah(ayah.numberInSurah);
                      }}
                      onPointerDown={(e) => startLongPress(e, ayah.numberInSurah, ayahSurah, pageAyahs)}
                      onPointerUp={cancelLongPress}
                      onPointerCancel={cancelLongPress}
                      onPointerMove={cancelLongPress}
                      onContextMenu={(e) => e.preventDefault()}
                      className={`ayah-end ${
                        isMemWirdEnd
                          ? '!bg-amber-600 !text-white'
                          : isMemMarker
                            ? '!bg-amber-500 !text-zinc-950'
                            : isReadMarker
                              ? '!bg-primary !text-primary-foreground'
                              : isMemorized
                                ? '!bg-amber-500/25'
                                : ''
                      }`}
                    >
                      {ayah.numberInSurah}
                    </span>
                  </>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Inline Quick Actions for Selected Ayah */}
      {!fullscreen && pageAyahs.some((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber) && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--md-sys-color-surface-container-high)]/80 p-2 font-arabic-title text-sm">
            <div className="flex flex-wrap items-center gap-1">
              <span className="px-2 text-[13px] font-bold text-foreground">آية {currentAyahIndex}:</span>

              {onBookmarkAyah && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const target = pageAyahs.find(
                      (a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber,
                    );
                    if (target) {
                      const sMeta = SURAHS.find((s) => s.id === target.surahNumber) || firstSurahOnPage;
                      onBookmarkAyah(sMeta.name, sMeta.id, target.numberInSurah, target.textUthmani);
                      onShowToast?.(sMeta.name, target.numberInSurah);
                    }
                  }}
                  className="h-12 px-3 rounded-full text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer text-amber-400 hover:bg-amber-500/15"
                >
                  <BookmarkPlus className="size-3.5" />
                  <span>حفظ بالملاحظات</span>
                </button>
              )}

              {onSetMemorizationMarker && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const target = pageAyahs.find(
                      (a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber,
                    );
                    if (target) {
                      onSetMemorizationMarker(target.surahNumber, target.numberInSurah, target.page);
                    }
                  }}
                  className={`h-12 px-3 rounded-full text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                    memorizationMarker?.surahNumber === surahNumber &&
                    memorizationMarker?.ayahNumber === currentAyahIndex
                      ? 'bg-amber-600 text-white'
                      : 'text-amber-400 hover:bg-amber-500/15'
                  }`}
                >
                  <Target className="size-3.5" />
                  <span>موضع الحفظ</span>
                </button>
              )}

              {onSetReadingMarker && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const target = pageAyahs.find(
                      (a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber,
                    );
                    if (target) {
                      onSetReadingMarker(target.surahNumber, target.numberInSurah, target.page);
                    }
                  }}
                  className={`h-12 px-3 rounded-full text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                    readingMarker?.surahNumber === surahNumber &&
                    readingMarker?.ayahNumber === currentAyahIndex
                      ? 'bg-primary text-primary-foreground'
                      : 'text-primary hover:bg-primary/15'
                  }`}
                >
                  <Bookmark className="size-3.5" />
                  <span>موضع التلاوة</span>
                </button>
              )}
            </div>

            {onMarkMemorized && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMarkMemorized(surahNumber, currentAyahIndex, currentAyahIndex);
                }}
                className={`h-12 px-3.5 rounded-full font-bold text-xs flex items-center gap-1 active:scale-95 cursor-pointer transition ${
                  getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-400'
                }`}
              >
                <Award className="size-3.5" />
                <span>
                  {getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized'
                    ? 'مُتقَن'
                    : 'اعتماد كمُتقَن'}
                </span>
              </button>
            )}
          </div>

          {showTranslation && (
            <div className="text-right dir-rtl font-arabic-body text-[15px] leading-8 text-foreground rounded-2xl bg-[var(--md-sys-color-surface-container-high)]/75 p-4">
              <span className="font-bold text-amber-400 block mb-1 text-[13px]">
                التفسير الميسر (آية {currentAyahIndex}):
              </span>
              {pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber)
                ?.translation || 'التفسير غير متاح حالياً.'}
            </div>
          )}
        </>
      )}

      {/* Clean Page Number Footer */}
      <div className="flex items-center justify-center gap-3 pt-1 font-arabic-title text-sm font-semibold tabular-nums select-none opacity-70">
        {showPageDivider && <span className="h-px flex-1 bg-current opacity-15" />}
        <span>{pageNum}</span>
        {showPageDivider && <span className="h-px flex-1 bg-current opacity-15" />}
      </div>
    </article>
  );
}, looksTheSame);
