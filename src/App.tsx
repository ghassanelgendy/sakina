import { useEffect, useLayoutEffect, useState, useRef, lazy, Suspense } from 'react';
import {
  BookOpenText,
  Clock,
  Headphones,
  EllipsisVertical,
  Loader2,
  Sunrise,
} from 'lucide-react';
import { cn } from './lib/utils';
import { useAuth } from './hooks/useAuth';
import { useAzkarRealtime } from './hooks/useAzkar';
import { useAudioStore } from './stores/useAudioStore';
import { Athan, syncAthanAlarms, watchAthanSettings } from './services/athanNotifications';
import {
  exitNativeApp,
  getNetworkOnline,
  hapticImpact,
  hideNativeSplash,
  isNativeAndroid,
  isNativePlatform,
  runBackHandler,
  subscribeAppResume,
  subscribeBackButton,
  subscribeNetworkStatus,
  syncNativeSystemBars,
} from './lib/native';
import { animatePillIndicator, animateRouteEnter } from './lib/motion';
import { GlobalAudioController } from './components/audio/GlobalAudioController';
import { UnifiedAudioBar } from './components/audio/UnifiedAudioBar';
import { AthanSetup, shouldOfferAthan } from './components/athan/AthanSetup';
import { Sheet } from './components/Sheet';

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

const DARK_QUERY = window.matchMedia('(prefers-color-scheme: dark)');
const ENTERED_KEY = 'sakina_entered_v1';

const NAV_ITEMS: { id: Tab; label: string; Icon: typeof BookOpenText }[] = [
  { id: 'quran', label: 'المصحف', Icon: BookOpenText },
  { id: 'athan', label: 'الأذان', Icon: Clock },
  { id: 'azkar', label: 'الأذكار', Icon: Sunrise },
  { id: 'audio', label: 'الصوتيات', Icon: Headphones },
];

const MENU_ROW = 'flex min-h-14 w-full items-center justify-between gap-4 text-right text-base font-bold cursor-pointer';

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
    // The landing page introduces the website; an installed app opens on its content.
    view: entered || isNativePlatform() ? 'app' : 'landing',
    tab: validTab,
  };
}

function RouteLoadingFallback() {
  return (
    <div role="status" aria-label="جارٍ التحميل" className="flex min-h-[50vh] items-center justify-center">
      <Loader2 className="size-7 animate-spin text-primary" />
    </div>
  );
}

type Theme = 'light' | 'dark';

