import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Calendar, Award, Target, X } from 'lucide-react';
import { Reciter, RepeatSettings, HifdhRecord, LifeOSIntegrationProps, KhatmahPlan, ReadingWirdPlan } from '../types/quran';
import { RECITERS, SURAHS } from '../services/quranData';
import { useQuranAudio } from '../hooks/useQuranAudio';
import { useQuranMemorizer } from '../hooks/useQuranMemorizer';
import { useQuranMediaSession } from '../../hooks/useQuranMediaSession';
import { useAudioStore } from '../../stores/useAudioStore';
import { QuranReaderView } from './QuranReaderView';
import { RevisionScheduler } from './RevisionScheduler';
import { KhatmahPlannerView } from './KhatmahPlannerView';

const QURAN_LAST_POSITION_KEY = 'quran_last_position_v1';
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

export const QuranMemorizerMain: React.FC<LifeOSIntegrationProps> = ({
  linkedTasks = [],
  linkedHabits = [],
  linkedEvents = [],
  onToggleTask,
  onToggleHabit,
  onUpdateHabitDescription,
  onCreateQuranTask,
  onCreateHalqahNote,
  onBookmarkAyah,
}) => {
  const [activeTab, setActiveTab] = useState<'reader' | 'khatmah' | 'revision'>(() => {
    try {
      const saved = localStorage.getItem(QURAN_LAST_POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.activeTab) return parsed.activeTab;
      }
    } catch {}
    return 'reader';
  });

  // Every tab opens at its top. Coming back to the same mushaf page returns to the same line.
  const readerPlace = useRef({ page: '', top: 0 });
  const openTab = (next: typeof activeTab) => {
    if (activeTab === 'reader') {
      readerPlace.current = { page: localStorage.getItem('quran_active_page_v1') ?? '', top: window.scrollY };
    }
    setActiveTab(next);
  };
  const shownTab = useRef(activeTab);
  useLayoutEffect(() => {
    if (shownTab.current === activeTab) return;
    shownTab.current = activeTab;
    const { page, top } = readerPlace.current;
    const samePage = page === localStorage.getItem('quran_active_page_v1');
    const streaming = localStorage.getItem('quran_reading_flow_v1') === 'vertical';
    if (activeTab === 'reader' && streaming) return; // it scrolls to its page by itself
    window.scrollTo(0, activeTab === 'reader' && samePage ? top : 0);
  }, [activeTab]);

  // Full-screen reading mode shared with the reader + audio player bar so the
  // player can collapse to its small state while reading full-screen.
  const [readerFullscreen, setReaderFullscreen] = useState(false);

  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setHeaderSlot(document.getElementById('header-slot')), []);

  // Selection state
  const [selectedSurah, setSelectedSurah] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(QURAN_LAST_POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.selectedSurah === 'number') return parsed.selectedSurah;
      }
    } catch {}
    return 1;
  });

  const [startAyah, setStartAyah] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(QURAN_LAST_POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.startAyah === 'number') return parsed.startAyah;
      }
    } catch {}
    return 1;
  });

  const [endAyah, setEndAyah] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(QURAN_LAST_POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.endAyah === 'number') return parsed.endAyah;
      }
    } catch {}
    return 7;
  });

  const [savedAyahIndex] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(QURAN_LAST_POSITION_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.currentAyahIndex === 'number') return parsed.currentAyahIndex;
      }
    } catch {}
    return 1;
  });

  const QURAN_SETTINGS_KEY = 'quran_audio_settings_v1';

  const [reciter, setReciter] = useState<Reciter>(() => {
    try {
      const saved = localStorage.getItem(QURAN_SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.reciterId) {
          const found = RECITERS.find((r) => r.id === parsed.reciterId);
          if (found) return found;
        }
      }
    } catch {}
    return RECITERS[0];
  });

  // Repeat & Blind mode settings
  const [repeatSettings, setRepeatSettings] = useState<RepeatSettings>(() => {
    try {
      const saved = localStorage.getItem(QURAN_SETTINGS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.repeatSettings) return parsed.repeatSettings;
      }
    } catch {}
    return {
      verseRepeats: 1,
      rangeRepeats: 1,
      delaySeconds: 0,
      autoAdvance: true,
      blindMode: false,
    };
  });

  // Persist Audio & Repeat Settings whenever changed
  useEffect(() => {
    try {
      localStorage.setItem(
        QURAN_SETTINGS_KEY,
        JSON.stringify({
          reciterId: reciter.id,
          repeatSettings,
        })
      );
    } catch {}
  }, [reciter, repeatSettings]);

  const memorizerStore = useQuranMemorizer();

  const currentSurah = SURAHS.find((s) => s.id === selectedSurah) || SURAHS[0];

  // Update endAyah when surah changes
  const handleSurahChange = (surahNum: number) => {
    setSelectedSurah(surahNum);
    setStartAyah(1);
    const meta = SURAHS.find((s) => s.id === surahNum);
    setEndAyah(meta ? meta.versesCount : 7);
  };

  // Quick Preset: Play entire Surah with pause & no repetition
  const handlePlayFullSurah = (delaySec = 2) => {
    const meta = SURAHS.find((s) => s.id === selectedSurah) || SURAHS[0];
    setStartAyah(1);
    setEndAyah(meta.versesCount);
    setRepeatSettings((prev) => ({
      ...prev,
      verseRepeats: 1,
      rangeRepeats: 1,
      delaySeconds: delaySec,
      autoAdvance: true,
    }));
  };

  // Audio Hook (enhanced with offline blob cache, sleep timer, and continue-to-next-surah)
  const audio = useQuranAudio({
    reciter,
    surahNumber: selectedSurah,
    startAyah,
    endAyah,
    initialAyahIndex: savedAyahIndex,
    repeatSettings,
    onRangeEnd: () => {
      if (!repeatSettings.continueToNextSurah || selectedSurah >= 114) return false;
      handleSurahChange(selectedSurah + 1);
      return true;
    },
  });

  // Lock screen & browser Media Session controls
  useQuranMediaSession({
    active: audio.sessionActive,
    isPlaying: audio.isPlaying,
    title: `سورة ${currentSurah.name} · آية ${audio.currentAyahIndex}`,
    artist: reciter.name,
    onAction: (action) => {
      if (action === 'play') audio.play();
      else if (action === 'pause') audio.pause();
      else if (action === 'next') audio.nextAyah();
      else if (action === 'previous') audio.prevAyah();
      else if (action === 'stop') audio.stop();
    },
  });

  // Persist position whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(
        QURAN_LAST_POSITION_KEY,
        JSON.stringify({
          activeTab,
          selectedSurah,
          startAyah,
          endAyah,
          currentAyahIndex: audio.currentAyahIndex,
        })
      );
    } catch {}
  }, [activeTab, selectedSurah, startAyah, endAyah, audio.currentAyahIndex]);

  // Sync Quran audio controls with the app-wide unified audio system
  const registerQuranAudio = useAudioStore((s) => s.registerQuranAudio);
  const unregisterQuranAudio = useAudioStore((s) => s.unregisterQuranAudio);

  useEffect(() => {
    const currentSurahObj = SURAHS.find((s) => s.id === selectedSurah);
    registerQuranAudio({
      reciter,
      surahNumber: selectedSurah,
      surahName: currentSurahObj?.name,
      versesCount: currentSurahObj?.versesCount,
      startAyah,
      endAyah,
      onChangeRange: (s, e) => {
        setStartAyah(s);
        setEndAyah(e);
      },
      currentAyahIndex: audio.currentAyahIndex,
      isPlaying: audio.isPlaying,
      isDelaying: audio.isDelaying,
      currentVerseRepeat: audio.currentVerseRepeat,
      currentRangeLoop: audio.currentRangeLoop,
      playbackRate: audio.playbackRate,
      sleepMinutes: audio.sleepMinutes,
      repeatSettings,
      onSelectReciter: setReciter,
      onTogglePlayPause: audio.togglePlayPause,
      onStop: audio.stop,
      onNext: audio.nextAyah,
      onPrev: audio.prevAyah,
      onChangeSpeed: audio.changePlaybackRate,
      onSetSleepTimer: audio.setSleepTimer,
      onChangeRepeatSettings: setRepeatSettings,
    });
  }, [
    registerQuranAudio,
    reciter,
    selectedSurah,
    startAyah,
    endAyah,
    audio.currentAyahIndex,
    audio.isPlaying,
    audio.isDelaying,
    audio.currentVerseRepeat,
    audio.currentRangeLoop,
    audio.playbackRate,
    audio.sleepMinutes,
    repeatSettings,
    setReciter,
    audio.togglePlayPause,
    audio.stop,
    audio.nextAyah,
    audio.prevAyah,
    audio.changePlaybackRate,
    audio.setSleepTimer,
    setRepeatSettings,
  ]);

  useEffect(() => {
    return () => {
      unregisterQuranAudio();
    };
  }, [unregisterQuranAudio]);

  const handleSelectReviewItem = (record: HifdhRecord) => {
    setSelectedSurah(record.surahNumber);
    setStartAyah(record.ayahStart);
    setEndAyah(record.ayahEnd);
    setActiveTab('reader');
  };

  const [memorizationPlan, setMemorizationPlan] = useState<KhatmahPlan | null>(() => {
    try {
      const saved = localStorage.getItem('quran_khatmah_plan_v1');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [readingWird, setReadingWird] = useState<ReadingWirdPlan>(() => {
    try {
      const saved = localStorage.getItem('quran_reading_wird_v1');
      return saved ? JSON.parse(saved) : { currentPage: 1, pagesPerDay: 4, streakDays: 0 };
    } catch {
      return { currentPage: 1, pagesPerDay: 4, streakDays: 0 };
    }
  });

  useEffect(() => {
    const handleStorageUpdate = () => {
      try {
        const pSaved = localStorage.getItem('quran_khatmah_plan_v1');
        if (pSaved) setMemorizationPlan(JSON.parse(pSaved));
        const rSaved = localStorage.getItem('quran_reading_wird_v1');
        if (rSaved) setReadingWird(JSON.parse(rSaved));

        const mSaved = localStorage.getItem('quran_memorization_marker_v1');
        if (mSaved) setMemorizationMarker(JSON.parse(mSaved));

        const rdSaved = localStorage.getItem('quran_reading_marker_v1');
        if (rdSaved) setReadingMarker(JSON.parse(rdSaved));
      } catch {}
    };

    window.addEventListener('storage', handleStorageUpdate);
    window.addEventListener('quran_plan_updated', handleStorageUpdate);
    return () => {
      window.removeEventListener('storage', handleStorageUpdate);
      window.removeEventListener('quran_plan_updated', handleStorageUpdate);
    };
  }, []);

  const [memorizationMarker, setMemorizationMarker] = useState<{ surahNumber: number; ayahNumber: number; page: number }>(() => {
    try {
      const saved = localStorage.getItem('quran_memorization_marker_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    const page = memorizationPlan ? memorizationPlan.currentPage : 575; // Default to Al-Muddaththir ص 575
    const surah = SURAHS.find((s, idx) => {
      const nextS = SURAHS[idx + 1];
      const pageEnd = nextS ? nextS.pageStart - 1 : 604;
      return s.pageStart <= page && page <= pageEnd;
    }) || SURAHS[73];
    return { surahNumber: surah.id, ayahNumber: 1, page };
  });

  const [readingMarker, setReadingMarker] = useState<{ surahNumber: number; ayahNumber: number; page: number }>(() => {
    try {
      const saved = localStorage.getItem('quran_reading_marker_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    const page = readingWird ? readingWird.currentPage : 1;
    const surah = SURAHS.find((s, idx) => {
      const nextS = SURAHS[idx + 1];
      const pageEnd = nextS ? nextS.pageStart - 1 : 604;
      return s.pageStart <= page && page <= pageEnd;
    }) || SURAHS[0];
    return { surahNumber: surah.id, ayahNumber: 1, page };
  });

  const handleOpenReaderFromKhatmah = (page: number, surahNumber?: number) => {
    const targetSurah = surahNumber || getSurahForPage(page).id;
    setSelectedSurah(targetSurah);
    try {
      localStorage.setItem('quran_active_page_v1', page.toString());
      localStorage.setItem('quran_last_position_v1', JSON.stringify({ activeTab: 'reader', selectedSurah: targetSurah }));
      window.dispatchEvent(new Event('quran_active_page_updated'));
    } catch {}
    setActiveTab('reader');
  };

  const handleSetMemorizationMarker = (surahNumber: number, ayahNumber: number, page: number) => {
    const marker = { surahNumber, ayahNumber, page };
    setMemorizationMarker(marker);
    try {
      localStorage.setItem('quran_memorization_marker_v1', JSON.stringify(marker));
      localStorage.setItem('quran_active_page_v1', page.toString());
      if (memorizationPlan) {
        const updated = { ...memorizationPlan, currentPage: page };
        setMemorizationPlan(updated);
        localStorage.setItem('quran_khatmah_plan_v1', JSON.stringify(updated));
      }
      window.dispatchEvent(new Event('quran_active_page_updated'));
      window.dispatchEvent(new Event('quran_plan_updated'));
    } catch {}

    const surahName = SURAHS.find((s) => s.id === surahNumber)?.name || `سورة ${surahNumber}`;
    const memHabit = linkedHabits.find(
      (h) => /memoriz|حفظ|تحفيظ|تسميع|تثبيت/i.test(h.title) && !/ورد|تلاوة|قراءة|reading|tilawah/i.test(h.title)
    ) || linkedHabits.find((h) => /memoriz|حفظ|تحفيظ|تسميع|تثبيت/i.test(h.title));

    if (memHabit) {
      if (onUpdateHabitDescription) {
        onUpdateHabitDescription(
          memHabit.id,
          `آخر موضع حفظ: سورة ${surahName} (الآية ${ayahNumber}) • صفحة ${page}`
        );
      }
      if (!memHabit.is_completed_today && onToggleHabit) {
        // skipQuranAdvance: currentPage was just set explicitly above (to `page`) — without
        // this, completing the habit would independently re-advance the same plan a second
        // time, silently landing on the wrong page (the reported "sometimes off by one" bug).
        onToggleHabit(memHabit.id, true, true);
      }
    }
  };

  const handleSetReadingMarker = (surahNumber: number, ayahNumber: number, page: number) => {
    const marker = { surahNumber, ayahNumber, page };
    setReadingMarker(marker);
    try {
      localStorage.setItem('quran_reading_marker_v1', JSON.stringify(marker));
      localStorage.setItem('quran_active_page_v1', page.toString());
      if (readingWird) {
        const updated = { ...readingWird, currentPage: page };
        setReadingWird(updated);
        localStorage.setItem('quran_reading_wird_v1', JSON.stringify(updated));
      }
      window.dispatchEvent(new Event('quran_active_page_updated'));
      window.dispatchEvent(new Event('quran_plan_updated'));
    } catch {}

    const surahName = SURAHS.find((s) => s.id === surahNumber)?.name || `سورة ${surahNumber}`;
    const readingHabit = linkedHabits.find(
      (h) => /ورد|تلاوة|قراءة|reading|tilawah/i.test(h.title) && !/حفظ|memoriz|تحفيظ|تسميع/i.test(h.title)
    );
    if (readingHabit) {
      if (onUpdateHabitDescription) {
        onUpdateHabitDescription(
          readingHabit.id,
          `آخر موضع تلاوة: سورة ${surahName} (الآية ${ayahNumber}) • صفحة ${page}`
        );
      }
      if (!readingHabit.is_completed_today && onToggleHabit) {
        // skipQuranAdvance: currentPage was just set explicitly above — see matching
        // comment in handleSetMemorizationMarker.
        onToggleHabit(readingHabit.id, true, true);
      }
    }
  };

  const memorizationPage = memorizationPlan ? memorizationPlan.currentPage : memorizationMarker.page;
  const memorizationEndPage = memorizationPlan
    ? memorizationPlan.direction === 'reverse'
      ? Math.max(memorizationPlan.endPage, memorizationPlan.currentPage - memorizationPlan.pagesPerDay)
      : Math.min(memorizationPlan.endPage, memorizationPlan.currentPage + memorizationPlan.pagesPerDay)
    : undefined;

  const readingPage = readingWird ? readingWird.currentPage : readingMarker.page;
  const readingEndPage = readingWird ? Math.min(604, readingWird.currentPage + readingWird.pagesPerDay) : undefined;

  const handleSyncMemorization = () => {
    setSelectedSurah(memorizationMarker.surahNumber);
    audio.setCurrentAyahIndex(memorizationMarker.ayahNumber);
    setStartAyah(memorizationMarker.ayahNumber);
    setEndAyah(Math.min(memorizationMarker.ayahNumber + 4, SURAHS.find(s => s.id === memorizationMarker.surahNumber)?.versesCount || 7));
    try {
      localStorage.setItem('quran_active_page_v1', memorizationMarker.page.toString());
      window.dispatchEvent(new Event('quran_active_page_updated'));
    } catch {}
    setActiveTab('reader');
  };

  const handleSyncReading = () => {
    setSelectedSurah(readingMarker.surahNumber);
    audio.setCurrentAyahIndex(readingMarker.ayahNumber);
    setStartAyah(readingMarker.ayahNumber);
    setEndAyah(Math.min(readingMarker.ayahNumber + 4, SURAHS.find(s => s.id === readingMarker.surahNumber)?.versesCount || 7));
    try {
      localStorage.setItem('quran_active_page_v1', readingMarker.page.toString());
      window.dispatchEvent(new Event('quran_active_page_updated'));
    } catch {}
    setActiveTab('reader');
  };

  // Check URL params or lifeos:openQuran event for deep linking to specific Wird / Page
  useEffect(() => {
    const handleOpenQuran = (e?: any) => {
      let targetPage = e?.detail?.page;
      let targetSurah = e?.detail?.surah;
      let targetAyah = e?.detail?.ayah;
      let targetMode = e?.detail?.mode;
      let targetTab = e?.detail?.tab;

      // Check URL query parameters if event details are missing
      if (!targetPage && !targetSurah && typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const p = params.get('page');
        const s = params.get('surah');
        const a = params.get('ayah');
        const m = params.get('mode');
        const t = params.get('tab');
        if (p) targetPage = Number(p);
        if (s) targetSurah = Number(s);
        if (a) targetAyah = Number(a);
        if (m) targetMode = m;
        if (t) targetTab = t;

        // Clean up URL search params so tab toggling isn't re-routed on re-renders
        if (p || s || a || m || t) {
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {}
        }
      }

      if (targetTab && (targetTab === 'reader' || targetTab === 'khatmah' || targetTab === 'revision')) {
        setActiveTab(targetTab);
      }

      if (targetMode === 'memorization') {
        const mSaved = localStorage.getItem('quran_memorization_marker_v1');
        const marker = mSaved ? JSON.parse(mSaved) : null;
        targetPage = targetPage || marker?.page || (memorizationPlan ? memorizationPlan.currentPage : 575);
        targetSurah = targetSurah || marker?.surahNumber;
        targetAyah = targetAyah || marker?.ayahNumber || 1;
      } else if (targetMode === 'reading') {
        const rSaved = localStorage.getItem('quran_reading_marker_v1');
        const marker = rSaved ? JSON.parse(rSaved) : null;
        targetPage = targetPage || marker?.page || (readingWird ? readingWird.currentPage : 1);
        targetSurah = targetSurah || marker?.surahNumber;
        targetAyah = targetAyah || marker?.ayahNumber || 1;
      }

      if (targetPage) {
        localStorage.setItem('quran_active_page_v1', targetPage.toString());
        if (!targetSurah) {
          const found = SURAHS.find((s, idx) => {
            const nextS = SURAHS[idx + 1];
            const pageEnd = nextS ? nextS.pageStart - 1 : 604;
            return s.pageStart <= targetPage && targetPage <= pageEnd;
          });
          targetSurah = found?.id;
        }
      }

      if (targetSurah) {
        setSelectedSurah(targetSurah);
      }

      if (targetAyah) {
        audio.setCurrentAyahIndex(targetAyah);
        setStartAyah(targetAyah);
        setEndAyah(Math.min(targetAyah + 4, SURAHS.find((s) => s.id === (targetSurah || selectedSurah))?.versesCount || 7));
      }

      if (targetPage || targetSurah || targetAyah) {
        window.dispatchEvent(new Event('quran_active_page_updated'));
      }
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('page') || params.get('surah') || params.get('tab') || params.get('mode')) {
        handleOpenQuran();
      }
    }

    window.addEventListener('lifeos:openQuran', handleOpenQuran);
    return () => {
      window.removeEventListener('lifeos:openQuran', handleOpenQuran);
    };
  }, []);

  return (
    <div dir="rtl" className="flex flex-col font-arabic-body text-right">
      {headerSlot &&
        createPortal(
          <div role="tablist" aria-label="أقسام المصحف" className="flex font-arabic-title">
            {([
              { id: 'reader' as const, label: 'المصحف' },
              { id: 'khatmah' as const, label: 'الختمة' },
              { id: 'revision' as const, label: 'المراجعة' },
            ]).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => openTab(id)}
                className={`h-14 border-b-2 px-3 text-base font-bold cursor-pointer ${
                  activeTab === id ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>,
          headerSlot
        )}

      {/* Main Content Body */}
      <main
        className={`flex-1 max-w-6xl w-full mx-auto pb-32 md:pb-40 text-right ${
          activeTab === 'reader' ? 'px-2 sm:px-4 md:px-6 space-y-3' : 'p-4 md:p-6 space-y-6'
        }`}
      >
        {activeTab === 'khatmah' && (
          <KhatmahPlannerView
            linkedTasks={linkedTasks}
            linkedHabits={linkedHabits}
            linkedEvents={linkedEvents}
            onToggleTask={onToggleTask}
            onToggleHabit={onToggleHabit}
            onUpdateHabitDescription={onUpdateHabitDescription}
            onCreateTask={onCreateQuranTask}
            onCreateHalqahNote={onCreateHalqahNote}
            onOpenReader={handleOpenReaderFromKhatmah}
          />
        )}

        {activeTab === 'reader' && (
          <QuranReaderView
            surahNumber={selectedSurah}
            onSelectSurah={handleSurahChange}
            currentAyahIndex={audio.currentAyahIndex}
            onSelectAyah={audio.setCurrentAyahIndex}
            startAyah={startAyah}
            endAyah={endAyah}
            onStartAyahChange={setStartAyah}
            onEndAyahChange={setEndAyah}
            isAudioPlaying={audio.isPlaying}
            isDelaying={audio.isDelaying}
            repeatSettings={repeatSettings}
            onChangeRepeatSettings={setRepeatSettings}
            onGradeVerse={(grade) =>
              memorizerStore.reviewRecord(selectedSurah, startAyah, endAyah, grade)
            }
            onMarkMemorized={(surahNum, sAyah, eAyah) => {
              const targetSurah = surahNum ?? selectedSurah;
              const targetStart = sAyah ?? startAyah;
              const targetEnd = eAyah ?? endAyah;
              const existing = memorizerStore.getVerseMastery(targetSurah, targetStart);
              const nextStatus = existing?.status === 'memorized' ? 'reviewing' : 'memorized';
              memorizerStore.updateRecordStatus(targetSurah, targetStart, targetEnd, nextStatus);
            }}
            getVerseMastery={memorizerStore.getVerseMastery}
            memorizationPage={memorizationPage}
            memorizationEndPage={memorizationEndPage}
            readingPage={readingPage}
            readingEndPage={readingEndPage}
            memorizationMarker={memorizationMarker}
            readingMarker={readingMarker}
            onSetMemorizationMarker={handleSetMemorizationMarker}
            onSetReadingMarker={handleSetReadingMarker}
            onSyncMemorization={handleSyncMemorization}
            onSyncReading={handleSyncReading}
            onOpenHalqahNote={() => openTab('khatmah')}
            onBookmarkAyah={onBookmarkAyah}
            onTogglePlayPause={audio.togglePlayPause}
            onPauseAudio={audio.pause}
            onNextAyah={audio.nextAyah}
            onPrevAyah={audio.prevAyah}
            reciter={reciter}
            onSelectReciter={setReciter}
            reciterName={reciter.name}
            sleepMinutes={audio.sleepMinutes}
            onCreateHalqahNote={onCreateHalqahNote}
            isFullscreen={readerFullscreen}
            onFullscreenChange={setReaderFullscreen}
          />
        )}

        {activeTab === 'revision' && (
          <RevisionScheduler
            dueReviews={memorizerStore.dueReviews}
            allRecords={memorizerStore.records}
            onSelectReview={handleSelectReviewItem}
            onGradeReview={memorizerStore.reviewRecord}
          />
        )}
      </main>
    </div>
  );
};
