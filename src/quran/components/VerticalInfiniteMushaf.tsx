import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Ayah } from '../types/quran';
import { fetchPageVerses } from '../services/quranApi';
import { MushafPageSurface, type MushafPageSurfaceProps } from './MushafPageSurface';

interface VerticalInfiniteMushafProps
  extends Omit<MushafPageSurfaceProps, 'pageNum' | 'pageAyahs' | 'showPageDivider'> {
  activePage: number;
  /** Increment when user explicitly jumps via Surah/Juz/Page picker or markers */
  jumpVersion: number;
  onActivePageVisible: (page: number) => void;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

const MAX_WINDOW_PAGES = 9;
const INITIAL_AFTER = 2;
const INITIAL_BEFORE = 1;

export function VerticalInfiniteMushaf({
  activePage,
  jumpVersion,
  onActivePageVisible,
  scrollContainerRef,
  ...surfaceProps
}: VerticalInfiniteMushafProps) {
  const [windowRange, setWindowRange] = useState<[number, number]>(() => [
    Math.max(1, activePage - INITIAL_BEFORE),
    Math.min(604, activePage + INITIAL_AFTER),
  ]);
  const [pagesData, setPagesData] = useState<Map<number, Ayah[]>>(() => new Map());
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const bottomSentinelRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<{ page: number; top: number; waitForPage: number } | null>(null);
  const lastReportedRef = useRef<number>(activePage);
  const pendingJumpPageRef = useRef<number | null>(null);

  // Reset window cleanly on explicit user jump
  useEffect(() => {
    const start = Math.max(1, activePage - INITIAL_BEFORE);
    const end = Math.min(604, activePage + INITIAL_AFTER);
    anchorRef.current = null;
    pendingJumpPageRef.current = activePage;
    setWindowRange([start, end]);
    lastReportedRef.current = activePage;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpVersion]);

  // Execute pending jump once target page and its predecessor are populated in DOM
  useLayoutEffect(() => {
    const target = pendingJumpPageRef.current;
    if (target === null) return;
    if (!pagesData.has(target)) return;
    if (target > windowRange[0] && !pagesData.has(target - 1)) return;
    const targetEl = containerRef.current?.querySelector(`[data-mushaf-page="${target}"]`);
    if (targetEl) {
      pendingJumpPageRef.current = null;
      targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, [pagesData, windowRange]);

  // Fetch all pages currently inside the window (instant from bundled offline cache)
  useEffect(() => {
    let cancelled = false;
    const [start, end] = windowRange;
    const missing: number[] = [];
    for (let p = start; p <= end; p++) {
      if (!pagesData.has(p)) missing.push(p);
    }
    if (missing.length === 0) return;

    void Promise.all(
      missing.map(async (p) => {
        try {
          const ayahs = await fetchPageVerses(p);
          return [p, ayahs] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setPagesData((prev) => {
        const next = new Map(prev);
        let changed = false;
        for (const r of results) {
          if (r && !next.has(r[0])) {
            next.set(r[0], r[1]);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [windowRange, pagesData]);

  // Anchor-based scroll restoration after top prepend (survives async placeholder hydration cleanly)
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const anchorEl = containerRef.current?.querySelector(`[data-mushaf-page="${anchor.page}"]`);
    if (anchorEl) {
      const delta = anchorEl.getBoundingClientRect().top - anchor.top;
      if (Math.abs(delta) > 1) {
        const scroller = scrollContainerRef?.current;
        if (scroller) {
          scroller.scrollTop += delta;
        } else {
          window.scrollBy({ top: delta, behavior: 'auto' });
        }
      }
    }
    if (pagesData.has(anchor.waitForPage)) {
      anchorRef.current = null;
    }
  }, [windowRange, pagesData, scrollContainerRef]);

  const isWindowLoaded = (() => {
    for (let p = windowRange[0]; p <= windowRange[1]; p++) {
      if (!pagesData.has(p)) return false;
    }
    return true;
  })();

  const appendPages = useCallback(() => {
    if (!isWindowLoaded) return;
    setWindowRange(([start, end]) => {
      if (end >= 604) return [start, end];
      const nextEnd = Math.min(604, end + 2);
      const nextStart = nextEnd - start + 1 > MAX_WINDOW_PAGES ? nextEnd - MAX_WINDOW_PAGES + 1 : start;
      return [nextStart, nextEnd];
    });
  }, [isWindowLoaded]);

  const prependPages = useCallback(() => {
    if (!isWindowLoaded || windowRange[0] <= 1) return;
    const anchorPage = windowRange[0];
    const anchorEl = containerRef.current?.querySelector(`[data-mushaf-page="${anchorPage}"]`);
    const nextStart = Math.max(1, windowRange[0] - 2);
    if (anchorEl) {
      anchorRef.current = {
        page: anchorPage,
        top: anchorEl.getBoundingClientRect().top,
        waitForPage: nextStart,
      };
    }
    setWindowRange(([, end]) => {
      const nextEnd = end - nextStart + 1 > MAX_WINDOW_PAGES ? nextStart + MAX_WINDOW_PAGES - 1 : end;
      return [nextStart, nextEnd];
    });
  }, [isWindowLoaded, windowRange]);

  // IntersectionObserver for top/bottom infinite sentinels
  useEffect(() => {
    const root = scrollContainerRef?.current ?? null;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === bottomSentinelRef.current) {
            appendPages();
          } else if (entry.target === topSentinelRef.current) {
            prependPages();
          }
        }
      },
      { root, rootMargin: '700px 0px', threshold: 0 },
    );

    if (topSentinelRef.current) observer.observe(topSentinelRef.current);
    if (bottomSentinelRef.current) observer.observe(bottomSentinelRef.current);
    return () => observer.disconnect();
  }, [appendPages, prependPages, scrollContainerRef, windowRange]);

  // Passive active-page tracking as user scrolls vertically
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const root = scrollContainerRef?.current ?? null;
    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const p = Number(entry.target.getAttribute('data-mushaf-page'));
            if (p >= 1 && p <= 604) {
              bestRatio = entry.intersectionRatio;
              bestPage = p;
            }
          }
        }
        if (bestPage !== null && bestPage !== lastReportedRef.current) {
          lastReportedRef.current = bestPage;
          onActivePageVisible(bestPage);
        }
      },
      { root, threshold: [0.25, 0.5, 0.75] },
    );

    const nodes = el.querySelectorAll('[data-mushaf-page]');
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [windowRange, pagesData, onActivePageVisible, scrollContainerRef]);

  const pageNumbers: number[] = [];
  for (let p = windowRange[0]; p <= windowRange[1]; p++) {
    pageNumbers.push(p);
  }

  return (
    <div
      ref={containerRef}
      className="vertical-mushaf-stream w-full space-y-5"
      data-testid="vertical-infinite-mushaf"
    >
      {/* Top sentinel for seamless upward scrolling */}
      <div ref={topSentinelRef} className="h-4 flex items-center justify-center">
        {windowRange[0] > 1 && (
          <Loader2 className="size-4 animate-spin text-muted-foreground opacity-50" />
        )}
      </div>

      {pageNumbers.map((pageNum) => {
        const ayahs = pagesData.get(pageNum);
        if (!ayahs || ayahs.length === 0) {
          return (
            <div
              key={pageNum}
              data-mushaf-page={pageNum}
              className="mx-auto max-w-3xl rounded-[24px] bg-card/60 px-6 py-16 text-center text-sm text-muted-foreground"
            >
              جاري تجهيز صفحة {pageNum}...
            </div>
          );
        }
        return (
          <MushafPageSurface
            key={pageNum}
            {...surfaceProps}
            pageNum={pageNum}
            pageAyahs={ayahs}
            showPageDivider
          />
        );
      })}

      {/* Bottom sentinel for seamless infinite downward scrolling */}
      <div ref={bottomSentinelRef} className="h-8 flex items-center justify-center">
        {windowRange[1] < 604 ? (
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>جاري تحميل الصفحات التالية...</span>
          </span>
        ) : (
          <span className="text-xs font-bold text-primary">صدق الله العظيم · نهاية المصحف الشريف</span>
        )}
      </div>
    </div>
  );
}
