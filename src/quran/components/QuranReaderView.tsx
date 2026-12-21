import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Eye,
  EyeOff,
  Volume2,
  Target,
  Bookmark,
  BookmarkPlus,
  Book,
  LayoutList,
  Award,
  SlidersHorizontal,
  FileText,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Sparkles,
  Compass,
  Settings2,
  X,
  Search,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Palette,
  ZoomIn,
  ZoomOut,
  Columns2,
  WifiOff,
  CloudDownload,
  ArrowLeftRight,
  ArrowUpDown,
} from 'lucide-react';
import { Ayah, RepeatSettings, RatingGrade, MemorizationStatus, Reciter, SheikhHalqahNote } from '../types/quran';
import { fetchSurahVerses, fetchPageVerses, findPageForAyah } from '../services/quranApi';
import { SURAHS, RECITERS } from '../services/quranData';
import { BlindModeOverlay } from './BlindModeOverlay';
import { HorizontalMushafPager } from './HorizontalMushafPager';
import { VerticalInfiniteMushaf } from './VerticalInfiniteMushaf';
import { QuranDownloadHub } from './QuranDownloadHub';
import { useTilawaReading } from '../hooks/useTilawaReading';
import { useAudioStore, type MushafExperienceMode } from '../../stores/useAudioStore';
import {
  formatTilawaErrorClass,
  isSameWord,
  isWordBeforeOrEqual,
  splitAyahWords,
  type WordRef,
} from '../../lib/tilawaRecitation';

const getSurahForPage = (page: number) => {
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

const JUZ_START_PAGES = Array.from({ length: 30 }, (_, i) => {
  const juzNum = i + 1;
  if (juzNum === 1) return { juz: 1, page: 1 };
  return { juz: juzNum, page: (juzNum - 2) * 20 + 22 };
});

// ─── Tajweed Color System ────────────────────────────────────────────────────
// Colors at the WORD level to preserve Arabic OpenType shaping.
// Each rule group maps to a color from the academic Tajweed color wheel.
// Priority: green > cyan > dark-blue > red > dark-red > orange > yellow > grey
const TAJWEED_COLORS = {
  // GREEN – غنة, إدغام بغنة, إقلاب, إخفاء شفوي/حقيقي, إدغام المتماثلين والمتقاربين
  green:    '#22c55e',
  // CYAN (Light Blue) – قلقلة
  cyan:     '#22d3ee',
  // DARK BLUE – تفخيم الراء
  darkBlue: '#3b82f6',
  // RED – مد الصلة الكبرى، مد الواجب (متصل/منفصل)، مد الفرق، مد اللازم
  red:      '#ef4444',
  // DARK RED (Maroon) – مد الطبيعي والعوض والبدل
  maroon:   '#b91c1c',
  // ORANGE – الألف الخنجرية، مد اللين والعارض للسكون
  orange:   '#f97316',
  // YELLOW – مد الصلة الصغرى
  yellow:   '#eab308',
  // GREY – إدغام المتجانسين، إدغام بدون غنة، همزة الوصل، اللام الشمسية، ألف التفريق
  grey:     '#9ca3af',
};

// Detect Tajweed features in a word using Uthmani text patterns.
// Returns the highest-priority color, or null if no feature detected.
const getTajweedColor = (word: string): string | null => {
  // GREEN: نون/ميم مشددتين (غنة), إخفاء (ن ساكنة + حروف إخفاء), إقلاب (ن + ب)
  // نّ / مّ = nun or mim with shadda
  if (/[نم]ّ/.test(word)) return TAJWEED_COLORS.green;
  // إقلاب: ن ساكنة + ب
  if (/نْ(?=\s*ب)|نً(?=\s*ب)|نٍ(?=\s*ب)/.test(word)) return TAJWEED_COLORS.green;
  // إخفاء حقيقي: letters of ikhfa after noon sakin/tanwin (approximate detection)
  if (/[نً][^\s]*[تثجدذزسشصضطظفقك]/.test(word)) return TAJWEED_COLORS.green;

  // CYAN: قلقلة – [قطبجد] with sukun
  if (/[قطبجد]ْ/.test(word)) return TAJWEED_COLORS.cyan;

  // DARK BLUE: تفخيم الراء – ر (simplified: all raa, refined versions check context)
  if (/رَ|رُ|رً|رٌ|رَّ|رُّ/.test(word)) return TAJWEED_COLORS.darkBlue;

  // RED: مد واجب متصل (mad letter + همز in same word) or مد لازم (ّ after mad)
  if (/[اوي]ء|[اوي][ٔأإ]/.test(word)) return TAJWEED_COLORS.red;
  if (/[اوي]ّ/.test(word)) return TAJWEED_COLORS.red;

  // DARK RED: مد طبيعي – simple mad letters (ا و ي) in regular context
  if (/[اوي]/.test(word) && !/[اوي]ء|[اوي][ٔأإ]|[اوي]ّ/.test(word)) {
    // Only color if it's a clear natural madd (preceded by matching short vowel)
    if (/َا|ُو|ِي/.test(word)) return TAJWEED_COLORS.maroon;
  }

  // ORANGE: الألف الخنجرية ٰ or مد اللين (واو/ياء ساكنة بعد فتح)
  if (/ٰ/.test(word)) return TAJWEED_COLORS.orange;
  if (/َو[ْ]|َي[ْ]/.test(word)) return TAJWEED_COLORS.orange;

  // YELLOW: مد الصلة الصغرى (ه ضمير mim/ha between vowels – hard to detect precisely)
  // Approximate: ه followed by vowel at word end
  if (/هِ$|هُ$|هٍ$|هٌ$/.test(word)) return TAJWEED_COLORS.yellow;

  // GREY: همزة الوصل ٱ, لام شمسية (ال + sun letters), إدغام بدون غنة
  if (/ٱ/.test(word)) return TAJWEED_COLORS.grey;
  if (/^ٱل[تثدذرزسشصضطظلن]/.test(word)) return TAJWEED_COLORS.grey;
  // إدغام بدون غنة: ن ساكنة/تنوين + ل أو ر
  if (/نْ[لر]|[ًٌٍ][لر]/.test(word)) return TAJWEED_COLORS.grey;

  return null;
};

const canConnectForward = (text: string): boolean => {
  if (!text) return false;
  // Strip all harakat, tashkeel, and small symbols
  const clean = text.replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06EC\u06ED]/g, '');
  if (!clean) return false;
  const lastChar = clean.slice(-1);
  const nonConnecting = ['ا', 'أ', 'إ', 'آ', 'د', 'ذ', 'ر', 'ز', 'و', 'ؤ', 'ة', 'ء', 'ٱ'];
  return !nonConnecting.includes(lastChar);
};

const canConnectBackward = (text: string): boolean => {
  if (!text) return false;
  const clean = text.replace(/[\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E8\u06EA-\u06EC\u06ED]/g, '');
  if (!clean) return false;
  const firstChar = clean.charAt(0);
  return firstChar !== 'ء';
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
  // Regex to split the word into segments, capturing the target letters for coloring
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

        if (color) {
          let formatted = part;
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

        let formatted = part;
        if (idx > 0 && prevPart && getPartColor(prevPart) && canConnectForward(prevPart) && canConnectBackward(part)) {
          formatted = '\u200D' + formatted;
        }
        if (nextPart && getPartColor(nextPart) && canConnectForward(part) && canConnectBackward(nextPart)) {
          formatted = formatted + '\u200D';
        }

        return <React.Fragment key={idx}>{formatted}</React.Fragment>;
      })}
      {' '}
    </span>
  );
};

const renderTajweedText = (text: string) => {
  const words = text.split(/\s+/);
  return words.map((word, idx) => renderTajweedWord(word, idx));
};

interface WirdMarker {
  surahNumber: number;
  ayahNumber: number;
  page: number;
}

interface QuranReaderViewProps {
  surahNumber: number;
  onSelectSurah: (surahNumber: number) => void;
  currentAyahIndex: number;
  onSelectAyah: (ayahNumber: number) => void;
  startAyah: number;
  endAyah: number;
  onStartAyahChange: (val: number) => void;
  onEndAyahChange: (val: number) => void;
  isAudioPlaying: boolean;
  isDelaying?: boolean;
  repeatSettings: RepeatSettings;
  onChangeRepeatSettings: (settings: RepeatSettings) => void;
  onGradeVerse?: (grade: RatingGrade) => void;
  onMarkMemorized?: (surahNumber: number, startAyah: number, endAyah: number) => void;
  getVerseMastery?: (surahNumber: number, ayahNumber: number) => { status: MemorizationStatus; masteryScore: number } | null;

  // Sync Locations & Highlights
  memorizationPage?: number;
  memorizationEndPage?: number;
  readingPage?: number;
  readingEndPage?: number;
  memorizationMarker?: WirdMarker;
  readingMarker?: WirdMarker;
  onSetMemorizationMarker?: (surahNumber: number, ayahNumber: number, page: number) => void;
  onSetReadingMarker?: (surahNumber: number, ayahNumber: number, page: number) => void;
  onSyncMemorization?: () => void;
  onSyncReading?: () => void;
  onOpenHalqahNote?: () => void;
  onBookmarkAyah?: (surahName: string, surahNumber: number, ayahNumber: number, ayahText: string) => void;

  // Audio controls & settings
  onTogglePlayPause?: () => void;
  onPauseAudio?: () => void;
  onNextAyah?: () => void;
  onPrevAyah?: () => void;
  reciter?: Reciter;
  onSelectReciter?: (reciter: Reciter) => void;
  reciterName?: string;
  sleepMinutes?: number;
  onOpenPlayerSheet?: () => void;
  onCreateHalqahNote?: (note: SheikhHalqahNote) => void;

  // Full-screen "reading/mutala'a" mode — lifted to parent so the audio player bar
  // can collapse into its small state while full-screen reading is active.
  isFullscreen?: boolean;
  onFullscreenChange?: (value: boolean) => void;
}

