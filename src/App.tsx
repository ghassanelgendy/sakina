import { useEffect, useState, useRef, lazy, Suspense } from 'react';
import {
  BookOpenText,
  Clock,
  Headphones,
  HelpCircle,
  Loader2,
  Moon,
  Sparkles,
  Sun,
  UserCircle2,
  WifiOff,
  Github,
  Layers,
} from 'lucide-react';
import { cn } from './lib/utils';
import { useAuth } from './hooks/useAuth';
import { useAzkarRealtime } from './hooks/useAzkar';
import { useAudioStore } from './stores/useAudioStore';
import { useAthanStore } from './stores/useAthanStore';
import { scheduleUpcomingAthanNotifications } from './services/athanNotifications';
import {
  exitNativeApp,
  getNetworkOnline,
  hapticImpact,
  hideNativeSplash,
  subscribeAppResume,
  subscribeBackButton,
  subscribeNetworkStatus,
  syncNativeSystemBars,
} from './lib/native';
import { animatePillIndicator, animateRouteEnter } from './lib/motion';
import { GlobalAudioController } from './components/audio/GlobalAudioController';
import { UnifiedAudioBar } from './components/audio/UnifiedAudioBar';

const QuranRoute = lazy(() => import('./routes/Quran'));
const AthanRoute = lazy(() => import('./routes/Athan'));
const AzkarRoute = lazy(() => import('./routes/Azkar'));
const AudioRoute = lazy(() => import('./routes/Audio'));
const LandingRoute = lazy(() => import('./routes/Landing'));
const AuthRoute = lazy(() => import('./routes/Auth'));
const Guide = lazy(() => import('./components/Guide').then((m) => ({ default: m.Guide })));
const About = lazy(() => import('./components/About').then((m) => ({ default: m.About })));

type Tab = 'quran' | 'athan' | 'azkar' | 'audio';
type View = 'landing' | 'auth' | 'app';

const ENTERED_KEY = 'sakina_entered_v1';
const GUIDE_SEEN_KEY = 'sakina_guide_seen_v1';

const NAV_ITEMS: { id: Tab; label: string; Icon: typeof BookOpenText }[] = [
  { id: 'quran', label: 'المصحف', Icon: BookOpenText },
  { id: 'athan', label: 'الأذان', Icon: Clock },
  { id: 'azkar', label: 'الأذكار', Icon: Sparkles },
  { id: 'audio', label: 'الصوتيات', Icon: Headphones },
];

function getInitialRoute(): { view: View; tab: Tab } {
  if (typeof window === 'undefined') {
    return { view: 'app', tab: 'quran' };
  }
  const cleanPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (cleanPath === 'azkar') return { view: 'app', tab: 'azkar' };
  if (cleanPath === 'athan') return { view: 'app', tab: 'athan' };
  if (cleanPath === 'quran') return { view: 'app', tab: 'quran' };
  if (cleanPath === 'audio') return { view: 'app', tab: 'audio' };
  if (cleanPath === 'auth') {
    const saved = localStorage.getItem('active_tab') as Tab | null;
    return { view: 'auth', tab: saved && ['quran', 'athan', 'azkar', 'audio'].includes(saved) ? saved : 'quran' };
  }
  const entered = localStorage.getItem(ENTERED_KEY);
  const savedTab = localStorage.getItem('active_tab') as Tab | null;
  const validTab: Tab = savedTab && ['quran', 'athan', 'azkar', 'audio'].includes(savedTab) ? savedTab : 'quran';
  return {
    view: entered ? 'app' : 'landing',
    tab: validTab,
  };
}

function shouldShowGuideOnEntry(): boolean {
  try {
    return !localStorage.getItem(GUIDE_SEEN_KEY);
  } catch {
    return false;
  }
}

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="size-7 animate-spin text-primary" />
        <span className="font-arabic-title text-sm">جاري التحميل...</span>
      </div>
    </div>
  );
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'dark';
    return (localStorage.getItem('theme') as 'light' | 'dark') || 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(theme);
    localStorage.setItem('theme', theme);
    void syncNativeSystemBars(theme);
  }, [theme]);

  return {
    theme,
    toggleTheme: () => {
      void hapticImpact('light');
      setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
    },
  };
}

