import { create } from 'zustand';
import type { Reciter, RepeatSettings } from '../quran/types/quran';
import type {
  LoadProgress,
  RecitationMistake,
  TilawaCacheSummary,
  TilawaModelInfo,
  TilawaTierPreference,
  TrackerState,
  WordRef,
} from '../lib/tilawaRecitation';
import type { RecitationScope, WordAppearanceStyle } from '../quran/hooks/useTilawaReading';

export type MushafExperienceMode = 'reading' | 'listening';

export interface QuranVoiceControls {
  mode: MushafExperienceMode;
  onModeChange: (mode: MushafExperienceMode) => void;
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
}

export interface QuranAudioControls {
  reciter: Reciter;
  surahNumber: number;
  surahName?: string;
  versesCount?: number;
  startAyah: number;
  endAyah: number;
  onChangeRange?: (startAyah: number, endAyah: number) => void;
  currentAyahIndex: number;
  isPlaying: boolean;
  isDelaying: boolean;
  currentVerseRepeat: number;
  currentRangeLoop: number;
  playbackRate: number;
  sleepMinutes?: number;
  repeatSettings: RepeatSettings;
  onSelectReciter: (reciter: Reciter) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onNext: () => void;
  onPrev: () => void;
  onChangeSpeed: (speed: number) => void;
  onSetSleepTimer?: (minutes: number) => void;
  onChangeRepeatSettings: (settings: RepeatSettings) => void;
}

/** The Quran screen publishes its controls here; the bar at the bottom of the app shows them. */
interface AudioState {
  quranState: QuranAudioControls | null;
  quranVoiceState: QuranVoiceControls | null;
  registerQuranAudio: (controls: QuranAudioControls) => void;
  unregisterQuranAudio: () => void;
  registerQuranVoice: (controls: QuranVoiceControls) => void;
  unregisterQuranVoice: () => void;
}

export const useAudioStore = create<AudioState>((set) => ({
  quranState: null,
  quranVoiceState: null,
  registerQuranAudio: (quranState) => set({ quranState }),
  unregisterQuranAudio: () => set({ quranState: null }),
  registerQuranVoice: (quranVoiceState) => set({ quranVoiceState }),
  unregisterQuranVoice: () => set({ quranVoiceState: null }),
}));