export const QuranReaderView: React.FC<QuranReaderViewProps> = ({
  surahNumber,
  onSelectSurah,
  currentAyahIndex,
  onSelectAyah,
  startAyah,
  endAyah,
  onStartAyahChange,
  onEndAyahChange,
  isAudioPlaying,
  isDelaying = false,
  repeatSettings,
  onChangeRepeatSettings,
  onGradeVerse,
  onMarkMemorized,
  getVerseMastery,
  memorizationPage,
  memorizationEndPage,
  readingPage,
  readingEndPage,
  memorizationMarker,
  readingMarker,
  onSetMemorizationMarker,
  onSetReadingMarker,
  onSyncMemorization,
  onSyncReading,
  onOpenHalqahNote,
  onBookmarkAyah,
  onTogglePlayPause,
  onPauseAudio,
  onNextAyah,
  onPrevAyah,
  reciter = RECITERS[0],
  onSelectReciter,
  reciterName,
  sleepMinutes = 0,
  onOpenPlayerSheet,
  onCreateHalqahNote,
  isFullscreen: isFullscreenProp,
  onFullscreenChange,
}) => {
  const [verses, setVerses] = useState<Ayah[]>([]);
  const [pageVerses, setPageVerses] = useState<Ayah[]>([]);
  const [pageLoading, setPageLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'page' | 'ayah'>(() => {
    try {
      const saved = localStorage.getItem('quran_view_mode_v1');
      if (saved === 'page' || saved === 'ayah') return saved;
    } catch {}
    return 'page';
  });

  useEffect(() => {
    try {
      localStorage.setItem('quran_view_mode_v1', viewMode);
    } catch {}
  }, [viewMode]);

  const [loading, setLoading] = useState(true);
  const [showTranslation, setShowTranslation] = useState(false);
  const [showTajweed, setShowTajweed] = useState(() => {
    try {
      return localStorage.getItem('quran_tajweed_enabled_v1') === 'true';
    } catch {
      return false;
    }
  });

  const [internalFullscreen, setInternalFullscreen] = useState(false);
  const isFullscreen = onFullscreenChange !== undefined ? !!isFullscreenProp : internalFullscreen;
  const setIsFullscreen = (v: boolean) => {
    if (onFullscreenChange) onFullscreenChange(v);
    else setInternalFullscreen(v);
  };

  const [isFsBarShrunk, setIsFsBarShrunk] = useState(false);
  const lastFsScrollRef = useRef(0);

  useEffect(() => {
    if (!isFullscreen) {
      setIsFsBarShrunk(false);
      return;
    }
    const handleScroll = (e: Event) => {
      const target = e.target as HTMLElement;
      const scrollTop = target && typeof target.scrollTop === 'number' ? target.scrollTop : (window.scrollY || 0);
      if (scrollTop <= 15) {
        setIsFsBarShrunk(false);
        lastFsScrollRef.current = scrollTop;
        return;
      }
      const diff = scrollTop - lastFsScrollRef.current;
      if (Math.abs(diff) > 6) {
        if (diff > 0) {
          setIsFsBarShrunk(true); // scrolling down -> shrink
        } else {
          setIsFsBarShrunk(false); // scrolling up -> expand
        }
        lastFsScrollRef.current = scrollTop;
      }
    };
    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', handleScroll, { capture: true });
  }, [isFullscreen]);

  const [fontSizeScale, setFontSizeScale] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('quran_font_scale_v1');
      return saved ? Math.max(0.65, Math.min(2.0, Number(saved))) : 1.0;
    } catch {
      return 1.0;
    }
  });

  const [dualPageOnDesktop, setDualPageOnDesktop] = useState<boolean>(() => {
    try {
      return localStorage.getItem('quran_dual_page_v1') === 'true';
    } catch {
      return false;
    }
  });

  const updateFontSizeScale = (delta: number) => {
    setFontSizeScale((prev) => {
      const next = Math.max(0.65, Math.min(2.0, Math.round((prev + delta) * 100) / 100));
      try {
        localStorage.setItem('quran_font_scale_v1', next.toString());
      } catch {}
      return next;
    });
  };

  const [showToolsSheet, setShowToolsSheet] = useState(false);
  const [showSurahPicker, setShowSurahPicker] = useState(false);
  const [showDownloadHub, setShowDownloadHub] = useState(false);
  const [readingFlow, setReadingFlow] = useState<'horizontal' | 'vertical'>(() => {
    try {
      const saved = localStorage.getItem('quran_reading_flow_v1');
      if (saved === 'horizontal' || saved === 'vertical') return saved;
    } catch {}
    return 'horizontal';
  });
  const [mushafTint, setMushafTint] = useState<'default' | 'parchment' | 'amoled'>(() => {
    try {
      const saved = localStorage.getItem('quran_mushaf_tint_v1');
      if (saved === 'parchment' || saved === 'amoled' || saved === 'default') return saved;
    } catch {}
    return 'default';
  });
  const [verticalJumpVersion, setVerticalJumpVersion] = useState(0);
  const [turnSignal, setTurnSignal] = useState<{ page: number; dir: 'next' | 'prev'; id: number } | null>(null);
  const turnSeqRef = useRef(0);
  const updateReadingFlow = (flow: 'horizontal' | 'vertical') => {
    setReadingFlow(flow);
    try { localStorage.setItem('quran_reading_flow_v1', flow); } catch {}
    if (flow === 'vertical') setVerticalJumpVersion((v) => v + 1);
  };
  const updateMushafTint = (tint: 'default' | 'parchment' | 'amoled') => {
    setMushafTint(tint);
    try { localStorage.setItem('quran_mushaf_tint_v1', tint); } catch {}
  };
  const triggerAnimatedPageTurn = (targetPage: number) => {
    const clamped = Math.min(604, Math.max(1, targetPage));
    if (clamped === activePage) return;
    if (readingFlow === 'horizontal' && pageLayout === 'single') {
      turnSeqRef.current += 1;
      setTurnSignal({
        page: clamped,
        dir: clamped > activePage ? 'next' : 'prev',
        id: turnSeqRef.current,
      });
    } else {
      handlePageChange(clamped);
    }
  };
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerTab, setPickerTab] = useState<'surahs' | 'juz' | 'page'>('surahs');
  const [pageInputVal, setPageInputVal] = useState('');
  const [bookmarkToast, setBookmarkToast] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const toastHideTimerRef = React.useRef<number | null>(null);

  // Ayah Action Context Menu & Tafseer Sheet
  const [ayahContextMenu, setAyahContextMenu] = useState<{
    ayah: Ayah;
    surah: { id: number; name: string };
  } | null>(null);
  const [tafseerAyah, setTafseerAyah] = useState<{
    ayah: Ayah;
    surah: { id: number; name: string };
  } | null>(null);

  // Hovered menu action for slide-to-select gesture
  const [hoveredMenuAction, setHoveredMenuAction] = useState<string | null>(null);

  // Session-only hidden ayahs (set of global verse numbers)
  const [hiddenAyahs, setHiddenAyahs] = useState<Set<number>>(new Set());
  const [isPageOffline, setIsPageOffline] = useState(false);

  // Long-press on an ayah opens the 3D action menu
  const longPressRef = React.useRef<{ ayahNumber: number; timer: number | null; triggered: boolean }>({
    ayahNumber: -1,
    timer: null,
    triggered: false,
  });
  const [pressingAyah, setPressingAyah] = useState<number | null>(null);
  const pressingTimerRef = React.useRef<number | null>(null);

  // Brief transient overlay toast
  const showBookmarkToast = (surahName: string, ayahNumber: number, customMsg?: string) => {
    setBookmarkToast(
      customMsg
        ? `${customMsg} (آية ${ayahNumber} سورة ${surahName})`
        : `أُضيفت آية ${ayahNumber} سورة ${surahName}`
    );
    setToastVisible(true);
    if (toastHideTimerRef.current != null) window.clearTimeout(toastHideTimerRef.current);
    toastHideTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
      window.setTimeout(() => setBookmarkToast(null), 250);
    }, 1200);
  };

  const openAyahContextMenu = (
    e: React.MouseEvent | React.TouchEvent | null,
    ayahNumber: number,
    surah: { name: string; id: number },
    ayahs: Ayah[]
  ) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const foundAyah = ayahs.find((a) => a.numberInSurah === ayahNumber);
    if (foundAyah) {
      setAyahContextMenu({ ayah: foundAyah, surah });
      setHoveredMenuAction(null);
    }
    cancelLongPress();
  };

  const startLongPress = (
    e: React.PointerEvent,
    ayahNumber: number,
    surah: { name: string; id: number },
    ayahs: Ayah[]
  ) => {
    // If right click mouse, handle directly via onContextMenu
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    cancelLongPress();
    setPressingAyah(ayahNumber);
    if (pressingTimerRef.current != null) window.clearTimeout(pressingTimerRef.current);
    pressingTimerRef.current = window.setTimeout(() => setPressingAyah(null), 600);
    longPressRef.current = {
      ayahNumber,
      triggered: false,
      timer: window.setTimeout(() => {
        const cur = longPressRef.current;
        if (cur && cur.ayahNumber === ayahNumber) {
          cur.triggered = true;
          openAyahContextMenu(null, ayahNumber, surah, ayahs);
        }
        setPressingAyah(null);
      }, 450),
    };
  };

  const cancelLongPress = () => {
    const cur = longPressRef.current;
    if (cur && cur.timer != null) {
      window.clearTimeout(cur.timer);
      cur.timer = null;
    }
    if (pressingTimerRef.current != null) {
      window.clearTimeout(pressingTimerRef.current);
      pressingTimerRef.current = null;
    }
    setPressingAyah(null);
  };

  const wasLongPress = (ayahNumber: number) =>
    longPressRef.current?.ayahNumber === ayahNumber && longPressRef.current?.triggered;

  const handleAyahAction = (
    action: 'hide' | 'mem_checkpoint' | 'read_checkpoint' | 'bookmark' | 'tafseer'
  ) => {
    if (!ayahContextMenu) return;
    const { ayah, surah } = ayahContextMenu;
    setAyahContextMenu(null);
    setHoveredMenuAction(null);

    switch (action) {
      case 'hide':
        setHiddenAyahs((prev) => new Set([...prev, ayah.number]));
        break;
      case 'mem_checkpoint':
        onSetMemorizationMarker?.(surah.id, ayah.numberInSurah, ayah.page || activePage);
        showBookmarkToast(surah.name, ayah.numberInSurah, 'تم تحديد علامة الحفظ');
        break;
      case 'read_checkpoint':
        onSetReadingMarker?.(surah.id, ayah.numberInSurah, ayah.page || activePage);
        showBookmarkToast(surah.name, ayah.numberInSurah, 'تم تحديد علامة القراءة');
        break;
      case 'bookmark':
        onBookmarkAyah?.(surah.name, surah.id, ayah.numberInSurah, ayah.textUthmani);
        showBookmarkToast(surah.name, ayah.numberInSurah, 'تم حفظ الآية في الملاحظات');
        break;
      case 'tafseer':
        setTafseerAyah({ ayah, surah });
        break;
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('quran_tajweed_enabled_v1', showTajweed.toString());
    } catch {}
  }, [showTajweed]);

  // Lock background scroll when modal sheets are open
  useEffect(() => {
    if (showSurahPicker || showToolsSheet) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [showSurahPicker, showToolsSheet]);

  // Directional scroll on page navigation: 'top' when moving to a later page, 'bottom' when moving back
  const pendingScrollDirRef = React.useRef<'top' | 'bottom' | null>(null);
  const fullscreenScrollRef = React.useRef<HTMLDivElement | null>(null);

  // Touch & Pinch-To-Zoom Gesture Handlers
  const touchStartXRef = React.useRef<number | null>(null);
  const touchStartYRef = React.useRef<number | null>(null);
  const touchDistRef = React.useRef<number | null>(null);
  const initialScaleRef = React.useRef<number>(fontSizeScale);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchDistRef.current = Math.hypot(dx, dy);
      initialScaleRef.current = fontSizeScale;
    } else if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchDistRef.current !== null) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const factor = currentDist / touchDistRef.current;
      const newScale = Math.min(2.0, Math.max(0.65, Number((initialScaleRef.current * factor).toFixed(2))));
      setFontSizeScale(newScale);
      try {
        localStorage.setItem('quran_font_scale_v1', newScale.toString());
      } catch {}
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      touchDistRef.current = null;
    }
    if (touchStartXRef.current !== null && e.changedTouches.length > 0 && e.touches.length === 0) {
      const touchEndX = e.changedTouches[0].clientX;
      const diffX = touchEndX - touchStartXRef.current;
      const diffY = touchStartYRef.current !== null ? Math.abs(e.changedTouches[0].clientY - touchStartYRef.current) : 0;

      if (Math.abs(diffX) > 40 && Math.abs(diffX) > diffY) {
        if (diffX > 40) {
          // Swiped Right (Left-to-Right in RTL) -> Move to Next Page
          if (activePage < 604) handlePageChange(activePage + 1);
        } else if (diffX < -40) {
          // Swiped Left (Right-to-Left in RTL) -> Move to Previous Page
          if (activePage > 1) handlePageChange(activePage - 1);
        }
      }
      touchStartXRef.current = null;
      touchStartYRef.current = null;
    }
  };

  const currentSurah = SURAHS.find((s) => s.id === surahNumber) || SURAHS[0];

  // Active Page Number (1 - 604) for Page Navigation
  const [activePage, setActivePage] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('quran_active_page_v1');
      if (saved) {
        const parsed = Number(saved);
        if (parsed >= 1 && parsed <= 604) return parsed;
      }
    } catch {}
    return memorizationPage || readingPage || currentSurah?.pageStart || 1;
  });

  // Dynamic Effective Surah resolving the actual Surah active on activePage
  const effectiveSurah = useMemo(() => {
    if (pageVerses && pageVerses.length > 0) {
      if (currentAyahIndex) {
        const activeAyah = pageVerses.find((a) => a.numberInSurah === currentAyahIndex);
        if (activeAyah) {
          const found = SURAHS.find((s) => s.id === activeAyah.surahNumber);
          if (found) return found;
        }
      }
      const newSurahAyah = pageVerses.find((a) => a.numberInSurah === 1);
      if (newSurahAyah) {
        const found = SURAHS.find((s) => s.id === newSurahAyah.surahNumber);
        if (found) return found;
      }
      const firstAyahSurah = SURAHS.find((s) => s.id === pageVerses[0].surahNumber);
      if (firstAyahSurah) return firstAyahSurah;
    }

    const startingSurah = SURAHS.find((s) => s.pageStart === activePage);
    if (startingSurah) return startingSurah;

    return getSurahForPage(activePage);
  }, [activePage, pageVerses, currentAyahIndex]);

  // Keep parent surahNumber synchronized with effectiveSurah whenever page/surah changes
  useEffect(() => {
    if (effectiveSurah.id !== surahNumber) {
      onSelectSurah(effectiveSurah.id);
    }
  }, [effectiveSurah.id, surahNumber, onSelectSurah]);

  // Auto-scroll active ayah into center view only while audio is actively playing
  // (never yank the reader down to a mid-page surah start when turning pages manually).
  useEffect(() => {
    if (!isAudioPlaying || !currentAyahIndex || pageLoading || pendingScrollDirRef.current) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`ayah-${effectiveSurah.id}-${currentAyahIndex}`) ||
                 document.getElementById(`ayah-${surahNumber}-${currentAyahIndex}`) ||
                 document.querySelector(`[data-ayah="${currentAyahIndex}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [isAudioPlaying, currentAyahIndex, activePage, pageLoading, effectiveSurah.id, surahNumber]);

  // Consume the pending page-nav scroll direction once the new page's content has rendered
  useEffect(() => {
    if (pageLoading || !pendingScrollDirRef.current) return;
    const dir = pendingScrollDirRef.current;
    pendingScrollDirRef.current = null;
    const scrollRoot = isFullscreen ? fullscreenScrollRef.current : null;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (scrollRoot) {
          scrollRoot.scrollTop = dir === 'top' ? 0 : scrollRoot.scrollHeight;
        } else {
          const top = dir === 'top' ? 0 : document.documentElement.scrollHeight;
          window.scrollTo({ top, behavior: 'auto' });
        }
      });
    });
  }, [activePage, pageLoading, isFullscreen]);

  // Page View Mode: 'single' (Classic Single Page Mushaf) vs 'all' (All Pages of Surah)
  const [pageLayout, setPageLayout] = useState<'single' | 'all'>(() => {
    try {
      const saved = localStorage.getItem('quran_page_layout_v1');
      if (saved === 'single' || saved === 'all') return saved;
    } catch {}
    return 'single';
  });

  useEffect(() => {
    try {
      localStorage.setItem('quran_active_page_v1', activePage.toString());
      localStorage.setItem('quran_page_layout_v1', pageLayout);
    } catch {}
  }, [activePage, pageLayout]);

  useEffect(() => {
    const handleActivePageSync = () => {
      try {
        const saved = localStorage.getItem('quran_active_page_v1');
        if (saved) {
          const parsed = Number(saved);
          if (parsed >= 1 && parsed <= 604) {
            setActivePage(parsed);
          }
        }
      } catch {}
    };

    window.addEventListener('quran_active_page_updated', handleActivePageSync);
    window.addEventListener('storage', handleActivePageSync);
    return () => {
      window.removeEventListener('quran_active_page_updated', handleActivePageSync);
      window.removeEventListener('storage', handleActivePageSync);
    };
  }, []);

  const handlePageChange = (newPage: number, opts?: { passive?: boolean }) => {
    const clampedPage = Math.min(604, Math.max(1, newPage));
    // Always land cleanly at the top of the newly opened page so the reader continues
    // from its first line (even if a new surah begins partway down the page).
    if (!opts?.passive) {
      pendingScrollDirRef.current = clampedPage !== activePage ? 'top' : null;
      setPageLoading(true);
      if (readingFlow === 'vertical') {
        setVerticalJumpVersion((v) => v + 1);
      }
    }
    setActivePage(clampedPage);
    const startingSurah = SURAHS.find((s) => s.pageStart === clampedPage);
    const targetSurah = startingSurah || getSurahForPage(clampedPage);
    if (targetSurah.id !== surahNumber) {
      onSelectSurah(targetSurah.id);
    }
    try {
      localStorage.setItem('quran_active_page_v1', clampedPage.toString());
      if (!opts?.passive) {
        window.dispatchEvent(new Event('quran_active_page_updated'));
      }
    } catch {}
  };

  // Auto-follow the recitation: when the sheikh's voice moves onto an ayah that
  // isn't on the page currently shown, slide to whichever adjacent page has it.
  useEffect(() => {
    if (!isAudioPlaying || pageLoading) return;
    const onCurrentPage = pageVerses.some(
      (a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber
    );
    if (onCurrentPage) return;

    let cancelled = false;
    (async () => {
      // Forward reading is the overwhelmingly common case, so try the next page
      // first; fall back to the previous page for the cumulative method's
      // backward chain-review phase.
      for (const candidate of [activePage + 1, activePage - 1]) {
        if (candidate < 1 || candidate > 604) continue;
        try {
          const candidateAyahs = await fetchPageVerses(candidate);
          if (cancelled) return;
          if (candidateAyahs.some((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber)) {
            handlePageChange(candidate);
            return;
          }
        } catch {}
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentAyahIndex, isAudioPlaying, surahNumber, activePage, pageVerses, pageLoading]);

  // Keyboard shortcut listener for Fullscreen navigation & zoom
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;

      if (isFullscreen) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setIsFullscreen(false);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (activePage > 1) handlePageChange(activePage - 1);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (activePage < 604) handlePageChange(activePage + 1);
        } else if (e.key === '+' || e.key === '=') {
          e.preventDefault();
          updateFontSizeScale(0.1);
        } else if (e.key === '-' || e.key === '_') {
          e.preventDefault();
          updateFontSizeScale(-0.1);
        }
      } else if (viewMode === 'page') {
        if (e.key === 'ArrowRight') {
          if (activePage > 1) {
            e.preventDefault();
            handlePageChange(activePage - 1);
          }
        } else if (e.key === 'ArrowLeft') {
          if (activePage < 604) {
            e.preventDefault();
            handlePageChange(activePage + 1);
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, activePage]);

  // Fetch full page verses whenever activePage changes for complete Mushaf page view
  useEffect(() => {
    let isMounted = true;
    setPageLoading(true);
    setIsPageOffline(false);
    fetchPageVerses(activePage)
      .then((data) => {
        if (isMounted) {
          setPageVerses(data);
          setIsPageOffline(false);
          setPageLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          if (String(err?.message).includes('quran_offline')) {
            setIsPageOffline(true);
          }
          setPageLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [activePage]);

  // Fetch surah verses for Ayah view mode
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetchSurahVerses(surahNumber)
      .then((data) => {
        if (isMounted) {
          setVerses(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error(err);
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [surahNumber]);

  // Group verses by page for Pages View in 'all' pages layout
  const versesByPage = useMemo(() => {
    const map = new Map<number, Ayah[]>();
    verses.forEach((v) => {
      const p = v.page;
      if (!map.has(p)) {
        map.set(p, []);
      }
      map.get(p)!.push(v);
    });
    return map;
  }, [verses]);

  const currentJuzNumber = useMemo(() => {
    return JUZ_START_PAGES.reduce((acc, curr) => (activePage >= curr.page ? curr.juz : acc), 1);
  }, [activePage]);

  const filteredSurahs = useMemo(() => {
    if (!pickerSearch.trim()) return SURAHS;
    const q = pickerSearch.trim().toLowerCase();
    return SURAHS.filter(
      (s) =>
        s.name.includes(q) ||
        s.transliteration.toLowerCase().includes(q) ||
        s.id.toString() === q
    );
  }, [pickerSearch]);

  // Two-mode Mushaf switcher: Reading (live voice tracking) vs Listening (audio recitation)
  const [mushafMode, setMushafMode] = useState<MushafExperienceMode>(() => {
    try {
      const saved = localStorage.getItem('sakina_mushaf_mode_v1');
      if (saved === 'reading' || saved === 'listening') return saved;
    } catch {}
    return 'reading';
  });
  const [voiceNoteSaved, setVoiceNoteSaved] = useState(false);

  const pageVersesRef = useRef<Ayah[]>(pageVerses);
  pageVersesRef.current = pageVerses;
  const activePageRef = useRef<number>(activePage);
  activePageRef.current = activePage;
  const pendingJumpRef = useRef<string | null>(null);
  const lastScrolledWordRef = useRef<string | null>(null);

  const tilawa = useTilawaReading({
    surahNumber,
    startAyah,
    endAyah,
    onWordDetected: (word: WordRef) => {
      // Sync selected surah if reader jumped to another surah in free recitation
      if (word.surah !== surahNumber) {
        onSelectSurah(word.surah);
      }

      // Auto-locate & auto-turn page whenever the recited ayah is not on the visible Mushaf page
      const onCurrentPage = pageVersesRef.current.some(
        (a) => a.surahNumber === word.surah && a.numberInSurah === word.ayah,
      );
      if (!onCurrentPage) {
        const jumpKey = `${word.surah}:${word.ayah}`;
        if (pendingJumpRef.current !== jumpKey) {
          pendingJumpRef.current = jumpKey;
          void findPageForAyah(word.surah, word.ayah).then((targetPage) => {
            if (targetPage && targetPage !== activePageRef.current) {
              handlePageChange(targetPage);
            }
          });
        }
      } else {
        pendingJumpRef.current = null;
      }
    },
  });

  // Smoothly keep the active spoken word centered in view without jitter
  useEffect(() => {
    if (!tilawa.currentWord || tilawa.status !== 'listening') return;
    const key = `${tilawa.currentWord.surah}-${tilawa.currentWord.ayah}-${tilawa.currentWord.word}`;
    if (lastScrolledWordRef.current === key) return;
    const elId = isFullscreen ? `fs-qalam-word-${key}` : `qalam-word-${key}`;
    const el = document.getElementById(elId);
    if (el) {
      lastScrolledWordRef.current = key;
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
  }, [tilawa.currentWord, tilawa.status, pageVerses, isFullscreen]);

  const handleMushafModeChange = (next: MushafExperienceMode) => {
    setMushafMode(next);
    try {
      localStorage.setItem('sakina_mushaf_mode_v1', next);
    } catch {}
    if (next === 'listening' && tilawa.status !== 'idle') {
      void tilawa.stop();
    } else if (next === 'reading' && isAudioPlaying) {
      onPauseAudio?.();
    }
  };

  const handleStartVoice = () => {
    setVoiceNoteSaved(false);
    if (isAudioPlaying) onPauseAudio?.();
    void tilawa.start();
  };

  const findWordText = (loc: WordRef): string | null => {
    const ayah =
      pageVerses.find((v) => v.surahNumber === loc.surah && v.numberInSurah === loc.ayah) ??
      verses.find((v) => v.surahNumber === loc.surah && v.numberInSurah === loc.ayah);
    if (!ayah) return null;
    return splitAyahWords(ayah.textUthmani).find((t) => t.index === loc.word)?.text ?? null;
  };

  const handleSaveVoiceNote = () => {
    if (!onCreateHalqahNote) return;
    const confirmedOnly = tilawa.mistakes.filter((m) => m.state === 'confirmed');
    const rating: SheikhHalqahNote['rating'] =
      confirmedOnly.length === 0
        ? 'mumtaz'
        : confirmedOnly.length <= 2
          ? 'jayyid_jiddan'
          : confirmedOnly.length <= 5
            ? 'jayyid'
            : 'yahatadj_tathbeet';
    const lines =
      confirmedOnly.length === 0
        ? 'تلاوة متقنة بدون أخطاء عبر التتبع الصوتي المباشر.'
        : confirmedOnly
            .map((m) => {
              const wordText = findWordText(m.location);
              return `- آية ${m.location.ayah}${wordText ? ` («${wordText}»)` : ''}: ${formatTilawaErrorClass(m.errorClass)}`;
            })
            .join('\n');

    onCreateHalqahNote({
      id: `tilawa-${Date.now()}`,
      surahName: effectiveSurah.name,
      ayahRange:
        tilawa.scope === 'memorization'
          ? `${startAyah} - ${endAyah}`
          : tilawa.currentWord
            ? `${tilawa.currentWord.ayah}`
            : '1',
      date: new Date().toISOString(),
      rating,
      mistakesNote: lines,
    });
    setVoiceNoteSaved(true);
  };

  const isVoiceWordTrackingActive =
    mushafMode === 'reading' &&
    (tilawa.status === 'listening' || tilawa.currentWord !== null || tilawa.wordStyle === 'veil');

  // Sync Reading/Listening mode and Tilawa voice controls with the unified bottom controller bar
  const registerQuranVoice = useAudioStore((s) => s.registerQuranVoice);
  const unregisterQuranVoice = useAudioStore((s) => s.unregisterQuranVoice);

  const voiceCallbacksRef = useRef({
    handleMushafModeChange,
    handleStartVoice,
    handleSaveVoiceNote,
    findWordText,
    stop: tilawa.stop,
    reset: tilawa.reset,
    clearCache: tilawa.clearCache,
    setScope: tilawa.setScope,
    setWordStyle: tilawa.setWordStyle,
    setTier: tilawa.setTier,
  });
  voiceCallbacksRef.current = {
    handleMushafModeChange,
    handleStartVoice,
    handleSaveVoiceNote,
    findWordText,
    stop: tilawa.stop,
    reset: tilawa.reset,
    clearCache: tilawa.clearCache,
    setScope: tilawa.setScope,
    setWordStyle: tilawa.setWordStyle,
    setTier: tilawa.setTier,
  };

  useEffect(() => {
    registerQuranVoice({
      mode: mushafMode,
      onModeChange: (next) => voiceCallbacksRef.current.handleMushafModeChange(next),
      scope: tilawa.scope,
      onScopeChange: (s) => voiceCallbacksRef.current.setScope(s),
      wordStyle: tilawa.wordStyle,
      onWordStyleChange: (w) => voiceCallbacksRef.current.setWordStyle(w),
      tier: tilawa.tier,
      onTierChange: (t) => voiceCallbacksRef.current.setTier(t),
      cacheInfo: tilawa.cacheInfo,
      modelInfo: tilawa.modelInfo,
      status: tilawa.status,
      progress: tilawa.progress,
      trackerState: tilawa.trackerState,
      currentWord: tilawa.currentWord,
      mistakes: tilawa.mistakes,
      meterPercent: tilawa.meterPercent,
      errorMsg: tilawa.errorMsg,
      onStartVoice: () => voiceCallbacksRef.current.handleStartVoice(),
      onStopVoice: () => void voiceCallbacksRef.current.stop(),
      onResetVoice: () => {
        setVoiceNoteSaved(false);
        voiceCallbacksRef.current.reset();
      },
      onClearCache: () => void voiceCallbacksRef.current.clearCache(),
      onSaveMistakesNote: onCreateHalqahNote ? () => voiceCallbacksRef.current.handleSaveVoiceNote() : undefined,
      noteSaved: voiceNoteSaved,
      findWordText: (loc) => voiceCallbacksRef.current.findWordText(loc),
    });
  }, [
    registerQuranVoice,
    mushafMode,
    tilawa.scope,
    tilawa.wordStyle,
    tilawa.tier,
    tilawa.cacheInfo,
    tilawa.modelInfo,
    tilawa.status,
    tilawa.progress,
    tilawa.trackerState,
    tilawa.currentWord,
    tilawa.mistakes,
    tilawa.meterPercent,
    tilawa.errorMsg,
    voiceNoteSaved,
    onCreateHalqahNote,
  ]);

  useEffect(() => {
    return () => {
      unregisterQuranVoice();
    };
  }, [unregisterQuranVoice]);

  const renderVoiceTrackedAyah = (ayah: Ayah, prefix: 'qalam-word' | 'fs-qalam-word') => {
    const tokens = splitAyahWords(ayah.textUthmani);
    return tokens.map((tok) => {
      const ref: WordRef = {
        surah: ayah.surahNumber,
        ayah: ayah.numberInSurah,
        word: tok.index,
      };
      const key = `${ref.surah}:${ref.ayah}:${ref.word}`;
      const domId = `${prefix}-${ref.surah}-${ref.ayah}-${ref.word}`;
      const mistake = tilawa.mistakeByWordKey.get(key);
      const isCurrent = isSameWord(ref, tilawa.currentWord);
      const isRecited =
        tilawa.furthestWord !== null &&
        tilawa.furthestWord.surah === ref.surah &&
        isWordBeforeOrEqual(ref, tilawa.furthestWord);
      const isPeeked = tilawa.peekedWords.has(key);

      let stateClass = '';
      let isVeiled = false;

      if (mistake?.state === 'confirmed') {
        stateClass = 'qalam-word-mistake-confirmed';
      } else if (mistake?.state === 'suspected') {
        stateClass = 'qalam-word-mistake-suspected';
      } else if (mistake?.state === 'resolved') {
        stateClass = 'qalam-word-mistake-resolved';
      } else if (tilawa.wordStyle === 'veil') {
        if (isCurrent) {
          stateClass = 'qalam-word-active qalam-word-revealed';
        } else if (isRecited) {
          stateClass = 'qalam-word-revealed';
        } else if (isPeeked) {
          stateClass = 'qalam-word-peeked';
        } else {
          stateClass = 'qalam-word-veiled';
          isVeiled = true;
        }
      } else {
        // Qalam Ink-Flow style
        if (isCurrent) {
          stateClass = 'qalam-word-active';
        } else if (isRecited) {
          stateClass = 'qalam-word-recited';
        } else if (tilawa.status === 'listening' || tilawa.currentWord !== null) {
          stateClass = 'qalam-word-upcoming';
        }
      }

      return (
        <React.Fragment key={key}>
          <span
            id={domId}
            onClick={(e) => {
              if (!isVeiled) return;
              e.stopPropagation();
              tilawa.peekWord(key);
            }}
            title={isVeiled ? 'اضغط لإظهار الكلمة' : undefined}
            className={`qalam-word ${stateClass}`}
          >
            {tok.text}
          </span>{' '}
        </React.Fragment>
      );
    });
  };

  return (
    <div dir="rtl" className="mt-1 sm:mt-2 space-y-3 font-arabic-body text-right">
      {/* Persistent side-edge page navigation — shown in horizontal single-page mode */}
      {viewMode === 'page' && readingFlow === 'horizontal' && !isFullscreen && (
        <>
          <button
            type="button"
            disabled={activePage <= 1}
            onClick={() => activePage > 1 && triggerAnimatedPageTurn(activePage - 1)}
            aria-label="الصفحة السابقة"
            title="الصفحة السابقة"
            className="fixed right-0 md:right-3 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center w-7 h-14 md:size-11 rounded-l-xl md:rounded-full bg-card/90 border border-r-0 md:border-r border-border text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-95 transition-[transform,color,background-color,opacity] cursor-pointer disabled:opacity-25 disabled:pointer-events-none"
          >
            <ChevronRight className="size-4 md:size-5" />
          </button>
          <button
            type="button"
            disabled={activePage >= 604}
            onClick={() => activePage < 604 && triggerAnimatedPageTurn(activePage + 1)}
            aria-label="الصفحة التالية"
            title="الصفحة التالية"
            className="fixed left-0 md:left-3 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center w-7 h-14 md:size-11 rounded-r-xl md:rounded-full bg-card/90 border border-l-0 md:border-l border-border text-muted-foreground hover:text-foreground hover:bg-secondary active:scale-95 transition-[transform,color,background-color,opacity] cursor-pointer disabled:opacity-25 disabled:pointer-events-none"
          >
            <ChevronLeft className="size-4 md:size-5" />
          </button>
        </>
      )}

      {/* 1. Reader bar — one clear row: where am I, how do I view, more options */}
      <div className="flex items-center gap-1.5 sm:gap-2 font-arabic-title">
        <button
          type="button"
          onClick={() => setShowSurahPicker(true)}
          className="flex h-11 min-w-0 flex-1 items-center gap-1.5 sm:gap-2 rounded-full bg-secondary px-3 sm:px-4 text-[13px] sm:text-sm font-bold text-foreground transition-colors hover:bg-secondary/70 active:scale-[0.99] cursor-pointer"
          title={`فهرس القرآن - سورة ${effectiveSurah.name} (ص ${activePage})`}
        >
          <Book className="size-4 shrink-0 text-primary" strokeWidth={2} />
          <span className="truncate">سورة {effectiveSurah.name}</span>
          <span className="shrink-0 text-muted-foreground font-semibold tabular-nums text-xs sm:text-sm">· ص {activePage}</span>
          <ChevronDown className="mr-auto size-4 shrink-0 text-muted-foreground" />
        </button>

        <div role="tablist" className="flex h-11 shrink-0 items-center rounded-full bg-secondary p-1 text-xs sm:text-[13px] font-bold">
          {([
            { id: 'page' as const, label: 'المصحف', Icon: Book },
            { id: 'ayah' as const, label: 'الآيات', Icon: LayoutList },
          ]).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={viewMode === id}
              onClick={() => setViewMode(id)}
              className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 sm:px-4 transition-colors duration-200 cursor-pointer ${
                viewMode === id ? 'bg-card text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="hidden size-3.5 shrink-0 sm:block" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowToolsSheet(true)}
          aria-label="خيارات القراءة والتكرار"
          className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground transition-colors hover:text-foreground active:scale-95 cursor-pointer"
          title="خيارات وإعدادات القراءة والتكرار"
        >
          <Settings2 className="size-[18px]" />
        </button>
      </div>

      {/* 2. Quick toggles and place-markers — one calm scrolling strip */}
      <div className="no-scrollbar -mx-2 flex items-center gap-2 overflow-x-auto px-2 py-0.5 font-arabic-title text-[13px] font-bold sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {viewMode === 'page' && (
          <button
            type="button"
            onClick={() => updateReadingFlow(readingFlow === 'horizontal' ? 'vertical' : 'horizontal')}
            title={readingFlow === 'horizontal' ? 'التبديل إلى التمرير العمودي المستمر' : 'التبديل إلى تقليب الصفحات الأفقي'}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-[var(--md-sys-color-on-secondary-container)] transition-colors active:scale-95 cursor-pointer"
          >
            {readingFlow === 'horizontal' ? (
              <>
                <ArrowLeftRight className="size-3.5 shrink-0" />
                <span>أفقي (صفحات)</span>
              </>
            ) : (
              <>
                <ArrowUpDown className="size-3.5 shrink-0" />
                <span>عمودي مستمر</span>
              </>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowDownloadHub(true)}
          title="تنزيلات القرآن والتلاوات بدون إنترنت"
          className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-3.5 text-foreground hover:bg-[var(--md-sys-color-secondary-container)] transition-colors active:scale-95 cursor-pointer"
        >
          <CloudDownload className="size-3.5 shrink-0 text-primary" />
          <span>التنزيلات</span>
        </button>
        {([
          { on: showTajweed, set: () => setShowTajweed(!showTajweed), Icon: Palette, label: 'التجويد', title: 'تلوين أحرف التجويد' },
          { on: showTranslation, set: () => setShowTranslation(!showTranslation), Icon: BookOpen, label: 'التفسير', title: 'عرض التفسير الميسر' },
          { on: isFullscreen, set: () => setIsFullscreen(!isFullscreen), Icon: isFullscreen ? Minimize2 : Maximize2, label: 'ملء الشاشة', title: isFullscreen ? 'إلغاء وضع ملء الشاشة' : 'وضع ملء الشاشة والمطالعة' },
        ]).map(({ on, set, Icon, label, title }) => (
          <button
            key={label}
            type="button"
            onClick={set}
            aria-pressed={on}
            title={title}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 transition-colors duration-200 cursor-pointer ${
              on ? 'bg-primary/15 text-primary' : 'bg-secondary text-muted-foreground hover:text-foreground'
            }`}
          >
            <Icon className="size-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}

        <span className="w-3 shrink-0" aria-hidden />

        <button
          type="button"
          onClick={onSyncMemorization}
          className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500/12 px-3.5 text-amber-400 transition-colors hover:bg-amber-500/20 active:scale-95 cursor-pointer"
          title={`الانتقال إلى موضع الحفظ (ص ${memorizationPage})`}
        >
          <Target className="size-3.5 shrink-0" />
          <span>الحفظ · ص {memorizationPage}</span>
        </button>

        <button
          type="button"
          onClick={onSyncReading}
          className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary/12 px-3.5 text-primary transition-colors hover:bg-primary/20 active:scale-95 cursor-pointer"
          title={`الانتقال إلى موضع التلاوة (ص ${readingPage})`}
        >
          <Bookmark className="size-3.5 shrink-0" />
          <span>التلاوة · ص {readingPage}</span>
        </button>

        {onOpenHalqahNote && (
          <button
            type="button"
            onClick={onOpenHalqahNote}
            className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-secondary px-3.5 text-muted-foreground transition-colors hover:text-foreground active:scale-95 cursor-pointer"
            title="تدوين ملاحظة وتسميع الحلقة"
          >
            <FileText className="size-3.5 shrink-0" />
            <span>ملاحظة الحلقة</span>
          </button>
        )}
      </div>

      {/* Bookmark Added Toast Notification (brief transient overlay) */}
      {bookmarkToast && (
        <div className="pointer-events-none fixed inset-0 z-[300] flex items-start justify-center pt-16">
          <div
            className={`flex items-center gap-1.5 rounded-full bg-emerald-600/95 text-white font-bold text-xs px-3.5 py-2   transition duration-200 ease-out ${
              toastVisible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-1 scale-95'
            }`}
          >
            <BookmarkPlus className="size-3.5 shrink-0 text-white" />
            <span>{bookmarkToast}</span>
          </div>
        </div>
      )}

      {/* 3. iOS NATIVE SURAH & JUZ PICKER MODAL/SHEET (Portaled to Body with z-[10001]) */}
      {showSurahPicker &&
        createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 transition-opacity animate-in fade-in duration-300"
            onClick={() => setShowSurahPicker(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-lg bg-popover rounded-t-[2.2rem] sm:rounded-3xl p-4 sm:p-6 space-y-3.5 animate-in slide-in-from-bottom-8 duration-300 ease-out font-arabic-title h-[88vh] sm:h-[82vh] flex flex-col overscroll-contain text-right pb-safe transition"
              style={{
                bottom: 'var(--keyboard-height, 0px)',
                maxHeight: 'calc(90dvh - var(--keyboard-height, 0px))',
              }}
              dir="rtl"
            >
              {/* iOS Drag Handle */}
              <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto -mt-1 shrink-0" />

              {/* Modal Header */}
              <div className="flex items-center justify-between pb-2.5 shrink-0">
                <div className="flex items-center gap-2.5 me-px">
                  <Book className="size-4 text-emerald-400 translate-x-0.5" />
                  <h3 className="text-sm font-bold text-foreground leading-tight">فهرس القرآن الكريم</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSurahPicker(false)}
                  className="h-7 w-7 rounded-full bg-secondary hover:bg-secondary/80 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              {/* Picker Segmented Tabs: [ السور | الأجزاء | الصفحة ] */}
              <div className="grid grid-cols-3 gap-1 bg-secondary/60 p-1 rounded-xl text-xs font-bold shrink-0">
                <button
                  type="button"
                  onClick={() => setPickerTab('surahs')}
                  className={`py-1.5 rounded-lg transition cursor-pointer ${
                    pickerTab === 'surahs' ? 'bg-card text-emerald-400 ' : 'text-muted-foreground'
                  }`}
                >
                  السور (١١٤)
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('juz')}
                  className={`py-1.5 rounded-lg transition cursor-pointer ${
                    pickerTab === 'juz' ? 'bg-card text-emerald-400 ' : 'text-muted-foreground'
                  }`}
                >
                  الأجزاء (٣٠)
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTab('page')}
                  className={`py-1.5 rounded-lg transition cursor-pointer ${
                    pickerTab === 'page' ? 'bg-card text-emerald-400 ' : 'text-muted-foreground'
                  }`}
                >
                  رقم الصفحة
                </button>
              </div>

              {/* Tab 1: Surahs List */}
              {pickerTab === 'surahs' && (
                <div className="space-y-3 flex-1 overflow-hidden flex flex-col min-h-0">
                  <div className="relative shrink-0">
                    <Search className="size-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder="ابحث عن اسم السورة..."
                      className="w-full pr-9 pl-3 py-2 bg-secondary/40 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 font-arabic-body"
                      autoFocus
                    />
                  </div>

                  <div className="overflow-y-auto overscroll-contain space-y-1 pr-1 flex-1 min-h-0 pb-16 touch-pan-y">
                    {filteredSurahs.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => {
                          onSelectSurah(s.id);
                          handlePageChange(s.pageStart);
                          setShowSurahPicker(false);
                        }}
                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer text-xs ${
                          s.id === effectiveSurah.id
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-bold'
                            : 'bg-secondary/20 border-border hover:bg-secondary/50 text-foreground'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-6 h-6 rounded-lg bg-secondary flex items-center justify-center tabular-nums text-xs font-bold">
                            {s.id}
                          </span>
                          <span>سورة {s.name}</span>
                          <span className="text-xs text-muted-foreground">({s.type === 'Meccan' ? 'مكية' : 'مدنية'})</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                          <span>{s.versesCount} آيات</span>
                          <span className="text-emerald-400 font-bold">ص {s.pageStart}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tab 2: Juz List */}
              {pickerTab === 'juz' && (
                <div className="overflow-y-auto overscroll-contain space-y-1.5 pr-1 flex-1 min-h-0 pb-16 touch-pan-y">
                  {JUZ_START_PAGES.map((j) => (
                    <button
                      key={j.juz}
                      type="button"
                      onClick={() => {
                        handlePageChange(j.page);
                        setShowSurahPicker(false);
                      }}
                      className={`w-full p-3 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer text-xs ${
                        j.juz === currentJuzNumber
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 font-bold'
                          : 'bg-secondary/20 border-border hover:bg-secondary/50 text-foreground'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-secondary flex items-center justify-center tabular-nums text-xs font-bold">
                          {j.juz}
                        </span>
                        <span>الجزء {j.juz}</span>
                      </div>
                      <span className="text-emerald-400 tabular-nums font-bold">ص {j.page}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Tab 3: Direct Page Jump */}
              {pickerTab === 'page' && (
                <div className="space-y-4 py-4">
                  <div className="p-3 rounded-2xl bg-secondary/50 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium">الصفحة الحالية المعروضة:</span>
                    <span className="font-extrabold text-emerald-400 tabular-nums">صفحة {activePage} (سورة {effectiveSurah.name})</span>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold text-muted-foreground block">
                      أدخل رقم الصفحة (من 1 إلى 604):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={604}
                      value={pageInputVal}
                      onChange={(e) => setPageInputVal(e.target.value)}
                      placeholder={`الحالية: ${activePage}`}
                      className="w-full p-3 bg-secondary/40 rounded-xl text-center tabular-nums text-lg font-bold focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      autoFocus
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const p = Number(pageInputVal);
                      if (p >= 1 && p <= 604) {
                        handlePageChange(p);
                        setShowSurahPicker(false);
                      }
                    }}
                    disabled={!pageInputVal || Number(pageInputVal) < 1 || Number(pageInputVal) > 604}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition disabled:opacity-40 cursor-pointer"
                  >
                    الانتقال إلى الصفحة
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* 4. iOS NATIVE READING SETTINGS & TOOLS MODAL/SHEET (Portaled to Body with z-[10001]) */}
      {showToolsSheet &&
        createPortal(
          <div
            className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 animate-in fade-in duration-200"
            onClick={() => setShowToolsSheet(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-popover rounded-t-[2.2rem] sm:rounded-3xl p-5 space-y-4 animate-in slide-in-from-bottom-6 duration-200 font-arabic-title max-h-[85vh] flex flex-col overscroll-contain text-right pb-safe transition"
              style={{
                bottom: 'var(--keyboard-height, 0px)',
                maxHeight: 'calc(90dvh - var(--keyboard-height, 0px))',
              }}
              dir="rtl"
            >
              {/* iOS Drag Handle */}
              <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto -mt-2 shrink-0" />

              <div className="flex items-center justify-between pb-3">
                <div className="flex items-center gap-2">
                  <Settings2 className="size-4 text-emerald-400" />
                  <h3 className="text-sm font-bold text-foreground">إعدادات وخيارات القراءة</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowToolsSheet(false)}
                  className="h-7 w-7 rounded-full bg-secondary hover:bg-secondary/80 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              {/* Reading Flow: Horizontal Page Flip vs Vertical Infinite Scroll */}
              {viewMode === 'page' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground block">حركة وتقليب الصفحات:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateReadingFlow('horizontal')}
                      className={`py-2.5 rounded-2xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        readingFlow === 'horizontal'
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                          : 'bg-secondary text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <ArrowLeftRight className="size-3.5" />
                      <span>أفقي (مثل الكتاب)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateReadingFlow('vertical')}
                      className={`py-2.5 rounded-2xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                        readingFlow === 'vertical'
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                          : 'bg-secondary text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <ArrowUpDown className="size-3.5" />
                      <span>عمودي مستمر</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Mushaf Paper Tint */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground block">خلفية ورق المصحف:</label>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { id: 'default' as const, label: 'تلقائي' },
                    { id: 'parchment' as const, label: 'ورق دافئ' },
                    { id: 'amoled' as const, label: 'ليلي عميق' },
                  ]).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateMushafTint(t.id)}
                      className={`py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
                        mushafTint === t.id
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                          : 'bg-secondary text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Page Display Layout Mode */}
              {viewMode === 'page' && readingFlow === 'horizontal' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-muted-foreground block">نمط عرض الصفحات:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPageLayout('single')}
                      className={`py-2 rounded-xl text-xs font-bold transition border ${
                        pageLayout === 'single'
                          ? 'bg-emerald-600 text-white border-emerald-500 '
                          : 'bg-secondary/40 text-muted-foreground border-border hover:bg-secondary'
                      }`}
                    >
                      صفحة واحدة بالمصحف
                    </button>
                    <button
                      type="button"
                      onClick={() => setPageLayout('all')}
                      className={`py-2 rounded-xl text-xs font-bold transition border ${
                        pageLayout === 'all'
                          ? 'bg-emerald-600 text-white border-emerald-500 '
                          : 'bg-secondary/40 text-muted-foreground border-border hover:bg-secondary'
                      }`}
                    >
                      جميع صفحات السورة
                    </button>
                  </div>
                </div>
              )}

              {/* Repeat Range Controls */}
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground flex items-center gap-1.5">
                    <SlidersHorizontal className="size-3.5 text-emerald-400" />
                    <span>تحديد نطاق التكرار:</span>
                  </label>
                  <span className="text-xs text-emerald-400 font-bold">
                    من آية {startAyah} إلى {endAyah}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">من الآية:</span>
                    <select
                      value={startAyah}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        onStartAyahChange(val);
                        if (val > endAyah) onEndAyahChange(val);
                      }}
                      className="w-full h-9 bg-secondary text-xs font-bold rounded-xl px-2.5"
                    >
                      {verses.map((a) => (
                        <option key={`start-${a.number}`} value={a.numberInSurah}>
                          الآية {a.numberInSurah}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs text-muted-foreground">إلى الآية:</span>
                    <select
                      value={endAyah}
                      onChange={(e) => onEndAyahChange(Number(e.target.value))}
                      className="w-full h-9 bg-secondary text-xs font-bold rounded-xl px-2.5"
                    >
                      {verses.map((a) => (
                        <option
                          key={`end-${a.number}`}
                          value={a.numberInSurah}
                          disabled={a.numberInSurah < startAyah}
                        >
                          الآية {a.numberInSurah}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Blind Mode Quick Toggle */}
              <div className="pt-2 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-foreground block">اختبار الحفظ (تغطية الآيات)</span>
                  <span className="text-xs text-muted-foreground">إخفاء الكلمات لإتاحة التسميع الذاتي</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeRepeatSettings({ ...repeatSettings, blindMode: !repeatSettings.blindMode })
                  }
                  className={`h-8 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    repeatSettings.blindMode
                      ? 'bg-primary text-primary-foreground border-primary '
                      : 'bg-secondary text-muted-foreground border-border'
                  }`}
                >
                  {repeatSettings.blindMode ? 'مُفعَّل' : 'مُعطَّل'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowToolsSheet(false)}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs active:scale-95 transition cursor-pointer"
              >
                تم
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* 5. MAIN QURAN READING CANVAS */}
      {viewMode === 'page' ? (
        <div className="space-y-4">
          {(() => {
            let pagesToRender: [number, Ayah[]][] = [];

            if (pageLayout === 'single') {
              pagesToRender = [[activePage, pageVerses]];
            } else {
              pagesToRender = Array.from(versesByPage.entries()).sort(([a], [b]) => a - b);
            }

            if (pageLayout === 'single' && (pageLoading || pageVerses.length === 0)) {
              if (isPageOffline && pageVerses.length === 0) {
                return (
                  <div className="p-10 text-center rounded-3xl space-y-3 bg-card/60 font-arabic-body">
                    <div className="size-14 rounded-full bg-secondary flex items-center justify-center text-muted-foreground mx-auto">
                      <WifiOff className="size-6" />
                    </div>
                    <h3 className="text-sm font-bold text-foreground font-arabic-title">
                      هذه الصفحة لم تُحمَّل بعد بدون إنترنت
                    </h3>
                    <p className="text-xs text-muted-foreground max-w-xs mx-auto leading-relaxed">
                      افتح هذه الصفحة (صفحة {activePage}) مرة واحدة عند توفر اتصال بالإنترنت لتحميلها وحفظها للاستخدام أوفلاين.
                    </p>
                  </div>
                );
              }
              return (
                <div className="p-8 text-center text-xs font-bold text-muted-foreground rounded-3xl space-y-3 bg-card/60">
                  <p className="text-sm">جاري تحميل آيات صفحة {activePage}...</p>
                </div>
              );
            }

            if (pagesToRender.length === 0) {
              return (
                <div className="p-8 text-center text-xs font-bold text-muted-foreground rounded-3xl space-y-3 bg-card/60">
                  <p className="text-sm">جاري تحميل آيات سورة {effectiveSurah.name}...</p>
                  <button
                    type="button"
                    onClick={() => handlePageChange(effectiveSurah.pageStart)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer transition"
                  >
                    الانتقال لبداية سورة {effectiveSurah.name} (ص {effectiveSurah.pageStart})
                  </button>
                </div>
              );
            }

            return (
              <>
                {/* Standard Inline Page View (When not in fullscreen) */}
                {!isFullscreen && pageLayout === 'single' && readingFlow === 'horizontal' && (
                  <HorizontalMushafPager
                    activePage={activePage}
                    activePageAyahs={pageVerses}
                    onPageChange={handlePageChange}
                    onPinchZoom={(nextScale) => {
                      setFontSizeScale(nextScale);
                      try { localStorage.setItem('quran_font_scale_v1', nextScale.toString()); } catch {}
                    }}
                    baseScale={fontSizeScale}
                    turnSignal={turnSignal}
                    surahNumber={surahNumber}
                    effectiveSurahId={effectiveSurah.id}
                    currentAyahIndex={currentAyahIndex}
                    endAyah={endAyah}
                    isAudioPlaying={isAudioPlaying}
                    isDelaying={isDelaying}
                    repeatSettings={repeatSettings}
                    showTajweed={showTajweed}
                    showTranslation={showTranslation}
                    isVoiceWordTrackingActive={isVoiceWordTrackingActive}
                    renderVoiceTrackedAyah={renderVoiceTrackedAyah}
                    hiddenAyahs={hiddenAyahs}
                    onRevealHiddenAyah={(globalNum) =>
                      setHiddenAyahs((prev) => {
                        const next = new Set(prev);
                        next.delete(globalNum);
                        return next;
                      })
                    }
                    pressingAyah={pressingAyah}
                    memorizationMarker={memorizationMarker}
                    readingMarker={readingMarker}
                    getVerseMastery={getVerseMastery}
                    onSelectSurah={onSelectSurah}
                    onSelectAyah={onSelectAyah}
                    wasLongPress={wasLongPress}
                    startLongPress={startLongPress}
                    cancelLongPress={cancelLongPress}
                    openAyahContextMenu={openAyahContextMenu}
                    onBookmarkAyah={onBookmarkAyah}
                    onSetMemorizationMarker={onSetMemorizationMarker}
                    onSetReadingMarker={onSetReadingMarker}
                    onMarkMemorized={onMarkMemorized}
                    onShowToast={showBookmarkToast}
                    onDoubleClick={() => setIsFullscreen(true)}
                    fontSizeScale={fontSizeScale}
                    mushafTint={mushafTint}
                  />
                )}

                {!isFullscreen && readingFlow === 'vertical' && (
                  <VerticalInfiniteMushaf
                    activePage={activePage}
                    jumpVersion={verticalJumpVersion}
                    onActivePageVisible={(p) => handlePageChange(p, { passive: true })}
                    surahNumber={surahNumber}
                    effectiveSurahId={effectiveSurah.id}
                    currentAyahIndex={currentAyahIndex}
                    endAyah={endAyah}
                    isAudioPlaying={isAudioPlaying}
                    isDelaying={isDelaying}
                    repeatSettings={repeatSettings}
                    showTajweed={showTajweed}
                    showTranslation={showTranslation}
                    isVoiceWordTrackingActive={isVoiceWordTrackingActive}
                    renderVoiceTrackedAyah={renderVoiceTrackedAyah}
                    hiddenAyahs={hiddenAyahs}
                    onRevealHiddenAyah={(globalNum) =>
                      setHiddenAyahs((prev) => {
                        const next = new Set(prev);
                        next.delete(globalNum);
                        return next;
                      })
                    }
                    pressingAyah={pressingAyah}
                    memorizationMarker={memorizationMarker}
                    readingMarker={readingMarker}
                    getVerseMastery={getVerseMastery}
                    onSelectSurah={onSelectSurah}
                    onSelectAyah={onSelectAyah}
                    wasLongPress={wasLongPress}
                    startLongPress={startLongPress}
                    cancelLongPress={cancelLongPress}
                    openAyahContextMenu={openAyahContextMenu}
                    onBookmarkAyah={onBookmarkAyah}
                    onSetMemorizationMarker={onSetMemorizationMarker}
                    onSetReadingMarker={onSetReadingMarker}
                    onMarkMemorized={onMarkMemorized}
                    onShowToast={showBookmarkToast}
                    onDoubleClick={() => setIsFullscreen(true)}
                    fontSizeScale={fontSizeScale}
                    mushafTint={mushafTint}
                  />
                )}

                {!isFullscreen && pageLayout === 'all' && readingFlow === 'horizontal' &&
                  pagesToRender.map(([pageNum, pageAyahs]) => {
                    const firstSurahOnPage = pageAyahs.length > 0
                      ? (SURAHS.find((s) => s.id === pageAyahs[0].surahNumber) || getSurahForPage(pageNum))
                      : getSurahForPage(pageNum);

                    return (
                      <div
                        key={pageNum}
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        onDoubleClick={() => setIsFullscreen(true)}
                        className="relative mx-auto max-w-3xl space-y-4 rounded-3xl bg-card px-4 pb-6 pt-5 sm:px-12 sm:pb-10 sm:pt-8 transition-colors touch-pan-y animate-in fade-in duration-300"
                      >
                        {/* Page header: surah on one side, juz on the other */}
                        <div className="flex items-center justify-between font-arabic-title text-[13px] font-semibold text-muted-foreground">
                          <span>سورة {firstSurahOnPage.name}</span>
                          <span>الجزء {firstSurahOnPage.juzStart}</span>
                        </div>

                        {/* Continuous Mushaf Page Text with multi-surah banners */}
                        <div className="dir-rtl mushaf-page select-none">
                          {pageAyahs.map((ayah, idx) => {
                            const ayahSurah = SURAHS.find((s) => s.id === ayah.surahNumber) || firstSurahOnPage;
                            const prevAyah = pageAyahs[idx - 1];
                            const isNewSurahStart = ayah.numberInSurah === 1 || (prevAyah && prevAyah.surahNumber !== ayah.surahNumber && ayah.numberInSurah === 1);

                            const isActive = currentAyahIndex === ayah.numberInSurah && (surahNumber === ayah.surahNumber || effectiveSurah.id === ayah.surahNumber);
                            const inStudyRange = startAyah <= ayah.numberInSurah && ayah.numberInSurah <= endAyah && surahNumber === ayah.surahNumber;
                            const mastery = getVerseMastery ? getVerseMastery(ayahSurah.id, ayah.numberInSurah) : null;
                            const isMemorized = mastery?.status === 'memorized';

                            const isMemMarker = memorizationMarker?.surahNumber === ayahSurah.id && memorizationMarker?.ayahNumber === ayah.numberInSurah;
                            const isReadMarker = readingMarker?.surahNumber === ayahSurah.id && readingMarker?.ayahNumber === ayah.numberInSurah;
                            const isMemWirdEnd = ayah.numberInSurah === endAyah && surahNumber === ayah.surahNumber;
                            const words = ayah.textUthmani.trim().split(/\s+/);

                            return (
                              <React.Fragment key={`${ayah.surahNumber}-${ayah.numberInSurah}-${ayah.number}`}>
                                {isNewSurahStart && (
                                  <div className="block w-full my-6 sm:my-8">
                                    <div className="rounded-2xl bg-primary/10 px-4 py-4 sm:py-5 text-center font-arabic-title">
                                      <div className="text-xl sm:text-2xl font-extrabold text-foreground">
                                        سُورَةُ {ayahSurah.name}
                                      </div>
                                      <div className="mt-1 text-[13px] font-semibold text-primary">
                                        {ayahSurah.type === 'Meccan' ? 'مَكِّيَّةٌ' : 'مَدَنِيَّةٌ'} · آيَاتُهَا {ayahSurah.versesCount}
                                      </div>
                                    </div>
                                    {ayahSurah.id !== 9 && ayahSurah.id !== 1 && (
                                      <div className="pt-3 text-center font-arabic-quran text-[1.2em] text-foreground select-none">
                                        بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                                      </div>
                                    )}
                                  </div>
                                )}

                                {hiddenAyahs.has(ayah.number) ? (
                                  <span
                                    onClick={() => {
                                      setHiddenAyahs((prev) => {
                                        const next = new Set(prev);
                                        next.delete(ayah.number);
                                        return next;
                                      });
                                    }}
                                    className="inline-flex items-center gap-1.5 mx-1 px-3 py-1 rounded-full bg-secondary text-[13px] font-bold text-muted-foreground cursor-pointer hover:text-foreground transition-colors select-none align-middle font-arabic-title"
                                    title="اضغط لإظهار الآية"
                                  >
                                    <EyeOff className="size-3 text-muted-foreground" />
                                    <span>آية {ayah.numberInSurah} مخفية · اضغط للإظهار</span>
                                  </span>
                                ) : (
                                  <>
                                    <span
                                      id={`ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                                      data-ayah={ayah.numberInSurah}
                                      onClick={() => {
                                        if (wasLongPress(ayah.numberInSurah)) return;
                                        if (ayah.surahNumber !== surahNumber) onSelectSurah(ayah.surahNumber);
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
                                          : inStudyRange
                                          ? ''
                                          : ''
                                      } ${
                                        pressingAyah === ayah.numberInSurah ? 'hl-active' : ''
                                      }`}
                                    >
                                      {isVoiceWordTrackingActive ? (
                                        renderVoiceTrackedAyah(ayah, 'qalam-word')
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
                                        if (ayah.surahNumber !== surahNumber) onSelectSurah(ayah.surahNumber);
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

                        {/* Active Ayah Quick Actions in Page Mode */}
                        {pageAyahs.some((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber) && (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary p-2 font-arabic-title text-sm">
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="px-2 text-[13px] font-bold text-foreground">
                                  آية {currentAyahIndex}:
                                </span>

                                {onBookmarkAyah && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                      if (target) {
                                        const sMeta = SURAHS.find((s) => s.id === target.surahNumber) || firstSurahOnPage;
                                        onBookmarkAyah(sMeta.name, sMeta.id, target.numberInSurah, target.textUthmani);
                                        showBookmarkToast(sMeta.name, target.numberInSurah);
                                      }
                                    }}
                                    className="h-9 px-3 rounded-full text-[13px] font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer text-amber-400 hover:bg-amber-500/15"
                                    title="حفظ الآية في دفتر علامات القرآن بالملاحظات"
                                  >
                                    <BookmarkPlus className="size-3" />
                                    <span>حفظ بالملاحظات</span>
                                  </button>
                                )}

                                {onSetMemorizationMarker && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                      if (target) {
                                        onSetMemorizationMarker(target.surahNumber, target.numberInSurah, target.page);
                                      }
                                    }}
                                    className={`h-9 px-3 rounded-full text-[13px] font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                                      memorizationMarker?.surahNumber === surahNumber && memorizationMarker?.ayahNumber === currentAyahIndex
                                        ? 'bg-amber-600 text-white '
                                        : 'text-amber-400 hover:bg-amber-500/15'
                                    }`}
                                  >
                                    <Target className="size-3" />
                                    <span>{memorizationMarker?.surahNumber === surahNumber && memorizationMarker?.ayahNumber === currentAyahIndex ? 'موضع الحفظ' : 'موضع الحفظ'}</span>
                                  </button>
                                )}

                                {onSetReadingMarker && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                      if (target) {
                                        onSetReadingMarker(target.surahNumber, target.numberInSurah, target.page);
                                      }
                                    }}
                                    className={`h-9 px-3 rounded-full text-[13px] font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                                      readingMarker?.surahNumber === surahNumber && readingMarker?.ayahNumber === currentAyahIndex
                                        ? 'bg-primary text-primary-foreground '
                                        : 'text-primary hover:bg-primary/15'
                                    }`}
                                  >
                                    <Bookmark className="size-3" />
                                    <span>{readingMarker?.surahNumber === surahNumber && readingMarker?.ayahNumber === currentAyahIndex ? 'موضع التلاوة' : 'موضع التلاوة'}</span>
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
                                  className={`h-9 px-3.5 rounded-full font-bold text-[13px] flex items-center gap-1 active:scale-95 cursor-pointer transition ${
                                    getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized'
                                      ? 'bg-amber-500 text-zinc-950'
                                      : 'bg-amber-500/12 hover:bg-amber-500/20 text-amber-400'
                                  }`}
                                >
                                  <Award className={`size-3 ${getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized' ? 'text-black' : 'text-amber-400'}`} />
                                  <span>{getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized' ? 'مُتقَن' : 'اعتماد كمُتقَن'}</span>
                                </button>
                              )}
                            </div>

                            {showTranslation && (
                              <div className="text-right dir-rtl font-arabic-body text-[15px] leading-8 text-foreground rounded-2xl bg-secondary/60 p-4">
                                <span className="font-bold text-amber-400 block mb-1 text-[13px]">التفسير الميسر (آية {currentAyahIndex}):</span>
                                {pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber)?.translation}
                              </div>
                            )}
                          </>
                        )}

                        {/* Slim bottom footer */}
                        <div className="flex items-center justify-center pt-2 font-arabic-title text-sm font-semibold text-muted-foreground tabular-nums select-none">
                          {pageNum}
                        </div>
                      </div>
                    );
                  })}

                {!isFullscreen && pageLayout === 'single' && readingFlow === 'horizontal' && (
                  <div className="flex items-center justify-between gap-3 font-arabic-title">
                    <button
                      type="button"
                      onClick={() => activePage > 1 && triggerAnimatedPageTurn(activePage - 1)}
                      disabled={activePage <= 1}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-secondary text-sm font-bold text-foreground transition-colors hover:bg-secondary/70 active:scale-[0.98] disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="size-4" />
                      <span>الصفحة السابقة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => activePage < 604 && triggerAnimatedPageTurn(activePage + 1)}
                      disabled={activePage >= 604}
                      className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-secondary text-sm font-bold text-foreground transition-colors hover:bg-secondary/70 active:scale-[0.98] disabled:opacity-30 cursor-pointer"
                    >
                      <span>الصفحة التالية</span>
                      <ChevronLeft className="size-4" />
                    </button>
                  </div>
                )}

                {/* DEDICATED IMMERSIVE FULLSCREEN MUSHAF PORTAL (Fills entire screen on PC & Mobile) */}
                {isFullscreen &&
                  createPortal(
                    <div
                      ref={fullscreenScrollRef}
                      dir="rtl"
                      className="fixed inset-0 z-[9999] bg-background/98 text-foreground flex flex-col overflow-y-auto selection:bg-emerald-500/30 font-arabic-title animate-in fade-in duration-200"
                    >
                      {/* Desktop Fullscreen Sticky Header Controls (Hidden on Mobile to Avoid Notch / Status Bar Overlap) */}
                      <header className="hidden sm:flex sticky top-0 z-30 bg-background px-3 sm:px-6 py-2.5 items-center justify-between gap-2 font-arabic-title">
                        {/* Right: Surah & Page Selector Button */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setShowSurahPicker(true)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary/80 hover:bg-secondary text-xs font-bold text-foreground transition cursor-pointer active:scale-95"
                            title={`سورة ${effectiveSurah.name} (ص ${activePage})`}
                          >
                            <Book className="size-4 text-emerald-400" />
                            <span className="font-bold">سورة {effectiveSurah.name}</span>
                            <span className="text-xs text-emerald-400 tabular-nums">ص {activePage}</span>
                            <ChevronDown className="size-3 text-muted-foreground" />
                          </button>

                          <span className="hidden md:inline-flex px-2 py-1 rounded-lg bg-secondary/50 text-xs font-bold text-muted-foreground tabular-nums">
                            الجزء {currentJuzNumber}
                          </span>
                        </div>

                        {/* Center: Quick Page Navigator */}
                        <div className="flex items-center gap-1 text-xs font-bold">
                          <button
                            type="button"
                            onClick={() => activePage > 1 && handlePageChange(activePage - 1)}
                            disabled={activePage <= 1}
                            className="h-8 px-2.5 rounded-xl bg-secondary/70 hover:bg-secondary disabled:opacity-30 flex items-center gap-1 text-xs font-bold transition cursor-pointer active:scale-95"
                            title="الصفحة السابقة (ArrowLeft)"
                          >
                            <ChevronRight className="size-3.5" />
                            <span className="hidden sm:inline">السابقة</span>
                          </button>

                          <span className="px-2 tabular-nums font-bold text-xs text-amber-400 min-w-[65px] text-center">
                            ص {activePage}
                          </span>

                          <button
                            type="button"
                            onClick={() => activePage < 604 && handlePageChange(activePage + 1)}
                            disabled={activePage >= 604}
                            className="h-8 px-2.5 rounded-xl bg-secondary/70 hover:bg-secondary disabled:opacity-30 flex items-center gap-1 text-xs font-bold transition cursor-pointer active:scale-95"
                            title="الصفحة التالية (ArrowRight)"
                          >
                            <span className="hidden sm:inline">التالية</span>
                            <ChevronLeft className="size-3.5" />
                          </button>
                        </div>

                        {/* Left: Font Scaling, Tajweed, Tafsir & Exit Button */}
                        <div className="flex items-center gap-1.5">
                          {/* Font Scaler */}
                          <div className="flex items-center bg-secondary/60 rounded-xl p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => updateFontSizeScale(-0.1)}
                              className="h-7 w-7 rounded-lg hover:bg-secondary flex items-center justify-center font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                              title="تصغير الخط (-)"
                            >
                              <ZoomOut className="size-3.5" />
                            </button>
                            <span className="text-xs tabular-nums text-muted-foreground px-1.5">
                              {Math.round(fontSizeScale * 100)}%
                            </span>
                            <button
                              type="button"
                              onClick={() => updateFontSizeScale(0.1)}
                              className="h-7 w-7 rounded-lg hover:bg-secondary flex items-center justify-center font-bold text-muted-foreground hover:text-foreground cursor-pointer"
                              title="تكبير الخط (+)"
                            >
                              <ZoomIn className="size-3.5" />
                            </button>
                          </div>

                          {/* Tajweed Toggle */}
                          <button
                            type="button"
                            onClick={() => setShowTajweed(!showTajweed)}
                            className={`h-8 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                              showTajweed
                                ? 'bg-emerald-600 text-white border-emerald-500 '
                                : 'bg-secondary/70 text-muted-foreground border-border hover:bg-secondary'
                            }`}
                            title="تلوين أحرف التجويد"
                          >
                            <Palette className="size-3.5" />
                            <span className="hidden md:inline text-xs">التجويد</span>
                          </button>

                          {/* Tafsir Toggle */}
                          <button
                            type="button"
                            onClick={() => setShowTranslation(!showTranslation)}
                            className={`h-8 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                              showTranslation
                                ? 'bg-amber-600 text-white border-amber-500 '
                                : 'bg-secondary/70 text-muted-foreground border-border hover:bg-secondary'
                            }`}
                            title="عرض التفسير الميسر"
                          >
                            <BookOpen className="size-3.5" />
                            <span className="hidden md:inline text-xs">التفسير</span>
                          </button>

                          {/* Exit Fullscreen Button */}
                          <button
                            type="button"
                            onClick={() => setIsFullscreen(false)}
                            className="h-8 px-3 rounded-xl bg-red-600/90 hover:bg-red-600 text-white font-bold text-xs flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                            title="إلغاء وضع ملء الشاشة (Esc)"
                          >
                            <Minimize2 className="size-3.5" />
                            <span>خروج</span>
                          </button>
                        </div>
                      </header>

                      {/* Fullscreen Mushaf Canvas (Centered, Proportional, Vertically Distributed) */}
                      <main
                        onTouchStart={handleTouchStart}
                        onTouchMove={handleTouchMove}
                        onTouchEnd={handleTouchEnd}
                        className="flex-1 w-full max-w-4xl mx-auto px-2 sm:px-8 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom,20px),88px)] flex flex-col justify-between my-auto space-y-6 touch-pan-y"
                      >
                        {pagesToRender.map(([pageNum, pageAyahs]) => {
                          const firstSurahOnPage = pageAyahs.length > 0
                            ? (SURAHS.find((s) => s.id === pageAyahs[0].surahNumber) || getSurahForPage(pageNum))
                            : getSurahForPage(pageNum);

                          return (
                            <div
                              key={`fs-${pageNum}`}
                              className="mx-auto w-full max-w-4xl flex-1 flex flex-col justify-between rounded-3xl bg-card p-4 sm:p-10 md:p-14 space-y-4 sm:space-y-6"
                            >
                              {/* Fullscreen Mushaf Text (Dynamically scaled & pinchable) */}
                              <div
                                className="dir-rtl mushaf-page select-none flex-1 flex flex-col justify-evenly my-auto"
                                style={{
                                  fontSize: `calc(1.6rem * ${fontSizeScale})`,
                                  lineHeight: 2.3,
                                }}
                              >
                                <div>
                                  {pageAyahs.map((ayah, idx) => {
                                    const ayahSurah = SURAHS.find((s) => s.id === ayah.surahNumber) || firstSurahOnPage;
                                    const prevAyah = pageAyahs[idx - 1];
                                    const isNewSurahStart = ayah.numberInSurah === 1 || (prevAyah && prevAyah.surahNumber !== ayah.surahNumber && ayah.numberInSurah === 1);

                                    const isActive = currentAyahIndex === ayah.numberInSurah && (surahNumber === ayah.surahNumber || effectiveSurah.id === ayah.surahNumber);
                                    const inStudyRange = startAyah <= ayah.numberInSurah && ayah.numberInSurah <= endAyah && surahNumber === ayah.surahNumber;
                                    const mastery = getVerseMastery ? getVerseMastery(ayahSurah.id, ayah.numberInSurah) : null;
                                    const isMemorized = mastery?.status === 'memorized';

                                    const isMemMarker = memorizationMarker?.surahNumber === ayahSurah.id && memorizationMarker?.ayahNumber === ayah.numberInSurah;
                                    const isReadMarker = readingMarker?.surahNumber === ayahSurah.id && readingMarker?.ayahNumber === ayah.numberInSurah;
                                    const isMemWirdEnd = ayah.numberInSurah === endAyah && surahNumber === ayah.surahNumber;
                                    const words = ayah.textUthmani.trim().split(/\s+/);

                                    return (
                                      <React.Fragment key={`fs-${ayah.surahNumber}-${ayah.numberInSurah}-${ayah.number}`}>
                                        {isNewSurahStart && (
                                          <div className="block w-full my-6 sm:my-8">
                                            <div className="rounded-2xl bg-primary/10 px-4 py-4 sm:py-5 text-center font-arabic-title">
                                              <div className="text-xl sm:text-3xl font-extrabold text-foreground">
                                                سُورَةُ {ayahSurah.name}
                                              </div>
                                              <div className="mt-1 text-sm font-semibold text-primary">
                                                {ayahSurah.type === 'Meccan' ? 'مَكِّيَّةٌ' : 'مَدَنِيَّةٌ'} · آيَاتُهَا {ayahSurah.versesCount}
                                              </div>
                                            </div>
                                            {ayahSurah.id !== 9 && ayahSurah.id !== 1 && (
                                              <div className="pt-3 text-center font-arabic-quran text-[1.2em] text-foreground select-none">
                                                بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                                              </div>
                                            )}
                                          </div>
                                        )}

                                        {hiddenAyahs.has(ayah.number) ? (
                                          <span
                                            onClick={() => {
                                              setHiddenAyahs((prev) => {
                                                const next = new Set(prev);
                                                next.delete(ayah.number);
                                                return next;
                                              });
                                            }}
                                            className="inline-flex items-center gap-1.5 mx-1 px-3 py-1 rounded-full bg-secondary text-[13px] font-bold text-muted-foreground cursor-pointer hover:text-foreground transition-colors select-none align-middle font-arabic-title"
                                            title="اضغط لإظهار الآية"
                                          >
                                            <EyeOff className="size-3 text-muted-foreground" />
                                            <span>آية {ayah.numberInSurah} مخفية</span>
                                          </span>
                                        ) : (
                                          <>
                                            <span
                                              id={`fs-ayah-${ayah.surahNumber}-${ayah.numberInSurah}`}
                                              data-ayah={ayah.numberInSurah}
                                              onClick={() => {
                                                if (wasLongPress(ayah.numberInSurah)) return;
                                                if (ayah.surahNumber !== surahNumber) onSelectSurah(ayah.surahNumber);
                                                onSelectAyah(ayah.numberInSurah);
                                              }}
                                              onPointerDown={(e) => startLongPress(e, ayah.numberInSurah, ayahSurah, pageAyahs)}
                                              onPointerUp={cancelLongPress}
                                              onPointerCancel={cancelLongPress}
                                              onPointerMove={cancelLongPress}
                                              onContextMenu={(e) => e.preventDefault()}
                                              className={`ayah-text ${
                                                isMemMarker && isReadMarker
                                                  ? 'hl-mem hl-read'
                                                  : isMemMarker
                                                  ? 'hl-mem'
                                                  : isReadMarker
                                                  ? 'hl-read'
                                                  : isActive
                                                  ? 'hl-active'
                                                  : inStudyRange
                                                  ? ''
                                                  : ''
                                              } ${pressingAyah === ayah.numberInSurah ? 'hl-active' : ''}`}
                                            >
                                              {isVoiceWordTrackingActive ? (
                                                renderVoiceTrackedAyah(ayah, 'fs-qalam-word')
                                              ) : repeatSettings.blindMode && isActive ? (
                                                words.map((w, wIdx) => (
                                                  <span
                                                    key={wIdx}
                                                    className="inline mx-1 px-1 rounded transition duration-300 text-primary/20 bg-primary/20 blur-[6px] hover:blur-none hover:text-foreground hover:bg-transparent select-none cursor-pointer"
                                                    title="انقر لإظهار الكلمة"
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
                                                if (ayah.surahNumber !== surahNumber) onSelectSurah(ayah.surahNumber);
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

                              {/* Fullscreen Active Ayah Quick Actions */}
                              {pageAyahs.some((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber) && (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary p-2 font-arabic-title text-sm">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="text-xs font-bold text-foreground px-2">
                                      آية {currentAyahIndex}:
                                    </span>

                                    {onBookmarkAyah && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                          if (target) {
                                            const sMeta = SURAHS.find((s) => s.id === target.surahNumber) || firstSurahOnPage;
                                            onBookmarkAyah(sMeta.name, sMeta.id, target.numberInSurah, target.textUthmani);
                                            showBookmarkToast(sMeta.name, target.numberInSurah);
                                          }
                                        }}
                                        className="px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer text-amber-400 hover:bg-amber-500/15"
                                        title="حفظ الآية في دفتر علامات القرآن بالملاحظات"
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
                                          const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                          if (target) {
                                            onSetMemorizationMarker(target.surahNumber, target.numberInSurah, target.page);
                                          }
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                                          memorizationMarker?.surahNumber === surahNumber && memorizationMarker?.ayahNumber === currentAyahIndex
                                            ? 'bg-amber-600 text-white '
                                            : 'text-amber-400 hover:bg-amber-500/15'
                                        }`}
                                      >
                                        <Target className="size-3.5" />
                                        <span>{memorizationMarker?.surahNumber === surahNumber && memorizationMarker?.ayahNumber === currentAyahIndex ? 'موضع الحفظ' : 'موضع الحفظ'}</span>
                                      </button>
                                    )}

                                    {onSetReadingMarker && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const target = pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber);
                                          if (target) {
                                            onSetReadingMarker(target.surahNumber, target.numberInSurah, target.page);
                                          }
                                        }}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 active:scale-95 cursor-pointer ${
                                          readingMarker?.surahNumber === surahNumber && readingMarker?.ayahNumber === currentAyahIndex
                                            ? 'bg-primary text-primary-foreground '
                                            : 'text-primary hover:bg-primary/15'
                                        }`}
                                      >
                                        <Bookmark className="size-3.5" />
                                        <span>{readingMarker?.surahNumber === surahNumber && readingMarker?.ayahNumber === currentAyahIndex ? 'موضع التلاوة' : 'موضع التلاوة'}</span>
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
                                      className={`px-3 py-1.5 rounded-xl font-bold border text-xs flex items-center gap-1.5 active:scale-95 cursor-pointer transition ${
                                        getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized'
                                          ? 'bg-amber-500 text-zinc-950'
                                          : 'bg-amber-500/12 hover:bg-amber-500/20 text-amber-400'
                                      }`}
                                    >
                                      <Award className={`size-3.5 ${getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized' ? 'text-black' : 'text-amber-400'}`} />
                                      <span>{getVerseMastery?.(surahNumber, currentAyahIndex)?.status === 'memorized' ? 'مُتقَن' : 'اعتماد كمُتقَن'}</span>
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Tafsir in Fullscreen */}
                              {showTranslation && (
                                <div className="text-xs sm:text-sm text-foreground/90 leading-relaxed pt-3 text-right dir-rtl font-arabic-body bg-secondary/30 p-3 rounded-2xl">
                                  <span className="font-bold text-amber-400 block mb-1 text-xs">التفسير الميسر (آية {currentAyahIndex}):</span>
                                  {pageAyahs.find((a) => a.numberInSurah === currentAyahIndex && a.surahNumber === surahNumber)?.translation}
                                </div>
                              )}

                              {/* Fullscreen Page Footer Ornament */}
                              <div className="pt-3 flex items-center justify-between text-xs text-muted-foreground/70 font-arabic-title select-none">
                                <span>سورة {firstSurahOnPage.name}</span>
                                <span className="font-bold text-amber-400 tabular-nums text-sm">ـ {pageNum} ـ</span>
                                <span>الجزء {firstSurahOnPage.juzStart}</span>
                              </div>
                            </div>
                          );
                        })}
                      </main>

                      {/* Mobile Fullscreen Floating Audio & Navigation Pill (Identical to AudioPlayerBar) */}
                      <div
                        dir="rtl"
                        className={`fixed z-50 sm:hidden font-arabic-title text-foreground
                          transition duration-500 ease-[cubic-bezier(0.25,1,0.3,1)] will-change-transform
                          bottom-[calc(14px+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2
                          w-[90%] max-w-[380px] h-[50px] rounded-full px-2.5 flex items-center justify-between
                          border border-white/30 dark:border-white/10
                          ${
                            isFsBarShrunk
                              ? 'scale-[0.78] translate-y-[8px] opacity-55 bg-popover '
                              : 'scale-100 translate-y-0 opacity-100 bg-popover '
                          }`}
                      >
                        {/* 1. Page Navigation & Picker */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => activePage > 1 && handlePageChange(activePage - 1)}
                            disabled={activePage <= 1}
                            className="size-7 rounded-full bg-secondary/80 disabled:opacity-30 flex items-center justify-center cursor-pointer active:scale-90 transition shrink-0"
                            title="الصفحة السابقة"
                          >
                            <ChevronRight className="size-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setShowSurahPicker(true)}
                            className="px-2 py-1 rounded-xl bg-secondary/80 flex items-center gap-0.5 text-xs font-bold cursor-pointer active:scale-95 text-amber-400 shrink-0"
                            title="فهرس السور والصفحات"
                          >
                            <span className="tabular-nums">ص {activePage}</span>
                            <ChevronDown className="size-2.5 text-muted-foreground" />
                          </button>

                          <button
                            type="button"
                            onClick={() => activePage < 604 && handlePageChange(activePage + 1)}
                            disabled={activePage >= 604}
                            className="size-7 rounded-full bg-secondary/80 disabled:opacity-30 flex items-center justify-center cursor-pointer active:scale-90 transition shrink-0"
                            title="الصفحة التالية"
                          >
                            <ChevronLeft className="size-3.5" />
                          </button>
                        </div>

                        {/* 2. Audio Player Controls & Drawer Trigger */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          {onPrevAyah && (
                            <button
                              type="button"
                              onClick={onPrevAyah}
                              className="size-7 rounded-full bg-secondary/80 flex items-center justify-center cursor-pointer active:scale-90 text-muted-foreground hover:text-foreground shrink-0"
                              title="الآية السابقة"
                            >
                              <SkipForward className="size-3" />
                            </button>
                          )}

                          {onTogglePlayPause && (
                            <button
                              type="button"
                              onClick={onTogglePlayPause}
                              className="size-8 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer active:scale-90 transition shrink-0"
                              title={isAudioPlaying ? 'إيقاف مؤقت' : 'تشغيل التلاوة'}
                            >
                              {isAudioPlaying ? <Pause className="size-3.5 fill-white" /> : <Play className="size-3.5 fill-white translate-x-[-1px]" />}
                            </button>
                          )}

                          {onNextAyah && (
                            <button
                              type="button"
                              onClick={onNextAyah}
                              className="size-7 rounded-full bg-secondary/80 flex items-center justify-center cursor-pointer active:scale-90 text-muted-foreground hover:text-foreground shrink-0"
                              title="الآية التالية"
                            >
                              <SkipBack className="size-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setShowToolsSheet(true)}
                            className="size-7 rounded-full bg-secondary/80 flex items-center justify-center cursor-pointer active:scale-90 text-muted-foreground hover:text-foreground shrink-0"
                            title="إعدادات الصوت والتكرار"
                          >
                            <SlidersHorizontal className="size-3 text-emerald-400" />
                          </button>
                        </div>

                        {/* 3. Exit Fullscreen */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setIsFullscreen(false)}
                            className="size-7 rounded-full bg-rose-600/90 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer active:scale-90 transition shrink-0"
                            title="خروج من ملء الشاشة"
                          >
                            <Minimize2 className="size-3" />
                          </button>
                        </div>
                      </div>
                    </div>,
                    document.body
                  )}
              </>
            );
          })()}
        </div>
      ) : (
        /* AYAH VIEW (LIST CARDS DISPLAY) */
        <div className="space-y-3">
          {verses.map((ayah) => {
            const isActive = currentAyahIndex === ayah.numberInSurah;
            const inStudyRange = startAyah <= ayah.numberInSurah && ayah.numberInSurah <= endAyah;
            const mastery = getVerseMastery ? getVerseMastery(surahNumber, ayah.numberInSurah) : null;
            const isMemorized = mastery?.status === 'memorized';

            const isMemMarker = memorizationMarker?.surahNumber === surahNumber && memorizationMarker?.ayahNumber === ayah.numberInSurah;
            const isReadMarker = readingMarker?.surahNumber === surahNumber && readingMarker?.ayahNumber === ayah.numberInSurah;
            const isMemWirdEnd = ayah.numberInSurah === endAyah;

            return (
              <div
                key={ayah.number}
                onClick={() => {
                  if (wasLongPress(ayah.numberInSurah)) return;
                  onSelectAyah(ayah.numberInSurah);
                }}
                onPointerDown={(e) => startLongPress(e, ayah.numberInSurah, currentSurah, verses)}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onPointerMove={cancelLongPress}
                onContextMenu={(e) => openAyahContextMenu(e, ayah.numberInSurah, currentSurah, verses)}
                className={`p-3.5 sm:p-5 rounded-2xl border transition cursor-pointer relative ${
                  isMemWirdEnd
                    ? 'border-emerald-500 ring-2 ring-emerald-500/40 bg-emerald-950/20 '
                    : isMemMarker
                    ? 'border-emerald-500 bg-emerald-950/20 ring-2 ring-emerald-500/40 '
                    : isReadMarker
                    ? 'border-primary bg-primary/20 ring-2 ring-primary/40 '
                    : isActive
                    ? 'border-emerald-500/80 bg-emerald-500/10'
                    : inStudyRange
                    ? 'border-emerald-500/40 bg-emerald-950/10'
                    : 'border-border/60 bg-card hover:border-border hover:bg-accent/20'
                } ${
                  pressingAyah === ayah.numberInSurah
                    ? 'border-emerald-400 bg-emerald-500/15'
                    : ''
                }`}
              >
                {/* Verse Header Info */}
                <div className="flex items-center justify-between mb-2 text-xs text-muted-foreground font-sans flex-wrap gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary text-foreground font-bold text-xs">
                      الآية {ayah.numberInSurah} (ص {ayah.page})
                    </span>

                    {isMemMarker && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs">
                        <Target className="size-2.5" /> موضع الحفظ
                      </span>
                    )}

                    {isReadMarker && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold text-xs">
                        <Bookmark className="size-2.5" /> موضع التلاوة
                      </span>
                    )}

                    {isMemorized && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs">
                        مُتقَن
                      </span>
                    )}

                    {isActive && isAudioPlaying && (
                      <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                        <Volume2 className="size-3.5" /> جاري التلاوة...
                      </span>
                    )}
                  </div>
                </div>

                {/* Verse Text Display */}
                {hiddenAyahs.has(ayah.number) ? (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      setHiddenAyahs((prev) => {
                        const next = new Set(prev);
                        next.delete(ayah.number);
                        return next;
                      });
                    }}
                    className="p-3 rounded-xl bg-secondary/60 flex items-center justify-between text-xs text-muted-foreground cursor-pointer hover:bg-secondary transition"
                  >
                    <span className="flex items-center gap-2 font-bold font-arabic-title">
                      <EyeOff className="size-3.5 text-muted-foreground" />
                      <span>الآية {ayah.numberInSurah} مخفية لهذه الجلسة</span>
                    </span>
                    <span className="text-xs underline">اضغط للإظهار</span>
                  </div>
                ) : repeatSettings.blindMode && isActive && (!isAudioPlaying || isDelaying) ? (
                  <BlindModeOverlay
                    isBlindMode={repeatSettings.blindMode}
                    onToggleBlindMode={() =>
                      onChangeRepeatSettings({ ...repeatSettings, blindMode: false })
                    }
                    textUthmani={ayah.textUthmani}
                    onGrade={onGradeVerse}
                  />
                ) : (
                  <div className="dir-rtl text-right font-arabic-quran text-2xl sm:text-3xl leading-[2.2] sm:leading-[2.5] text-foreground tracking-normal select-none font-bold">
                    {ayah.textUthmani}
                    <span className="inline-flex items-center justify-center min-w-[2rem] h-7 sm:h-8 px-1.5 mx-1.5 rounded-full text-emerald-400 tabular-nums text-xs font-bold align-middle whitespace-nowrap select-none">
                      ﴿{ayah.numberInSurah}﴾
                    </span>
                  </div>
                )}

                {/* Tafsir Al-Muyassar Display */}
                {!hiddenAyahs.has(ayah.number) && showTranslation && ayah.translation && (
                  <div className="mt-3 text-xs text-foreground/90 leading-relaxed pt-2.5 text-right dir-rtl font-arabic-body bg-secondary/30 p-2.5 rounded-xl">
                    <span className="font-bold text-amber-400 block mb-1 text-[13px]">التفسير الميسر:</span>
                    {ayah.translation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* 6. NATIVE AYAH ACTION CONTEXT MENU (Portaled to Body) */}
      {ayahContextMenu &&
        createPortal(
          <div
            className="fixed inset-0 z-[10002] flex items-center justify-center p-4 bg-background/80 md:bg-black/50 animate-in fade-in duration-150 transition-opacity"
            onClick={() => {
              setAyahContextMenu(null);
              setHoveredMenuAction(null);
            }}
            onTouchMove={(e) => {
              const touch = e.touches[0];
              if (!touch) return;
              const el = document.elementFromPoint(touch.clientX, touch.clientY);
              const btn = el?.closest('[data-menu-action]') as HTMLElement | null;
              const action = btn?.getAttribute('data-menu-action') || null;
              if (action !== hoveredMenuAction) {
                setHoveredMenuAction(action);
              }
            }}
            onTouchEnd={(e) => {
              if (hoveredMenuAction) {
                e.preventDefault();
                e.stopPropagation();
                handleAyahAction(hoveredMenuAction as any);
                setHoveredMenuAction(null);
              }
            }}
            dir="rtl"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative z-10 w-full max-w-[340px] flex flex-col items-center select-none animate-in zoom-in-95 fade-in duration-150 ease-out font-arabic-title space-y-2.5"
            >
              {/* Ayah Preview Card */}
              <div className="w-full bg-card/95 rounded-2xl p-4 text-right space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-500">
                    سورة {ayahContextMenu.surah.name} · الآية {ayahContextMenu.ayah.numberInSurah}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums bg-secondary/80 px-2 py-0.5 rounded-full">
                    صفحة {ayahContextMenu.ayah.page || activePage}
                  </span>
                </div>
                <p className="font-arabic-quran text-base leading-relaxed text-foreground line-clamp-3">
                  {ayahContextMenu.ayah.textUthmani}
                </p>
              </div>

              {/* Action List */}
              <div className="w-full bg-card/95 rounded-2xl space-y-0.5 overflow-hidden text-right">
                {([
                  { id: 'mem_checkpoint', label: 'تحديد كعلامة حفظ', icon: <Target className="size-4 text-amber-500" /> },
                  { id: 'read_checkpoint', label: 'تحديد كعلامة قراءة وتلاوة', icon: <BookOpen className="size-4 text-primary" /> },
                  { id: 'bookmark', label: 'حفظ الآية في الملاحظات', icon: <BookmarkPlus className="size-4 text-emerald-500" /> },
                  { id: 'tafseer', label: 'تفسير الآية (التفسير الميسر)', icon: <Sparkles className="size-4 text-primary" /> },
                  { id: 'hide', label: 'إخفاء الآية (لهذه الجلسة)', icon: <EyeOff className="size-4 text-muted-foreground" /> },
                ] as const).map((item) => {
                  const isHovered = hoveredMenuAction === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-menu-action={item.id}
                      onClick={() => handleAyahAction(item.id)}
                      className={`w-full flex items-center justify-between px-4 py-3 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                        isHovered
                          ? 'bg-primary/10 text-primary font-bold'
                          : 'text-foreground hover:bg-secondary/70 active:bg-secondary'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.icon}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 7. TAFSEER BOTTOM SHEET (Portaled to Body with Smooth Slide-in Animation) */}
      {tafseerAyah &&
        createPortal(
          <div
            className="fixed inset-0 z-[10003] flex items-end justify-center bg-black/65 animate-in fade-in duration-300"
            onClick={() => setTafseerAyah(null)}
            dir="rtl"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-popover rounded-t-[2.2rem] p-5 space-y-4 animate-in slide-in-from-bottom duration-300 ease-out max-h-[75vh] flex flex-col font-arabic-body text-right"
            >
              <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto -mt-1 shrink-0" />
              <div className="flex items-center justify-between pb-2.5 shrink-0">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground font-arabic-title">
                    تفسير سورة {tafseerAyah.surah.name} · آية {tafseerAyah.ayah.numberInSurah}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTafseerAyah(null)}
                  className="h-7 w-7 rounded-full bg-secondary hover:bg-secondary/80 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer transition active:scale-90"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-right">
                <div className="p-3.5 rounded-2xl bg-secondary/40 font-arabic-quran text-xl leading-loose text-foreground">
                  ﴿{tafseerAyah.ayah.textUthmani}﴾
                </div>
                <div className="space-y-1">
                  <span className="text-xs font-bold text-amber-400 block font-arabic-title">التفسير الميسر:</span>
                  <p className="text-sm leading-relaxed text-foreground/90 font-arabic-body">
                    {tafseerAyah.ayah.translation || 'التفسير غير متاح لهذه الآية حالياً.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTafseerAyah(null)}
                className="w-full py-3 rounded-2xl bg-secondary hover:bg-secondary/80 text-foreground font-bold text-xs transition cursor-pointer shrink-0 active:scale-98"
              >
                إغلاق
              </button>
            </div>
          </div>,
          document.body
        )}

      <QuranDownloadHub
        open={showDownloadHub}
        onClose={() => setShowDownloadHub(false)}
        initialReciter={reciter}
        currentSurahNumber={effectiveSurah.id}
      />
    </div>
  );
};
