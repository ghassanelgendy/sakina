import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
  Qibla,
  type CalculationParameters,
} from 'adhan';
import type { CalculationMethodId } from '../data/cities';
import type { AthanSettingsState, PrayerAlertMode, PrayerId } from '../stores/useAthanStore';

export const PRAYER_LABELS_AR: Record<PrayerId, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export const CALCULATION_METHODS: { id: CalculationMethodId; labelAr: string }[] = [
  { id: 'UmmAlQura', labelAr: 'أم القرى (مكة المكرمة)' },
  { id: 'Egyptian', labelAr: 'الهيئة المصرية العامة للمساحة' },
  { id: 'MuslimWorldLeague', labelAr: 'رابطة العالم الإسلامي' },
  { id: 'Dubai', labelAr: 'دبي / الإمارات' },
  { id: 'Qatar', labelAr: 'قطر' },
  { id: 'Kuwait', labelAr: 'الكويت' },
  { id: 'Turkey', labelAr: 'ديانت (تركيا)' },
  { id: 'Karachi', labelAr: 'جامعة العلوم الإسلامية بكراتشي' },
  { id: 'NorthAmerica', labelAr: 'ISNA (أمريكا الشمالية)' },
  { id: 'MoonsightingCommittee', labelAr: 'لجنة رؤية الهلال' },
  { id: 'Singapore', labelAr: 'سنغافورة / ماليزيا / إندونيسيا' },
  { id: 'Tehran', labelAr: 'طهران' },
];

export const ALERT_MODE_LABELS_AR: Record<PrayerAlertMode, string> = {
  full_athan: 'أذان كامل',
  short_alert: 'تنبيه قصير',
  silent: 'صامت',
};

export const ORDERED_PRAYERS: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function buildCalculationParams(
  methodId: CalculationMethodId,
  madhab: 'Shafi' | 'Hanafi',
  coords: Coordinates,
  adjustments: AthanSettingsState['adjustments'],
): CalculationParameters {
  let params: CalculationParameters;
  switch (methodId) {
    case 'UmmAlQura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'Egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'MuslimWorldLeague':
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 'Karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'NorthAmerica':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'Dubai':
      params = CalculationMethod.Dubai();
      break;
    case 'Qatar':
      params = CalculationMethod.Qatar();
      break;
    case 'Kuwait':
      params = CalculationMethod.Kuwait();
      break;
    case 'Turkey':
      params = CalculationMethod.Turkey();
      break;
    case 'Singapore':
      params = CalculationMethod.Singapore();
      break;
    case 'Tehran':
      params = CalculationMethod.Tehran();
      break;
    case 'MoonsightingCommittee':
      params = CalculationMethod.MoonsightingCommittee();
      break;
    default:
      params = CalculationMethod.UmmAlQura();
  }

  params.madhab = madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.recommended(coords);
  params.adjustments = {
    fajr: adjustments.fajr,
    sunrise: adjustments.sunrise,
    dhuhr: adjustments.dhuhr,
    asr: adjustments.asr,
    maghrib: adjustments.maghrib,
    isha: adjustments.isha,
  };
  return params;
}

export function getActiveLocation(settings: Pick<AthanSettingsState, 'city' | 'customCoords' | 'useGps'>) {
  if (settings.useGps && settings.customCoords) {
    return {
      lat: settings.customCoords.lat,
      lng: settings.customCoords.lng,
      label: settings.customCoords.label,
      tz: settings.customCoords.tz || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    };
  }
  return {
    lat: settings.city.lat,
    lng: settings.city.lng,
    label: `${settings.city.nameAr}، ${settings.city.countryAr}`,
    tz: settings.city.tz,
  };
}

function isValidDate(d: Date): boolean {
  return d instanceof Date && Number.isFinite(d.getTime());
}

/** Extracts calendar (year, month, day) in the target IANA timezone and shifts by dayOffset safely across DST. */
function dateForZoneOffset(now: Date, timeZone: string, dayOffset: number): Date {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return new Date(Date.UTC(y, m - 1, d + dayOffset, 12, 0, 0));
    }
  } catch {
    // Fallback to local noon offset
  }
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, 12, 0, 0);
}

export function formatPrayerTimeAr(date: Date, timeZone: string): string {
  if (!isValidDate(date)) return '—';
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  }
}

export function formatHijriDateAr(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(date);
  } catch {
    try {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
    } catch {
      return '';
    }
  }
}

export function formatGregorianDateAr(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  }
}