/** Follows the device until the user picks a theme. */
function useTheme() {
  const [chosen, setChosen] = useState(() => localStorage.getItem('theme') as Theme | null);
  const [system, setSystem] = useState<Theme>(() => (DARK_QUERY.matches ? 'dark' : 'light'));
  const theme = chosen ?? system;

  useEffect(() => {
    const onChange = () => setSystem(DARK_QUERY.matches ? 'dark' : 'light');
    DARK_QUERY.addEventListener('change', onChange);
    return () => DARK_QUERY.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.classList.add(theme);
    void syncNativeSystemBars(theme);
  }, [theme]);

  return {
    theme,
    toggleTheme: () => {
      const next = theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', next);
      setChosen(next);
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
  const [showMenu, setShowMenu] = useState(false);
  const [showAthanSetup, setShowAthanSetup] = useState(shouldOfferAthan);
  const [isOnline, setIsOnline] = useState(true);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const setCurrentAudioTab = useAudioStore((s) => s.setCurrentTab);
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

  // Android keeps a month of prayers; opening the app or changing a setting renews it
  useEffect(() => {
    const stopWatching = watchAthanSettings();
    const stopResume = isNativeAndroid() ? subscribeAppResume(() => void syncAthanAlarms()) : () => {};
    return () => {
      stopWatching();
      stopResume();
    };
  }, []);

  useEffect(() => {
    // Audio store expects 'quran' | 'azkar' | 'audio'
    setCurrentAudioTab(tab === 'athan' ? 'azkar' : tab);
  }, [tab, setCurrentAudioTab]);

  // A section never inherits how far the last one was scrolled
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, view]);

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
      if (runBackHandler()) return;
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
        showToast('اضغط مرة أخرى للخروج');
      }
    });
  }, [view, tab]);

  useEffect(() => {
    const onPopState = () => {
      const current = getInitialRoute();
      setView(current.view);
      setTab(current.tab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Tapping a notification opens the screen it is about
  useEffect(() => {
    if (!isNativeAndroid()) return;
    const listener = Athan.addListener('open', ({ route }) => navigate('app', route));
    return () => void listener.then((handle) => handle.remove());
  }, []);

  const openFromMenu = (open: () => void) => {
    setShowMenu(false);
    open();
  };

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

  const currentNavLabel = NAV_ITEMS.find((i) => i.id === tab)?.label;

  return (
    <div dir="rtl" className="flex min-h-dvh bg-[var(--md-sys-color-surface)] text-foreground">
      {/* Desktop / Tablet / Foldable: Material 3 Navigation Rail (Right edge in RTL) */}
      <aside
        aria-label="التنقل الرئيسي"
        className="hidden md:flex fixed inset-y-0 right-0 z-40 w-[84px] flex-col items-center justify-between bg-[var(--md-sys-color-surface-container-low)] py-5 border-l border-[var(--md-sys-color-outline-variant)]/40"
      >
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

        <button
          type="button"
          onClick={() => setShowMenu(true)}
          aria-label="المزيد"
          className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-foreground cursor-pointer"
        >
          <EllipsisVertical size={20} />
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col md:pr-[84px]">
        <header className="sticky top-0 z-30 bg-[var(--md-sys-color-surface)] pt-safe">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 pl-1 pr-4 sm:px-6">
            <h1 className={cn('font-arabic-title text-xl font-bold', tab === 'quran' && 'sr-only')}>{currentNavLabel}</h1>
            {/* The Quran screen puts its own tabs here */}
            <div id="header-slot" className={cn(tab !== 'quran' && 'hidden')} />
            <div className="flex items-center gap-1">
              {!isOnline && <span className="text-xs text-muted-foreground">دون إنترنت</span>}
              <button
                type="button"
                onClick={() => setShowMenu(true)}
                aria-label="المزيد"
                className="flex size-12 items-center justify-center rounded-full text-muted-foreground cursor-pointer md:hidden"
              >
                <EllipsisVertical size={20} />
              </button>
            </div>
          </div>
        </header>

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
                className="flex min-h-[56px] flex-col items-center justify-center gap-1 cursor-pointer "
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

      {showMenu && (
        <Sheet title="المزيد" onClose={() => setShowMenu(false)}>
          <div className="divide-y divide-[var(--md-sys-color-outline-variant)]/40">
            <button type="button" role="switch" aria-checked={theme === 'dark'} onClick={toggleTheme} className={MENU_ROW}>
              <span>الوضع الداكن</span>
              <span className="font-normal text-muted-foreground">{theme === 'dark' ? 'مفعّل' : 'متوقف'}</span>
            </button>
            {isConfigured && (
              <button type="button" onClick={() => openFromMenu(() => navigate('auth', tab))} className={MENU_ROW}>
                <span>{user ? 'الحساب' : 'تسجيل الدخول'}</span>
                <span dir="auto" className="truncate font-normal text-muted-foreground">
                  {user?.email ?? 'لمزامنة تقدمك'}
                </span>
              </button>
            )}
            <button type="button" onClick={() => openFromMenu(() => setShowGuide(true))} className={MENU_ROW}>
              دليل الاستخدام
            </button>
            <button type="button" onClick={() => openFromMenu(() => setShowAbout(true))} className={MENU_ROW}>
              عن التطبيق
            </button>
          </div>
        </Sheet>
      )}

      {showAthanSetup && (
        <AthanSetup onClose={() => setShowAthanSetup(false)} onChooseCity={() => navigate('app', 'athan')} />
      )}

      <Suspense fallback={null}>
        {showGuide && <Guide onClose={() => setShowGuide(false)} />}
        {showAbout && <About onClose={() => setShowAbout(false)} />}
      </Suspense>
    </div>
  );
}
