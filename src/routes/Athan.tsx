import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Geolocation } from '@capacitor/geolocation';
import { Capacitor } from '@capacitor/core';
import {
  Bell,
  BellOff,
  Check,
  LocateFixed,
  MapPin,
  Minus,
  Play,
  Plus,
  Search,
  Settings2,
  Square,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Volume2,
  X,
  Loader2,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { CITIES, type CalculationMethodId } from '../data/cities';
import { stripTashkeel } from '../hooks/useAzkar';
import { useAthanStore, type PrayerAlertMode, type PrayerId } from '../stores/useAthanStore';
import {
  ALERT_MODE_LABELS_AR,
  CALCULATION_METHODS,
  formatCountdown,
  getTodayPrayerSummary,
  ORDERED_PRAYERS,
  PRAYER_LABELS_AR,
} from '../services/athanEngine';
import {
  checkAthanPermission,
  checkExactAlarmGranted,
  playAthanAudio,
  promptExactAlarmSetting,
  requestAthanPermissions,
  scheduleUpcomingAthanNotifications,
  stopAthanAudio,
} from '../services/athanNotifications';
import { QiblaCompass } from '../components/athan/QiblaCompass';
import { hapticImpact, hapticNotification } from '../lib/native';
import { animateSheetOpen, animateStaggerList, prefersReducedMotion } from '../lib/motion';

const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const PRAYER_ICONS: Record<PrayerId, typeof Sun> = {
  fajr: Moon,
  sunrise: Sunrise,
  dhuhr: Sun,
  asr: Sun,
  maghrib: Sunset,
  isha: Moon,
};

function AlertModeIcon({ mode }: { mode: PrayerAlertMode }) {
  if (mode === 'full_athan') return <Volume2 size={16} />;
  if (mode === 'short_alert') return <Bell size={16} />;
  return <BellOff size={16} />;
}

export default function AthanRoute() {
  const store = useAthanStore();
  const [now, setNow] = useState(() => new Date());
  const [showCitySheet, setShowCitySheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isPlayingTest, setIsPlayingTest] = useState(false);
  const [scheduledCount, setScheduledCount] = useState<number | null>(null);
  const [permState, setPermState] = useState<'granted' | 'prompt' | 'denied'>('prompt');
  const [exactAlarmOk, setExactAlarmOk] = useState(true);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastTriggeredPrayerRef = useRef<string | null>(null);
  const cityBackdropRef = useRef<HTMLDivElement | null>(null);
  const cityCardRef = useRef<HTMLDivElement | null>(null);
  const settingsBackdropRef = useRef<HTMLDivElement | null>(null);
  const settingsCardRef = useRef<HTMLDivElement | null>(null);

  // Tick every second for accurate offline countdown + in-app Athan auto-play
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    const onVis = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    void checkAthanPermission().then(setPermState);
    void checkExactAlarmGranted().then(setExactAlarmOk);
  }, []);

  const summary = useMemo(
    () =>
      getTodayPrayerSummary(
        {
          city: store.city,
          customCoords: store.customCoords,
          useGps: store.useGps,
          calculationMethod: store.calculationMethod,
          madhab: store.madhab,
          adjustments: store.adjustments,
          prayerAlerts: store.prayerAlerts,
        },
        now,
      ),
    [
      store.city,
      store.customCoords,
      store.useGps,
      store.calculationMethod,
      store.madhab,
      store.adjustments,
      store.prayerAlerts,
      now,
    ],
  );

  // Trigger in-app Athan audio when prayer time arrives while app is foregrounded
  useEffect(() => {
    if (!store.autoPlayInApp) return;
    const nowMs = now.getTime();
    for (const p of summary.prayers) {
      if (p.alertMode === 'silent') continue;
      const diff = nowMs - p.time.getTime();
      if (diff >= 0 && diff < 3500) {
        const key = `${p.id}-${p.time.toDateString()}`;
        if (lastTriggeredPrayerRef.current !== key) {
          lastTriggeredPrayerRef.current = key;
          setIsPlayingTest(true);
          playAthanAudio(p.alertMode === 'full_athan' ? 'full' : 'short', () => {
            setIsPlayingTest(false);
          });
        }
      }
    }
  }, [now, summary.prayers, store.autoPlayInApp]);

  // Re-schedule native Android offline notifications whenever settings change
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void scheduleUpcomingAthanNotifications(store).then((res) => {
      setScheduledCount(res.scheduled);
    });
  }, [
    store.city,
    store.customCoords,
    store.useGps,
    store.calculationMethod,
    store.madhab,
    store.adjustments,
    store.prayerAlerts,
    store.notificationsEnabled,
  ]);

  // Cleanup any playing test Athan on unmount
  useEffect(() => () => stopAthanAudio(), []);

  // GSAP staggered entrance for prayer rows
  useGSAP(
    () => {
      if (!containerRef.current) return;
      animateStaggerList(containerRef.current, '.athan-stagger');
      if (!prefersReducedMotion()) {
        gsap.fromTo(
          '.athan-hero-card',
          { opacity: 0, y: 14, scale: 0.985 },
          { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out', clearProps: 'transform' },
        );
      }
    },
    { scope: containerRef },
  );

  useEffect(() => {
    if (showCitySheet) animateSheetOpen(cityBackdropRef.current, cityCardRef.current);
  }, [showCitySheet]);

  useEffect(() => {
    if (showSettingsSheet) animateSheetOpen(settingsBackdropRef.current, settingsCardRef.current);
  }, [showSettingsSheet]);

  const filteredCities = useMemo(() => {
    const q = stripTashkeel(citySearch);
    if (!q) return CITIES;
    return CITIES.filter(
      (c) => stripTashkeel(c.nameAr).includes(q) || stripTashkeel(c.countryAr).includes(q),
    );
  }, [citySearch]);

  const handleToggleNotifications = async () => {
    void hapticImpact('light');
    if (store.notificationsEnabled) {
      store.setNotificationsEnabled(false);
      return;
    }
    const perm = await requestAthanPermissions();
    setPermState(perm);
    if (perm === 'granted') {
      store.setNotificationsEnabled(true);
      void hapticNotification('success');
    }
  };

  const handleDetectGps = async () => {
    setLocating(true);
    setGpsError(null);
    try {
      let lat: number;
      let lng: number;
      if (Capacitor.isNativePlatform()) {
        const perm = await Geolocation.requestPermissions();
        if (perm.location !== 'granted' && perm.coarseLocation !== 'granted') {
          setGpsError('يرجى السماح بصلاحية الموقع أو اختيار مدينتك من القائمة.');
          setLocating(false);
          return;
        }
        const pos = await Geolocation.getCurrentPosition({ timeout: 10000, enableHighAccuracy: false });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } else if ('geolocation' in navigator) {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 }),
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } else {
        setGpsError('تحديد الموقع غير مدعوم على هذا الجهاز.');
        setLocating(false);
        return;
      }
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      store.setCustomCoords({
        lat,
        lng,
        label: `موقعي الحالي (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`,
        tz,
      });
      void hapticNotification('success');
      setShowCitySheet(false);
    } catch {
      setGpsError('تعذر تحديد الموقع تلقائياً. يمكنك اختيار مدينتك من القائمة أوفلاين.');
    } finally {
      setLocating(false);
    }
  };

  const handleToggleTestAthan = () => {
    void hapticImpact('medium');
    if (isPlayingTest) {
      stopAthanAudio();
      setIsPlayingTest(false);
    } else {
      setIsPlayingTest(true);
      playAthanAudio('full', () => setIsPlayingTest(false));
    }
  };

  const dashOffset = RING_CIRCUMFERENCE * (1 - Math.max(0.02, Math.min(1, summary.progressFraction)));

  return (
    <div ref={containerRef} dir="rtl" className="mx-auto w-full max-w-4xl space-y-5 px-4 pb-28 pt-4 sm:px-6 md:pb-14">
      {/* 1. Hero Solar Countdown Card (MD3 surface-container-high) */}
      <section className="athan-hero-card rounded-[28px] bg-[var(--md-sys-color-surface-container-high)] p-5 sm:p-7 space-y-5">
        <div className="flex flex-nowrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCitySheet(true)}
            className="inline-flex min-h-10 min-w-0 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] px-3 text-xs sm:text-sm font-bold text-foreground hover:bg-[var(--md-sys-color-surface-container-highest)] active:scale-[0.98] transition-all cursor-pointer"
          >
            <MapPin size={15} className="text-primary shrink-0" />
            <span className="truncate max-w-[140px] sm:max-w-xs">{summary.locationLabel}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTestAthan}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap',
                isPlayingTest
                  ? 'bg-destructive text-destructive-foreground'
                  : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
              )}
            >
              {isPlayingTest ? <Square size={12} className="fill-current" /> : <Play size={12} className="fill-current" />}
              <span>{isPlayingTest ? 'إيقاف الأذان' : 'تجربة الأذان'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettingsSheet(true)}
              aria-label="إعدادات الأذان والحساب"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container)] text-muted-foreground hover:text-foreground active:scale-95 transition-all cursor-pointer"
            >
              <Settings2 size={17} />
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          {/* Next Prayer Info */}
          <div className="text-center sm:text-right space-y-1.5 flex-1">
            <p className="text-xs font-semibold text-muted-foreground">
              {summary.nextPrayer.isTomorrow ? 'الصلاة القادمة (غداً)' : 'الصلاة القادمة'}
            </p>
            <h1 className="font-arabic-quran text-4xl sm:text-5xl font-bold text-foreground leading-tight">
              {summary.nextPrayer.labelAr}
            </h1>
            <p className="text-sm font-bold text-primary tabular-nums">
              {summary.nextPrayer.formattedTime}
            </p>
            <div className="pt-2 space-y-0.5 text-xs text-muted-foreground">
              {summary.hijriDateAr && <p className="font-semibold text-foreground/90">{summary.hijriDateAr}</p>}
              <p>{summary.gregorianDateAr}</p>
            </div>
          </div>

          {/* Circular Progress Arc Countdown */}
          <div className="relative flex size-36 sm:size-40 shrink-0 items-center justify-center">
            <svg viewBox="0 0 128 128" className="size-full -rotate-90" aria-hidden="true">
              <circle
                cx="64"
                cy="64"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="7"
                stroke="var(--md-sys-color-surface-container)"
              />
              <circle
                cx="64"
                cy="64"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="7"
                strokeLinecap="round"
                stroke="var(--md-sys-color-primary)"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.2, 0, 0, 1)' }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-semibold text-muted-foreground">المتبقي</span>
              <span className="text-lg sm:text-xl font-extrabold tabular-nums text-foreground tracking-tight" dir="ltr">
                {formatCountdown(summary.remainingMs)}
              </span>
            </div>
          </div>
        </div>

        {/* Offline Athan Notification Status Bar */}
        <div className="flex flex-nowrap items-center justify-between gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] px-3.5 py-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Bell size={18} className={store.notificationsEnabled ? 'text-primary shrink-0' : 'text-muted-foreground shrink-0'} />
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-bold text-foreground leading-snug">
                {store.notificationsEnabled ? 'تنبيهات الأذان مفعّلة بدون إنترنت' : 'فعّل تنبيهات الأذان التلقائية'}
              </p>
              <p className="text-[11px] sm:text-xs text-muted-foreground leading-snug mt-0.5">
                {Capacitor.isNativePlatform()
                  ? store.notificationsEnabled && scheduledCount !== null
                    ? exactAlarmOk
                      ? `مجدولة تلقائياً لـ ${scheduledCount} موعد صلاة خلال ٧ أيام قادمة`
                      : `مجدولة (${scheduledCount} موعد) — قد تتأخر قليلاً في وضع توفير الطاقة`
                    : permState === 'denied'
                      ? 'صلاحية الإشعارات مرفوضة من إعدادات الجهاز'
                      : 'تعمل حتى بدون إنترنت أو عند إغلاق التطبيق'
                  : 'يعمل الأذان داخل التطبيق أوفلاين، والتنبيهات الخلفية في نسخة Android'}
              </p>
              {Capacitor.isNativePlatform() && store.notificationsEnabled && !exactAlarmOk && (
                <button
                  type="button"
                  onClick={() => void promptExactAlarmSetting().then(setExactAlarmOk)}
                  className="mt-1 text-[11px] font-bold text-primary underline cursor-pointer"
                >
                  السماح بالمنبّه الدقيق
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleNotifications}
            className={cn(
              'min-h-10 shrink-0 rounded-full px-4 text-xs font-bold transition-all active:scale-95 cursor-pointer whitespace-nowrap',
              store.notificationsEnabled
                ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
            )}
          >
            {store.notificationsEnabled ? 'مفعّل' : 'تفعيل'}
          </button>
        </div>
      </section>

      {/* 2. Daily Prayer Schedule (MD3 Tonal List) */}
      <section className="space-y-2.5" aria-label="مواقيت الصلاة اليوم">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-bold text-foreground">مواقيت الصلاة اليوم</h2>
          <span className="text-xs text-muted-foreground">اضغط على الجرس لتغيير نوع التنبيه</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {summary.prayers.map((prayer) => {
            const Icon = PRAYER_ICONS[prayer.id];
            const isNext = prayer.status === 'next';
            return (
              <div
                key={prayer.id}
                className={cn(
                  'athan-stagger flex min-h-[68px] items-center justify-between gap-3 rounded-[20px] px-4 py-3 transition-colors',
                  isNext
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-low)] text-foreground',
                )}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-2xl',
                      isNext
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                        : 'bg-[var(--md-sys-color-surface-container-high)] text-primary',
                    )}
                  >
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold">{prayer.labelAr}</span>
                      {isNext && (
                        <span className="rounded-full bg-[var(--md-sys-color-primary)] px-2 py-0.5 text-[10px] font-bold text-[var(--md-sys-color-on-primary)]">
                          القادمة
                        </span>
                      )}
                    </div>
                    <span
                      className={cn(
                        'text-xs',
                        isNext ? 'text-[var(--md-sys-color-on-primary-container)]/80' : 'text-muted-foreground',
                      )}
                    >
                      {ALERT_MODE_LABELS_AR[prayer.alertMode]}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-base font-extrabold tabular-nums">{prayer.formattedTime}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = store.cyclePrayerAlert(prayer.id);
                      void hapticImpact('light');
                      if (nextMode !== 'silent') {
                        // Subtle preview feedback not intrusive
                      }
                    }}
                    aria-label={`تغيير تنبيه صلاة ${prayer.labelAr}: ${ALERT_MODE_LABELS_AR[prayer.alertMode]}`}
                    title={ALERT_MODE_LABELS_AR[prayer.alertMode]}
                    className={cn(
                      'flex size-11 items-center justify-center rounded-full transition-all active:scale-90 cursor-pointer',
                      prayer.alertMode === 'silent'
                        ? isNext
                          ? 'bg-black/10 text-[var(--md-sys-color-on-primary-container)]/60'
                          : 'bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground'
                        : isNext
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                          : 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
                    )}
                  >
                    <AlertModeIcon mode={prayer.alertMode} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Qibla Compass Card */}
      <QiblaCompass qiblaDegrees={summary.qiblaDegrees} locationLabel={summary.locationLabel} />

      {/* City Picker Modal Bottom Sheet */}
      {showCitySheet &&
        createPortal(
          <div
            ref={cityBackdropRef}
            onClick={() => setShowCitySheet(false)}
            className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
            dir="rtl"
          >
            <div
              ref={cityCardRef}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[84dvh] w-full max-w-lg flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] p-5 pb-safe space-y-3.5"
            >
              <div className="mx-auto h-1 w-10 rounded-full bg-[var(--md-sys-color-outline-variant)] shrink-0" />
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-foreground">اختيار المدينة أو الموقع</h3>
                <button
                  type="button"
                  onClick={() => setShowCitySheet(false)}
                  aria-label="إغلاق"
                  className="flex size-10 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleDetectGps()}
                disabled={locating}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-sm font-bold text-[var(--md-sys-color-on-primary-container)] active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-60"
              >
                {locating ? <Loader2 size={18} className="animate-spin" /> : <LocateFixed size={18} />}
                <span>{locating ? 'جاري تحديد موقعك...' : 'تحديد موقعي تلقائياً (GPS)'}</span>
              </button>

              {gpsError && (
                <p className="rounded-xl bg-destructive/15 px-3 py-2 text-xs font-semibold text-destructive">
                  {gpsError}
                </p>
              )}

              <div className="relative shrink-0">
                <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="ابحث عن مدينتك أو بلدك (بدون إنترنت)..."
                  className="h-12 w-full rounded-2xl bg-[var(--md-sys-color-surface-container-high)] pr-10 pl-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain space-y-1.5 pl-1">
                {filteredCities.map((city) => {
                  const active = !store.useGps && store.city.id === city.id;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        store.setCity(city);
                        void hapticImpact('light');
                        setShowCitySheet(false);
                        setCitySearch('');
                      }}
                      className={cn(
                        'flex min-h-12 w-full items-center justify-between rounded-2xl px-4 py-2.5 text-right transition-colors cursor-pointer',
                        active
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-bold'
                          : 'bg-[var(--md-sys-color-surface-container)] text-foreground hover:bg-[var(--md-sys-color-surface-container-high)]',
                      )}
                    >
                      <div>
                        <span className="text-sm font-bold">{city.nameAr}</span>
                        <span className="mr-2 text-xs opacity-75">{city.countryAr}</span>
                      </div>
                      {active && <Check size={16} />}
                    </button>
                  );
                })}
                {filteredCities.length === 0 && (
                  <p className="py-8 text-center text-sm text-muted-foreground">لا توجد نتائج مطابقة</p>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Athan Calculation Settings Modal Bottom Sheet */}
      {showSettingsSheet &&
        createPortal(
          <div
            ref={settingsBackdropRef}
            onClick={() => setShowSettingsSheet(false)}
            className="fixed inset-0 z-[10001] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4"
            dir="rtl"
          >
            <div
              ref={settingsCardRef}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[86dvh] w-full max-w-lg flex-col rounded-t-[28px] sm:rounded-[28px] bg-[var(--md-sys-color-surface-container-low)] p-5 pb-safe space-y-4 overflow-y-auto"
            >
              <div className="mx-auto h-1 w-10 rounded-full bg-[var(--md-sys-color-outline-variant)] shrink-0" />
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-foreground">إعدادات حساب المواقيت</h3>
                <button
                  type="button"
                  onClick={() => setShowSettingsSheet(false)}
                  aria-label="إغلاق"
                  className="flex size-10 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">طريقة الحساب</label>
                <select
                  value={store.calculationMethod}
                  onChange={(e) => store.setCalculationMethod(e.target.value as CalculationMethodId)}
                  className="h-12 w-full rounded-2xl bg-[var(--md-sys-color-surface-container-high)] px-4 text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  {CALCULATION_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.labelAr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-muted-foreground">المذهب الفقهي (لحساب العصر)</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'Shafi' as const, label: 'الجمهور (شافعي/مالكي/حنبلي)' },
                    { id: 'Hanafi' as const, label: 'الحنفي' },
                  ]).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => store.setMadhab(opt.id)}
                      className={cn(
                        'min-h-12 rounded-2xl px-3 text-xs font-bold transition-colors cursor-pointer',
                        store.madhab === opt.id
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                          : 'bg-[var(--md-sys-color-surface-container-high)] text-foreground',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[var(--md-sys-color-surface-container)] px-4 py-3">
                <div>
                  <p className="text-sm font-bold text-foreground">تشغيل الأذان داخل التطبيق</p>
                  <p className="text-xs text-muted-foreground">تلقائياً عند حلول وقت الصلاة أثناء استخدام التطبيق</p>
                </div>
                <button
                  type="button"
                  onClick={() => store.setAutoPlayInApp(!store.autoPlayInApp)}
                  className={cn(
                    'min-h-10 rounded-full px-4 text-xs font-bold cursor-pointer transition-colors',
                    store.autoPlayInApp
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-muted-foreground',
                  )}
                >
                  {store.autoPlayInApp ? 'مفعّل' : 'معطّل'}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-muted-foreground">تعديل الدقائق (±30 دقيقة)</label>
                  <button
                    type="button"
                    onClick={() => store.resetAdjustments()}
                    className="text-xs font-bold text-primary cursor-pointer hover:underline"
                  >
                    إعادة ضبط
                  </button>
                </div>
                <div className="space-y-1.5">
                  {ORDERED_PRAYERS.map((p) => (
                    <div
                      key={p}
                      className="flex min-h-12 items-center justify-between rounded-2xl bg-[var(--md-sys-color-surface-container)] px-3.5"
                    >
                      <span className="text-sm font-bold text-foreground">{PRAYER_LABELS_AR[p]}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => store.setAdjustment(p, store.adjustments[p] - 1)}
                          aria-label={`إنقاص دقيقة لـ ${PRAYER_LABELS_AR[p]}`}
                          className="flex size-9 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-foreground cursor-pointer active:scale-90"
                        >
                          <Minus size={14} />
                        </button>
                        <span className="w-10 text-center text-xs font-bold tabular-nums text-foreground" dir="ltr">
                          {store.adjustments[p] > 0 ? `+${store.adjustments[p]}` : store.adjustments[p]}
                        </span>
                        <button
                          type="button"
                          onClick={() => store.setAdjustment(p, store.adjustments[p] + 1)}
                          aria-label={`زيادة دقيقة لـ ${PRAYER_LABELS_AR[p]}`}
                          className="flex size-9 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-foreground cursor-pointer active:scale-90"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="min-h-12 w-full rounded-full bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)] cursor-pointer active:scale-[0.98] transition-transform"
              >
                تم
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
