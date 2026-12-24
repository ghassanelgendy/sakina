import { startTransition, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { fetchPageVerses, peekPageVerses } from '../services/quranApi';
import { MushafPageSurface, type MushafPageSurfaceProps } from './MushafPageSurface';

interface VerticalInfiniteMushafProps
  extends Omit<MushafPageSurfaceProps, 'pageNum' | 'pageAyahs' | 'showPageDivider'> {
  activePage: number;
  /** A new number scrolls to `activePage`. Without one, `activePage` only echoes the scrolling. */
  jumpVersion: number;
  onActivePageVisible: (page: number) => void;
}

const LAST_PAGE = 604;
/** Pages kept in the document on each side of the one being read. */
const AROUND = 2;
/** Stands in for a page that has not been measured yet. It only shapes the scrollbar. */
const GUESSED_HEIGHT = 900;
/** The page crossing this line, a third of the way down the screen, is the one being read. */
const READING_LINE = '-33% 0px -66% 0px';

const KEEPS_PLACE = typeof CSS !== 'undefined' && CSS.supports('overflow-anchor', 'auto');

/**
 * All 604 pages in one scroll. Only the pages around the reader exist; two spacers stand for the rest.
 * New pages are added out of sight and the browser's scroll anchoring keeps the text still,
 * so nothing here touches the scroll position while a finger or a fling is moving it.
 */
export function VerticalInfiniteMushaf({
  activePage,
  jumpVersion,
  onActivePageVisible,
  ...surface
}: VerticalInfiniteMushafProps) {
  const streamRef = useRef<HTMLDivElement | null>(null);
  const heights = useRef(new Map<number, number>());
  const [center, setCenter] = useState(activePage);
  const [, pageArrived] = useReducer((n: number) => n + 1, 0);
  const jumpTo = useRef<number | null>(activePage);
  /** Page just jumped to. A late font or size change above it is corrected until the reader scrolls. */
  const landedOn = useRef<number | null>(null);
  const heldPlace = useRef<{ page: number; top: number } | null>(null);
  const report = useRef(onActivePageVisible);
  useEffect(() => {
    report.current = onActivePageVisible;
  });

  const first = Math.max(1, center - AROUND);
  const last = Math.min(LAST_PAGE, center + AROUND);
  const pages = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  const heightOf = (page: number) => heights.current.get(page) ?? GUESSED_HEIGHT;
  const heightBetween = (from: number, to: number) => {
    let sum = 0;
    for (let page = from; page <= to; page++) sum += heightOf(page);
    return sum;
  };
  const elementOf = (page: number) => streamRef.current?.querySelector<HTMLElement>(`[data-page="${page}"]`);

  const seenJump = useRef(jumpVersion);
  useLayoutEffect(() => {
    if (seenJump.current === jumpVersion) return;
    seenJump.current = jumpVersion;
    jumpTo.current = activePage;
    setCenter(activePage);
  }, [jumpVersion, activePage]);

  const missing = pages.filter((page) => !peekPageVerses(page));
  const missingKey = missing.join();
  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    void Promise.allSettled(missing.map(fetchPageVerses)).then(() => {
      if (!cancelled) pageArrived();
    });
    return () => {
      cancelled = true;
    };
  }, [missingKey]);

  // Land on the asked page once it and the pages above it have their real height
  useLayoutEffect(() => {
    const target = jumpTo.current;
    if (target === null || target !== center || missing.some((page) => page <= target)) return;
    jumpTo.current = null;
    landedOn.current = target;
    elementOf(target)?.scrollIntoView({ block: 'start' });
  });

  // From the first touch on, the position belongs to the reader
  useEffect(() => {
    const release = () => {
      landedOn.current = null;
    };
    const inputs = ['touchstart', 'wheel', 'mousedown', 'keydown'] as const;
    inputs.forEach((type) => window.addEventListener(type, release, { passive: true }));
    return () => inputs.forEach((type) => window.removeEventListener(type, release));
  }, []);

  // Safari has no scroll anchoring: put the page back where it was
  useLayoutEffect(() => {
    const held = heldPlace.current;
    heldPlace.current = null;
    if (!held || jumpTo.current !== null) return;
    const now = elementOf(held.page)?.offsetTop;
    if (now !== undefined && now !== held.top) window.scrollBy(0, now - held.top);
  }, [center, missingKey]);

  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;

    const sizes = new ResizeObserver((entries) => {
      for (const { target, borderBoxSize } of entries) {
        heights.current.set(Number((target as HTMLElement).dataset.page), borderBoxSize[0].blockSize);
      }
      if (landedOn.current !== null) elementOf(landedOn.current)?.scrollIntoView({ block: 'start' });
    });

    const moveTo = (page: number) => {
      if (jumpTo.current !== null || page === center) return;
      if (!KEEPS_PLACE) {
        const top = elementOf(page)?.offsetTop;
        heldPlace.current = top === undefined ? null : { page, top };
      }
      startTransition(() => {
        setCenter(page);
        report.current(page);
      });
    };

    /** A fast fling can outrun the pages: work out which one the line is on from the heights. */
    const pageInSpacer = (spacer: HTMLElement, line: number) => {
      const above = spacer.dataset.spacer === 'above';
      let left = line - spacer.getBoundingClientRect().top;
      let page = above ? 1 : last + 1;
      const end = above ? first - 1 : LAST_PAGE;
      while (page < end && left > heightOf(page)) left -= heightOf(page++);
      return page;
    };

    const line = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((entry) => entry.isIntersecting);
        if (!hit) return;
        const element = hit.target as HTMLElement;
        moveTo(element.dataset.page ? Number(element.dataset.page) : pageInSpacer(element, window.innerHeight * 0.33));
      },
      { rootMargin: READING_LINE },
    );

    for (const child of Array.from(stream.children) as HTMLElement[]) {
      line.observe(child);
      if (child.dataset.page) sizes.observe(child);
    }
    return () => {
      line.disconnect();
      sizes.disconnect();
    };
  }, [center]);

  return (
    <div ref={streamRef} className="w-full" data-testid="vertical-infinite-mushaf">
      <div data-spacer="above" style={{ height: heightBetween(1, first - 1) }} />
      {pages.map((page) => {
        const ayahs = peekPageVerses(page);
        return (
          <div key={page} data-page={page} className="mushaf-stream-page pb-4">
            {ayahs ? (
              <MushafPageSurface {...surface} pageNum={page} pageAyahs={ayahs} showPageDivider />
            ) : (
              <div style={{ height: heightOf(page) }} />
            )}
          </div>
        );
      })}
      <div data-spacer="below" style={{ height: heightBetween(last + 1, LAST_PAGE) }} />
    </div>
  );
}