export function formatCountdown(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface ComputedPrayerRow {
  id: PrayerId;
  labelAr: string;
  time: Date;
  formattedTime: string;
  status: 'passed' | 'current' | 'next';
  alertMode: PrayerAlertMode;
}

export interface PrayerSummary {
  locationLabel: string;
  timeZone: string;
  lat: number;
  lng: number;
  prayers: ComputedPrayerRow[];
  nextPrayer: { id: PrayerId; labelAr: string; time: Date; formattedTime: string; isTomorrow: boolean };
  currentPrayerId: PrayerId | null;
  remainingMs: number;
  progressFraction: number;
  qiblaDegrees: number;
  hijriDateAr: string;
  gregorianDateAr: string;
}

export function getTodayPrayerSummary(
  settings: Pick<
    AthanSettingsState,
    'city' | 'customCoords' | 'useGps' | 'calculationMethod' | 'madhab' | 'adjustments' | 'prayerAlerts'
  >,
  now: Date = new Date(),
): PrayerSummary {
  const loc = getActiveLocation(settings);
  const coords = new Coordinates(loc.lat, loc.lng);
  const params = buildCalculationParams(settings.calculationMethod, settings.madhab, coords, settings.adjustments);

  const todayRef = dateForZoneOffset(now, loc.tz, 0);
  const tomorrowRef = dateForZoneOffset(now, loc.tz, 1);
  const yesterdayRef = dateForZoneOffset(now, loc.tz, -1);

  const todayTimes = new PrayerTimes(coords, todayRef, params);
  const tomorrowTimes = new PrayerTimes(coords, tomorrowRef, params);
  const yesterdayTimes = new PrayerTimes(coords, yesterdayRef, params);

  const timesMap: Record<PrayerId, Date> = {
    fajr: todayTimes.fajr,
    sunrise: todayTimes.sunrise,
    dhuhr: todayTimes.dhuhr,
    asr: todayTimes.asr,
    maghrib: todayTimes.maghrib,
    isha: todayTimes.isha,
  };

  const nowMs = now.getTime();

  // Determine next prayer & previous prayer (handles post-Isha rollover & polar Invalid Date safely)
  let nextPrayerId: PrayerId | null = null;
  for (const id of ORDERED_PRAYERS) {
    const t = timesMap[id];
    if (isValidDate(t) && t.getTime() > nowMs) {
      nextPrayerId = id;
      break;
    }
  }

  let isTomorrow = false;
  let nextTime: Date;
  let prevTime: Date;
  let currentPrayerId: PrayerId | null = null;

  if (nextPrayerId !== null) {
    nextTime = timesMap[nextPrayerId];
    const nextIdx = ORDERED_PRAYERS.indexOf(nextPrayerId);
    if (nextIdx === 0) {
      prevTime = yesterdayTimes.isha;
      currentPrayerId = 'isha';
    } else {
      currentPrayerId = ORDERED_PRAYERS[nextIdx - 1];
      prevTime = timesMap[currentPrayerId];
    }
  } else {
    // Past Isha (or polar day/night) -> next valid prayer tomorrow (or fallback noon)
    nextPrayerId = 'fajr';
    nextTime = isValidDate(tomorrowTimes.fajr) ? tomorrowTimes.fajr : tomorrowTimes.dhuhr;
    prevTime = isValidDate(timesMap.isha) ? timesMap.isha : timesMap.dhuhr;
    currentPrayerId = 'isha';
    isTomorrow = true;
  }

  const timesValid = isValidDate(nextTime) && isValidDate(prevTime);
  const totalWindowMs = timesValid ? Math.max(1, nextTime.getTime() - prevTime.getTime()) : 1;
  const elapsedMs = timesValid ? Math.max(0, Math.min(totalWindowMs, nowMs - prevTime.getTime())) : 0;
  const progressFraction = timesValid ? elapsedMs / totalWindowMs : 0;
  const remainingMs = isValidDate(nextTime) ? Math.max(0, nextTime.getTime() - nowMs) : 0;

  const prayers: ComputedPrayerRow[] = ORDERED_PRAYERS.map((id) => {
    const t = timesMap[id];
    return {
      id,
      labelAr: PRAYER_LABELS_AR[id],
      time: t,
      formattedTime: formatPrayerTimeAr(t, loc.tz),
      status:
        !isTomorrow && id === nextPrayerId
          ? 'next'
          : !isTomorrow && id === currentPrayerId
            ? 'current'
            : 'passed',
      alertMode: settings.prayerAlerts[id],
    };
  });

  const qiblaDegrees = Math.round(Qibla(coords) * 10) / 10;

  return {
    locationLabel: loc.label,
    timeZone: loc.tz,
    lat: loc.lat,
    lng: loc.lng,
    prayers,
    nextPrayer: {
      id: nextPrayerId,
      labelAr: PRAYER_LABELS_AR[nextPrayerId],
      time: nextTime,
      formattedTime: formatPrayerTimeAr(nextTime, loc.tz),
      isTomorrow,
    },
    currentPrayerId,
    remainingMs,
    progressFraction,
    qiblaDegrees,
    hijriDateAr: formatHijriDateAr(now, loc.tz),
    gregorianDateAr: formatGregorianDateAr(now, loc.tz),
  };
}

export function getUpcomingPrayersForSchedule(
  settings: Pick<
    AthanSettingsState,
    'city' | 'customCoords' | 'useGps' | 'calculationMethod' | 'madhab' | 'adjustments' | 'prayerAlerts'
  >,
  days = 7,
): { id: number; prayer: PrayerId; labelAr: string; at: Date; mode: PrayerAlertMode }[] {
  const loc = getActiveLocation(settings);
  const coords = new Coordinates(loc.lat, loc.lng);
  const params = buildCalculationParams(settings.calculationMethod, settings.madhab, coords, settings.adjustments);
  const now = new Date();
  const nowMs = now.getTime();
  const out: { id: number; prayer: PrayerId; labelAr: string; at: Date; mode: PrayerAlertMode }[] = [];
  const notifPrayers: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  let notifId = 1000;

  for (let d = 0; d < days; d++) {
    const dayDate = dateForZoneOffset(now, loc.tz, d);
    const pt = new PrayerTimes(coords, dayDate, params);
    const map: Record<PrayerId, Date> = {
      fajr: pt.fajr,
      sunrise: pt.sunrise,
      dhuhr: pt.dhuhr,
      asr: pt.asr,
      maghrib: pt.maghrib,
      isha: pt.isha,
    };
    for (const p of notifPrayers) {
      const mode = settings.prayerAlerts[p];
      if (mode === 'silent') continue;
      const at = map[p];
      if (!isValidDate(at) || at.getTime() <= nowMs + 5000) continue;
      out.push({
        id: notifId++,
        prayer: p,
        labelAr: PRAYER_LABELS_AR[p],
        at,
        mode,
      });
    }
  }
  return out;
}
