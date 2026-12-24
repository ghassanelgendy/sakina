import { useEffect, useMemo, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { Bell, BellOff, Check, ChevronDown, Loader2, LocateFixed, Minus, Plus, Search, Settings2, Volume2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { CITIES, type CalculationMethodId } from '../data/cities';
import { stripTashkeel } from '../hooks/useAzkar';
import { useAthanStore, type PrayerAlertMode } from '../stores/useAthanStore';
import {
  ALERT_MODE_LABELS_AR,
  CALCULATION_METHODS,
  formatCountdown,
  getTodayPrayerSummary,
  ORDERED_PRAYERS,
  PRAYER_LABELS_AR,
} from '../services/athanEngine';
import {
  Athan,
  enableAthan,
  playAthanAudio,
  stopAthanAudio,
  testAthanNotification,
  type AthanStatus,
} from '../services/athanNotifications';
import { locateMe, openPlaceSettings, type PlaceProblem } from '../services/place';
import { animateList, animateSwap } from '../lib/motion';
import { QiblaCompass } from '../components/athan/QiblaCompass';
import { Sheet } from '../components/Sheet';
import { hapticImpact, hapticNotification, isNativeAndroid, subscribeAppResume } from '../lib/native';

/** An athan that is later than this (the page was asleep) is not played. */
const LATE_LIMIT_MS = 60_000;

function AlertModeIcon({ mode }: { mode: PrayerAlertMode }) {
  if (mode === 'full_athan') return <Volume2 size={19} />;
  if (mode === 'short_alert') return <Bell size={19} />;
  return <BellOff size={19} />;
}

/** Ticks on its own so the rest of the screen does not render every second. */
function Countdown({ until }: { until: Date }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span dir="ltr" className="tabular-nums">
      {formatCountdown(until.getTime() - now)}
    </span>
  );
}

const PLACE_PROBLEMS: Record<PlaceProblem, { text: string; fix?: string }> = {
  DENIED: { text: 'لم يُسمح للتطبيق بمعرفة الموقع.', fix: 'فتح الإذن' },
  OFF: { text: 'خدمة الموقع متوقفة في الهاتف.', fix: 'تشغيلها' },
  UNAVAILABLE: { text: 'لم يصل الهاتف إلى موقعك. حاول قرب نافذة، أو اختر مدينتك من القائمة.' },
};

const PILL = 'min-h-12 shrink-0 rounded-full px-5 text-sm font-bold cursor-pointer';

/** One line on whether the athan will ring, and the one action that matters if it will not. */
function AthanAlerts() {
  const enabled = useAthanStore((s) => s.notificationsEnabled);
  const setEnabled = useAthanStore((s) => s.setNotificationsEnabled);
  const [status, setStatus] = useState<AthanStatus | null>(null);

  useEffect(() => {
    const refresh = () => void Athan.getStatus().then(setStatus);
    refresh();
    return subscribeAppResume(refresh);
  }, []);

  if (!status) return <div className="min-h-[72px]" />;

  let text = 'يصلك الأذان حتى والتطبيق مغلق.';
  let action = { label: 'تجربة', run: () => testAthanNotification('full') };
  if (!status.notifications && enabled) {
    text = 'إشعارات التطبيق محظورة في إعدادات الهاتف.';
    action = { label: 'فتح الإعدادات', run: () => Athan.openNotificationSettings() };
  } else if (!enabled) {
    text = 'التنبيهات متوقفة، ولن يصلك الأذان.';
    action = {
      label: 'تفعيل',
      // After two refusals Android no longer shows its question, so settings is the only way.
      run: async () => {
        const result = await enableAthan();
        return result.notifications ? result : Athan.openNotificationSettings();
      },
    };
  } else if (status.channelMuted) {
    text = 'صوت الأذان متوقف في إعدادات الهاتف.';
    action = { label: 'فتح الإعدادات', run: () => Athan.openNotificationSettings() };
  } else if (!status.exact) {
    text = 'قد يتأخر الأذان دقائق حتى تسمح بالمنبّه الدقيق.';
    action = { label: 'السماح', run: () => Athan.openExactAlarmSettings() };
  }

  return (
    <section aria-label="تنبيهات الأذان" className="rounded-[20px] bg-[var(--md-sys-color-surface-container)] px-4 py-3">
      <div className="flex min-h-12 items-center justify-between gap-4">
        <p className="text-sm leading-6">{text}</p>
        <button
          type="button"
          onClick={() => void action.run().then(setStatus)}
          className={cn(PILL, 'bg-primary text-primary-foreground')}
        >
          {action.label}
        </button>
      </div>
      {enabled && (
        <button
          type="button"
          onClick={() => setEnabled(false)}
          className="-mb-1 min-h-11 text-sm text-muted-foreground underline underline-offset-4 cursor-pointer"
        >
          إيقاف التنبيهات
        </button>
      )}
    </section>
  );
}

export default function AthanRoute() {
  const store = useAthanStore();
  const native = isNativeAndroid();
  const [now, setNow] = useState(() => new Date());
  const [showCitySheet, setShowCitySheet] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [locating, setLocating] = useState(false);
  const [placeProblem, setPlaceProblem] = useState<PlaceProblem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const summary = useMemo(() => getTodayPrayerSummary(store, now), [store, now]);
  const { nextPrayer } = summary;
  const nextAt = nextPrayer.time.getTime();
  const nextMode = store.prayerAlerts[nextPrayer.id];
  // With alerts on, Android rings by itself.
  const playHere = native ? !store.notificationsEnabled : store.autoPlayInApp;

  // Move to the following prayer when this one comes in
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (playHere && nextMode !== 'silent' && Date.now() - nextAt < LATE_LIMIT_MS) {
        setIsPlaying(true);
        playAthanAudio(nextMode === 'full_athan' ? 'full' : 'short', () => setIsPlaying(false));
      }
      setNow(new Date());
    }, Math.max(1000, nextAt - Date.now() + 200));
    return () => window.clearTimeout(timer);
  }, [nextAt, nextMode, playHere, now]);

  useEffect(() => subscribeAppResume(() => setNow(new Date())), []);
  useEffect(() => stopAthanAudio, []);

  const nextRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);
  useGSAP(() => animateSwap(nextRef.current), { dependencies: [nextPrayer.id] });
  useGSAP(() => animateList(listRef.current, 'li'));

  const filteredCities = useMemo(() => {
    const q = stripTashkeel(citySearch);
    if (!q) return CITIES;
    return CITIES.filter(
      (c) => stripTashkeel(c.nameAr).includes(q) || stripTashkeel(c.countryAr).includes(q),
    );
  }, [citySearch]);

  const handleLocate = async () => {
    setLocating(true);
    setPlaceProblem(null);
    const problem = await locateMe();
    setLocating(false);
    setPlaceProblem(problem);
    if (problem) return;
    void hapticNotification('success');
    setShowCitySheet(false);
  };

  const fixPlaceProblem = async () => {
    if (placeProblem) await openPlaceSettings(placeProblem);
    await handleLocate();
  };

  const toggleSound = () => {
    if (isPlaying) stopAthanAudio();
    else playAthanAudio('full', () => setIsPlaying(false));
    setIsPlaying(!isPlaying);
  };

  return (
    <div dir="rtl" className="mx-auto w-full max-w-2xl space-y-6 px-4 pb-28 pt-2 sm:px-6 md:pb-14">
      <section>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCitySheet(true)}
            className="flex min-h-12 min-w-0 items-center gap-1 text-base font-bold cursor-pointer"
          >
            <span className="truncate">{summary.locationLabel}</span>
            <ChevronDown size={18} className="shrink-0 text-muted-foreground" />
          </button>
          <button
            type="button"
            onClick={() => setShowSettingsSheet(true)}
            aria-label="حساب المواقيت"
            className="flex size-12 shrink-0 items-center justify-center rounded-full text-muted-foreground cursor-pointer"
          >
            <Settings2 size={20} />
          </button>
        </div>
        <div ref={nextRef} className="pb-2 pt-4 text-center">
          <p className="text-base text-muted-foreground">
            {nextPrayer.labelAr} {nextPrayer.isTomorrow ? 'غداً ' : ''}الساعة {nextPrayer.formattedTime}
          </p>
          <p className="mt-1 text-6xl font-bold leading-tight">
            <Countdown until={nextPrayer.time} />
          </p>
          <p className="mt-3 text-sm leading-7 text-muted-foreground">
            {summary.hijriDateAr}
            <br />
            {summary.gregorianDateAr}
          </p>
        </div>
      </section>

      {native ? (
        <AthanAlerts />
      ) : (
        <div className="flex items-center justify-between gap-4 rounded-[20px] bg-[var(--md-sys-color-surface-container)] px-4 py-3">
          <p className="text-sm leading-6">
            {store.autoPlayInApp ? 'يُرفع الأذان ما دامت هذه الصفحة مفتوحة.' : 'الأذان التلقائي متوقف.'}
          </p>
          <button type="button" onClick={toggleSound} className={cn(PILL, 'bg-primary text-primary-foreground')}>
            {isPlaying ? 'إيقاف' : 'تجربة'}
          </button>
        </div>
      )}

      <ul
        ref={listRef}
        aria-label="مواقيت الصلاة اليوم"
        className="divide-y divide-[var(--md-sys-color-outline-variant)]/40"
      >
        {summary.prayers.map((prayer) => {
          const isNext = prayer.status === 'next';
          const alertLabel = ALERT_MODE_LABELS_AR[prayer.alertMode];
          return (
            <li key={prayer.id} className={cn('flex min-h-16 items-center gap-3', isNext && 'text-primary')}>
              <span className={cn('flex-1 text-lg', isNext ? 'font-extrabold' : 'font-semibold')}>{prayer.labelAr}</span>
              <span className={cn('text-lg tabular-nums', isNext ? 'font-extrabold' : 'font-semibold')}>
                {prayer.formattedTime}
              </span>
              <button
                type="button"
                onClick={() => {
                  store.cyclePrayerAlert(prayer.id);
                  void hapticImpact('light');
                }}
                aria-label={`تنبيه ${prayer.labelAr}: ${alertLabel}`}
                className="flex min-h-12 w-[108px] items-center justify-end gap-2 text-xs text-muted-foreground cursor-pointer"
              >
                <span>{alertLabel}</span>
                <AlertModeIcon mode={prayer.alertMode} />
              </button>
            </li>
          );
        })}
      </ul>

      <QiblaCompass qiblaDegrees={summary.qiblaDegrees} locationLabel={summary.locationLabel} />

      {/* City Picker Modal Bottom Sheet */}
      {showCitySheet && (
        <Sheet title="المدينة" onClose={() => setShowCitySheet(false)}>
          <div className="space-y-4">

              <button
                type="button"
                onClick={() => void handleLocate()}
                disabled={locating}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-sm font-bold text-[var(--md-sys-color-on-primary-container)] active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-60"
              >
                {locating ? <Loader2 size={18} className="animate-spin" /> : <LocateFixed size={18} />}
                <span>{locating ? 'جارٍ تحديد موقعك' : 'استخدام موقعي'}</span>
              </button>

              {placeProblem && (
                <div role="alert" className="flex min-h-11 items-center justify-between gap-3 text-sm leading-6 text-destructive">
                  <p>{PLACE_PROBLEMS[placeProblem].text}</p>
                  {native && PLACE_PROBLEMS[placeProblem].fix && (
                    <button type="button" onClick={() => void fixPlaceProblem()} className={cn(PILL, 'bg-secondary text-foreground')}>
                      {PLACE_PROBLEMS[placeProblem].fix}
                    </button>
                  )}
                </div>
              )}

              <div className="relative shrink-0">
                <Search size={16} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="ابحث عن مدينة أو بلد"
                  className="h-12 w-full rounded-2xl bg-[var(--md-sys-color-surface-container-high)] pr-10 pl-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="space-y-1">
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
        </Sheet>
      )}

      {/* Athan Calculation Settings Modal Bottom Sheet */}
      {showSettingsSheet && (
        <Sheet title="حساب المواقيت" onClose={() => setShowSettingsSheet(false)}>
          <div className="space-y-4">

              <div className="space-y-1.5">
                <label className="text-sm font-bold text-muted-foreground">طريقة الحساب</label>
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
                <label className="text-sm font-bold text-muted-foreground">وقت العصر</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { id: 'Shafi' as const, label: 'الجمهور' },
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

              {!native && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={store.autoPlayInApp}
                  onClick={() => store.setAutoPlayInApp(!store.autoPlayInApp)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 text-right cursor-pointer"
                >
                  <span className="text-sm font-bold">تشغيل الأذان والصفحة مفتوحة</span>
                  <span className="text-sm text-muted-foreground">{store.autoPlayInApp ? 'مفعّل' : 'متوقف'}</span>
                </button>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-muted-foreground">تعديل الدقائق (±30 دقيقة)</label>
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
                          className="flex size-12 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-foreground cursor-pointer active:scale-90"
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
                          className="flex size-12 items-center justify-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-foreground cursor-pointer active:scale-90"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}