export default function App() {
  const [initial] = useState(() => getInitialRoute());
  const [tab, setTab] = useState<Tab>(initial.tab);
  const [view, setView] = useState<View>(initial.view);
  const { theme, toggleTheme } = useTheme();
  const { user, isConfigured } = useAuth();
  const [showGuide, setShowGuide] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const setCurrentAudioTab = useAudioStore((s) => s.setCurrentTab);
  const athanStore = useAthanStore();
  const mainRef = useRef<HTMLElement | null>(null);
  const activeNavOrder = useRef<number>(NAV_ITEMS.findIndex((i) => i.id === initial.tab));
  const lastBackPressRef = useRef<number>(0);
  const snackbarTimerRef = useRef<number | null>(null);

  useAzkarRealtime();

  // Hide native Android splash screen cleanly once React mounts
  useEffect(() => {
    const t = window.setTimeout(() => void hideNativeSplash(), 180);
    return () => window.clearTimeout(t);
  }, []);

  // Track offline/online state natively
  useEffect(() => {
    void getNetworkOnline().then(setIsOnline);
    return subscribeNetworkStatus(setIsOnline);
  }, []);

  // Re-sync 7-day offline Athan local notifications on app launch & resume
  useEffect(() => {
    const resync = () => {
      const s = useAthanStore.getState();
      if (s.notificationsEnabled) {
        void scheduleUpcomingAthanNotifications(s);
      }
    };
    resync();
    return subscribeAppResume(resync);
  }, [athanStore.notificationsEnabled]);

  useEffect(() => {
    // Audio store expects 'quran' | 'azkar' | 'audio'
    setCurrentAudioTab(tab === 'athan' ? 'azkar' : tab);
  }, [tab, setCurrentAudioTab]);

  // Animate active tab route transition with GSAP
  useEffect(() => {
    if (view !== 'app' || !mainRef.current) return;
    const nextIdx = NAV_ITEMS.findIndex((i) => i.id === tab);
    const dir = nextIdx > activeNavOrder.current ? 'forward' : nextIdx < activeNavOrder.current ? 'back' : 'none';
    activeNavOrder.current = nextIdx;
    animateRouteEnter(mainRef.current, dir);
    const pill = document.querySelector(`[data-nav-pill="${tab}"]`);
    if (pill) animatePillIndicator(pill);
  }, [tab, view]);

  const showToast = (msg: string) => {
    setSnackbar(msg);
    if (snackbarTimerRef.current) window.clearTimeout(snackbarTimerRef.current);
    snackbarTimerRef.current = window.setTimeout(() => setSnackbar(null), 2200);
  };

  const navigate = (newView: View, newTab: Tab) => {
    if (newTab !== tab || newView !== view) {
      void hapticImpact('light');
    }
    setView(newView);
    setTab(newTab);
    localStorage.setItem('active_tab', newTab);
    let path = '/';
    if (newView === 'auth') path = '/auth';
    else if (newView === 'app') path = `/${newTab}`;
    if (window.location.pathname !== path) {
      window.history.pushState({ view: newView, tab: newTab }, '', path);
    }
  };

  // Android Hardware Back Button handling
  useEffect(() => {
    return subscribeBackButton(() => {
      if (showGuide) {
        setShowGuide(false);
        return;
      }
      if (showAbout) {
        setShowAbout(false);
        return;
      }
      if (view === 'auth') {
        navigate('app', tab);
        return;
      }
      if (view === 'app' && tab !== 'quran') {
        navigate('app', 'quran');
        return;
      }
      const now = Date.now();
      if (now - lastBackPressRef.current < 2000) {
        exitNativeApp();
      } else {
        lastBackPressRef.current = now;
        showToast('اضغط مرة أخرى للخروج من سكينة');
      }
    });
  }, [showGuide, showAbout, view, tab]);

  useEffect(() => {
    const onPopState = () => {
      const current = getInitialRoute();
      setView(current.view);
      setTab(current.tab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (view === 'app' && shouldShowGuideOnEntry()) {
      setShowGuide(true);
    }
  }, [view]);

  const enterApp = () => {
    try {
      localStorage.setItem(ENTERED_KEY, '1');
    } catch {}
    navigate('app', tab);
  };

  if (view === 'landing') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <LandingRoute onEnter={enterApp} onLogin={() => navigate('auth', tab)} />
      </Suspense>
    );
  }

  if (view === 'auth') {
    return (
      <Suspense fallback={<RouteLoadingFallback />}>
        <AuthRoute onBack={enterApp} />
      </Suspense>
    );
  }

  const currentNavLabel = NAV_ITEMS.find((i) => i.id === tab)?.label ?? 'سكينة';

  return (
    <div dir="rtl" className="flex min-h-dvh bg-[var(--md-sys-color-surface)] text-foreground">
      {/* Desktop / Tablet / Foldable: Material 3 Navigation Rail (Right edge in RTL) */}
      <aside
        aria-label="التنقل الرئيسي"
        className="hidden md:flex fixed inset-y-0 right-0 z-40 w-[84px] flex-col items-center justify-between bg-[var(--md-sys-color-surface-container-low)] py-5 border-l border-[var(--md-sys-color-outline-variant)]/40"
      >
        <div className="flex flex-col items-center gap-6">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
            <BookOpenText size={22} />
          </div>

          <nav className="flex flex-col items-center gap-3">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate('app', id)}
                  className="group flex w-16 flex-col items-center gap-1 py-1 cursor-pointer focus-visible:outline-none"
                >
                  <div
                    data-nav-pill={active ? id : undefined}
                    className={cn(
                      'flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200',
                      active
                        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                        : 'text-muted-foreground group-hover:bg-[var(--md-sys-color-surface-container-high)] group-hover:text-foreground',
                    )}
                  >
                    <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
                  </div>
                  <span
                    className={cn(
                      'text-[11px] font-bold transition-colors',
                      active ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            aria-label="دليل الاستخدام"
            className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground cursor-pointer"
          >
            <HelpCircle size={20} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="تبديل المظهر"
            className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground cursor-pointer"
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            type="button"
            onClick={() => navigate('auth', tab)}
            aria-label="الحساب"
            className={cn(
              'flex size-11 items-center justify-center rounded-full cursor-pointer transition-colors',
              user
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground',
            )}
            title={isConfigured ? (user ? user.email ?? undefined : 'تسجيل الدخول') : 'وضع محلي فقط'}
          >
            <UserCircle2 size={21} />
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col md:pr-[84px]">
        {/* Material 3 Top App Bar */}
        <header className="sticky top-0 z-30 bg-[var(--md-sys-color-surface)]/95 backdrop-blur-md pt-safe border-b border-[var(--md-sys-color-outline-variant)]/25">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] md:hidden">
                <BookOpenText size={17} />
              </div>
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-arabic-title text-lg font-extrabold text-foreground truncate">سكينة</span>
                <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">· {currentNavLabel}</span>
              </div>
              {!isOnline && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-tertiary-container)]/70 px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                  <WifiOff size={11} />
                  <span>أوفلاين</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0 md:hidden">
              <button
                type="button"
                onClick={() => setShowGuide(true)}
                aria-label="دليل الاستخدام"
                className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground cursor-pointer"
              >
                <HelpCircle size={19} />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="تبديل المظهر"
                className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground cursor-pointer"
              >
                <span key={theme} className="inline-flex animate-icon-pop">
                  {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('auth', tab)}
                aria-label="الحساب"
                className={cn(
                  'flex size-10 items-center justify-center rounded-full cursor-pointer',
                  user
                    ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground',
                )}
              >
                <UserCircle2 size={20} />
              </button>
            </div>
          </div>
        </header>

        <h1 className="sr-only">سكينة — {currentNavLabel}</h1>

        {/* Active Screen */}
        <main
          ref={mainRef}
          key={tab}
          className="flex-1 pb-[calc(80px+env(safe-area-inset-bottom,0px))] md:pb-6"
        >
          <Suspense fallback={<RouteLoadingFallback />}>
            {tab === 'quran' ? (
              <QuranRoute />
            ) : tab === 'athan' ? (
              <AthanRoute />
            ) : tab === 'azkar' ? (
              <AzkarRoute />
            ) : (
              <AudioRoute />
            )}
          </Suspense>
        </main>

        {/* Quiet Desktop Footer */}
        <footer
          className={cn(
            'mt-8 bg-[var(--md-sys-color-surface-container-low)] py-6 text-center text-xs text-muted-foreground hidden md:block',
          )}
        >
          <div className="mb-2 font-arabic-title text-sm font-bold text-foreground">سكينة</div>
          <div className="flex items-center justify-center gap-x-5 gap-y-2 flex-wrap px-4">
            <a
              href="https://lifeos.ghassan.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 py-1 hover:text-foreground transition-colors"
            >
              <Layers size={13} />
              <span>جزء من مشروع lifeOS</span>
            </a>
            <a
              href="https://github.com/ghassanelgendy/sakina"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 py-1 hover:text-foreground transition-colors"
            >
              <Github size={13} />
              <span>الكود المصدري</span>
            </a>
            <button onClick={() => setShowAbout(true)} className="py-1 hover:text-foreground transition-colors cursor-pointer">
              عن التطبيق والمصادر
            </button>
          </div>
        </footer>
      </div>

      {/* Global Audio Engine & Docked Unified Bar */}
      <GlobalAudioController />
      <UnifiedAudioBar />

      {/* Mobile Material 3 Bottom Navigation Bar */}
      <nav
        aria-label="شريط التنقل السفلي"
        className="md:hidden fixed inset-x-0 bottom-0 z-50 bg-[var(--md-sys-color-surface-container)] border-t border-[var(--md-sys-color-outline-variant)]/40 pb-safe"
      >
        <div className="mx-auto grid h-[72px] max-w-md grid-cols-4 items-center px-2">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate('app', id)}
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 cursor-pointer active:scale-95 transition-transform"
              >
                <div
                  data-nav-pill={active ? id : undefined}
                  className={cn(
                    'flex h-8 w-16 items-center justify-center rounded-full transition-colors duration-200',
                    active
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                      : 'text-muted-foreground',
                  )}
                >
                  <Icon size={20} strokeWidth={active ? 2.4 : 1.9} />
                </div>
                <span
                  className={cn(
                    'text-[11px] font-bold leading-none',
                    active ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Material 3 Snackbar (e.g., double-back exit confirmation) */}
      {snackbar && (
        <div
          role="status"
          className="fixed bottom-[calc(88px+env(safe-area-inset-bottom,0px))] md:bottom-6 left-1/2 -translate-x-1/2 z-[10005] rounded-2xl bg-foreground px-5 py-3 text-sm font-bold text-background shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200 whitespace-nowrap"
        >
          {snackbar}
        </div>
      )}

      <Suspense fallback={null}>
        {showGuide && <Guide onClose={() => setShowGuide(false)} />}
        {showAbout && <About onClose={() => setShowAbout(false)} />}
      </Suspense>
    </div>
  );
}
