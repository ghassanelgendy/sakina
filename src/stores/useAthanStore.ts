import { create } from 'zustand';
import { CITIES, DEFAULT_CITY, type CalculationMethodId, type CityOption } from '../data/cities';

export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PrayerAlertMode = 'full_athan' | 'short_alert' | 'silent';
export type MadhabId = 'Shafi' | 'Hanafi';

export interface PrayerAdjustments {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export interface AthanSettingsState {
  city: CityOption;
  customCoords: { lat: number; lng: number; label: string; tz: string } | null;
  useGps: boolean;
  calculationMethod: CalculationMethodId;
  madhab: MadhabId;
  adjustments: PrayerAdjustments;
  prayerAlerts: Record<PrayerId, PrayerAlertMode>;
  notificationsEnabled: boolean;
  autoPlayInApp: boolean;

  setCity: (city: CityOption) => void;
  setCustomCoords: (place: { lat: number; lng: number; label: string; tz: string; method?: CalculationMethodId }) => void;
  setCalculationMethod: (method: CalculationMethodId) => void;
  setMadhab: (madhab: MadhabId) => void;
  setAdjustment: (prayer: PrayerId, minutes: number) => void;
  resetAdjustments: () => void;
  setPrayerAlert: (prayer: PrayerId, mode: PrayerAlertMode) => void;
  cyclePrayerAlert: (prayer: PrayerId) => PrayerAlertMode;
  setNotificationsEnabled: (enabled: boolean) => void;
  setAutoPlayInApp: (enabled: boolean) => void;
}

const STORAGE_KEY = 'sakina_athan_settings_v1';

const DEFAULT_ADJUSTMENTS: PrayerAdjustments = {
  fajr: 0,
  sunrise: 0,
  dhuhr: 0,
  asr: 0,
  maghrib: 0,
  isha: 0,
};

const DEFAULT_ALERTS: Record<PrayerId, PrayerAlertMode> = {
  fajr: 'full_athan',
  sunrise: 'silent',
  dhuhr: 'full_athan',
  asr: 'full_athan',
  maghrib: 'full_athan',
  isha: 'full_athan',
};

function loadPersisted(): Partial<AthanSettingsState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const cityMatch = parsed.city?.id ? CITIES.find((c) => c.id === parsed.city.id) : undefined;
    return {
      city: cityMatch ?? parsed.city ?? DEFAULT_CITY,
      customCoords: parsed.customCoords ?? null,
      useGps: Boolean(parsed.useGps),
      calculationMethod: parsed.calculationMethod ?? DEFAULT_CITY.method,
      madhab: parsed.madhab === 'Hanafi' ? 'Hanafi' : 'Shafi',
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...(parsed.adjustments || {}) },
      prayerAlerts: { ...DEFAULT_ALERTS, ...(parsed.prayerAlerts || {}) },
      notificationsEnabled: typeof parsed.notificationsEnabled === 'boolean' ? parsed.notificationsEnabled : false,
      autoPlayInApp: typeof parsed.autoPlayInApp === 'boolean' ? parsed.autoPlayInApp : true,
    };
  } catch {
    return {};
  }
}

function savePersisted(state: AthanSettingsState) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        city: state.city,
        customCoords: state.customCoords,
        useGps: state.useGps,
        calculationMethod: state.calculationMethod,
        madhab: state.madhab,
        adjustments: state.adjustments,
        prayerAlerts: state.prayerAlerts,
        notificationsEnabled: state.notificationsEnabled,
        autoPlayInApp: state.autoPlayInApp,
      }),
    );
  } catch {
    // Ignore quota errors
  }
}

const initial = loadPersisted();

export const useAthanStore = create<AthanSettingsState>((set, get) => ({
  city: initial.city ?? DEFAULT_CITY,
  customCoords: initial.customCoords ?? null,
  useGps: initial.useGps ?? false,
  calculationMethod: initial.calculationMethod ?? DEFAULT_CITY.method,
  madhab: initial.madhab ?? 'Shafi',
  adjustments: initial.adjustments ?? DEFAULT_ADJUSTMENTS,
  prayerAlerts: initial.prayerAlerts ?? DEFAULT_ALERTS,
  notificationsEnabled: initial.notificationsEnabled ?? false,
  autoPlayInApp: initial.autoPlayInApp ?? true,

  setCity: (city) => {
    set({
      city,
      customCoords: null,
      useGps: false,
      calculationMethod: city.method,
    });
    savePersisted(get());
  },

  setCustomCoords: ({ method, ...customCoords }) => {
    set((s) => ({ customCoords, useGps: true, calculationMethod: method ?? s.calculationMethod }));
    savePersisted(get());
  },

  setCalculationMethod: (calculationMethod) => {
    set({ calculationMethod });
    savePersisted(get());
  },

  setMadhab: (madhab) => {
    set({ madhab });
    savePersisted(get());
  },

  setAdjustment: (prayer, minutes) => {
    const clamped = Math.max(-30, Math.min(30, Math.round(minutes)));
    set((s) => ({ adjustments: { ...s.adjustments, [prayer]: clamped } }));
    savePersisted(get());
  },

  resetAdjustments: () => {
    set({ adjustments: { ...DEFAULT_ADJUSTMENTS } });
    savePersisted(get());
  },

  setPrayerAlert: (prayer, mode) => {
    set((s) => ({ prayerAlerts: { ...s.prayerAlerts, [prayer]: mode } }));
    savePersisted(get());
  },

  cyclePrayerAlert: (prayer) => {
    const order: PrayerAlertMode[] = ['full_athan', 'short_alert', 'silent'];
    const current = get().prayerAlerts[prayer];
    const next = order[(order.indexOf(current) + 1) % order.length];
    set((s) => ({ prayerAlerts: { ...s.prayerAlerts, [prayer]: next } }));
    savePersisted(get());
    return next;
  },

  setNotificationsEnabled: (notificationsEnabled) => {
    set({ notificationsEnabled });
    savePersisted(get());
  },

  setAutoPlayInApp: (autoPlayInApp) => {
    set({ autoPlayInApp });
    savePersisted(get());
  },
}));
