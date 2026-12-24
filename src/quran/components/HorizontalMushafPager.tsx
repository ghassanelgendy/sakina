import React, { startTransition, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Ayah } from '../types/quran';
import { fetchPageVerses, peekPageVerses } from '../services/quranApi';
import { MushafPageSurface, type MushafPageSurfaceProps } from './MushafPageSurface';
import { hapticImpact } from '../../lib/native';
import { prefersReducedMotion } from '../../lib/motion';

type SurfaceProps = Omit<MushafPageSurfaceProps, 'pageNum' | 'pageAyahs' | 'showPageDivider'>;

interface HorizontalMushafPagerProps extends SurfaceProps {
  activePage: number;
  activePageAyahs: Ayah[];
  onPageChange: (nextPage: number) => void;
  onPinchZoom?: (scale: number) => void;
  baseScale: number;
  /** A new id slides to that page (arrows, buttons, keyboard). */
  turnSignal?: { page: number; dir: 'next' | 'prev'; id: number } | null;
}

const LAST_PAGE = 604;
const EDGE_DEADZONE_PX = 18; // Android's own back gesture starts here
const TURN_MS = 240;
const EASING = 'cubic-bezier(0.2, 0, 0, 1)';

/** Three flat pages side by side. Turning moves one layer; the text itself is never laid out again. */
export function HorizontalMushafPager({
  activePage,
  activePageAyahs,
  onPageChange,
  onPinchZoom,
  baseScale,
  turnSignal,
  ...surface
}: HorizontalMushafPagerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const turningRef = useRef(false);
  const gestureRef = useRef<{
    x: number;
    y: number;
    time: number;
    dx: number;
    axis: 'horizontal' | 'vertical' | null;
    pinch: number | null;
    scale: number;
  } | null>(null);
  /** Neighbours are mounted around this page, once the turn to it has finished. */
  const [settledPage, setSettledPage] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const neighbours = [activePage + 1, activePage - 1].filter((p) => p >= 1 && p <= LAST_PAGE);
      await Promise.allSettled(neighbours.map(fetchPageVerses));
      if (!cancelled) startTransition(() => setSettledPage(activePage));
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activePage]);

  // The page that slid in is now the current one: drop the offset in the same frame
  useLayoutEffect(() => {
    turningRef.current = false;
    const track = trackRef.current;
    track?.getAnimations().forEach((animation) => animation.cancel());
    if (track) track.style.transform = '';
  }, [activePage]);

  /** A neighbour is lined up with the visible top, however far down the current page is scrolled. */
  const alignNeighbours = () => {
    const stage = stageRef.current;
    if (!stage) return;
    const hidden = Math.max(0, -stage.getBoundingClientRect().top);
    stage.style.setProperty('--page-offset', `${hidden}px`);
  };

  const slide = (from: number, to: number, onDone?: () => void) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transform = `translate3d(${to}px, 0, 0)`;
    const animation = track.animate(
      [{ transform: `translate3d(${from}px, 0, 0)` }, { transform: `translate3d(${to}px, 0, 0)` }],
      { duration: prefersReducedMotion() ? 0 : TURN_MS, easing: EASING },
    );
    if (onDone) animation.onfinish = onDone;
  };

  // Arabic order: the next page waits on the left, so it comes in when the track moves right
  const turnTo = (page: number, from = 0) => {
    const width = stageRef.current?.clientWidth ?? 0;
    turningRef.current = true;
    slide(from, page > activePage ? width : -width, () => {
      void hapticImpact('light');
      onPageChange(page);
    });
  };

  const lastTurnId = useRef(turnSignal?.id);
  useEffect(() => {
    if (!turnSignal || turnSignal.id === lastTurnId.current) return;
    lastTurnId.current = turnSignal.id;
    if (Math.abs(turnSignal.page - activePage) !== 1) {
      onPageChange(turnSignal.page);
      return;
    }
    alignNeighbours();
    turnTo(turnSignal.page);
  }, [turnSignal]);

  const touchDistance = (e: React.TouchEvent) =>
    Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (turningRef.current) return;
    const { clientX: x, clientY: y } = e.touches[0];
    const pinch = e.touches.length === 2 ? touchDistance(e) : null;
    if (pinch === null && (x < EDGE_DEADZONE_PX || x > window.innerWidth - EDGE_DEADZONE_PX)) {
      gestureRef.current = null;
      return;
    }
    gestureRef.current = { x, y, time: Date.now(), dx: 0, axis: null, pinch, scale: baseScale };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || turningRef.current) return;

    if (e.touches.length === 2) {
      if (gesture.pinch === null || !onPinchZoom) return;
      // Steps of 5%: each one lays the whole page out again
      const next = Math.round((gesture.scale * touchDistance(e)) / gesture.pinch / 0.05) * 0.05;
      const clamped = Number(Math.min(2, Math.max(0.65, next)).toFixed(2));
      if (clamped !== baseScale) onPinchZoom(clamped);
      return;
    }
    if (gesture.pinch !== null) return;

    const dx = e.touches[0].clientX - gesture.x;
    const dy = e.touches[0].clientY - gesture.y;
    if (!gesture.axis) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'horizontal' : 'vertical';
      if (gesture.axis === 'horizontal') alignNeighbours();
    }
    if (gesture.axis !== 'horizontal') return;

    const target = activePage + (dx > 0 ? 1 : -1);
    gesture.dx = target < 1 || target > LAST_PAGE ? dx * 0.2 : dx;
    if (trackRef.current) trackRef.current.style.transform = `translate3d(${gesture.dx}px, 0, 0)`;
  };

  const handleTouchEnd = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture || gesture.axis !== 'horizontal' || turningRef.current) return;

    const { dx } = gesture;
    const target = activePage + (dx > 0 ? 1 : -1);
    const width = stageRef.current?.clientWidth ?? 1;
    const speed = Math.abs(dx) / Math.max(16, Date.now() - gesture.time);
    const turns = target >= 1 && target <= LAST_PAGE && (Math.abs(dx) > width * 0.25 || (speed > 0.35 && Math.abs(dx) > 30));
    if (turns) turnTo(target, dx);
    else slide(dx, 0);
  };

  const pages = [activePage - 1, activePage, activePage + 1].filter(
    (page) => page === activePage || (settledPage !== null && Math.abs(page - settledPage) <= 1 && peekPageVerses(page)),
  );

  return (
    <div
      ref={stageRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative w-full touch-pan-y select-none overflow-hidden"
      data-testid="horizontal-mushaf-pager"
    >
      <div ref={trackRef} className="relative">
        {pages.map((page) => {
          const current = page === activePage;
          return (
            <div
              key={page}
              aria-hidden={!current}
              className={current ? 'relative' : 'pointer-events-none absolute inset-x-0 top-0'}
              style={
                current
                  ? undefined
                  : { transform: `translate3d(${page > activePage ? '-100%' : '100%'}, var(--page-offset, 0px), 0)` }
              }
            >
              <MushafPageSurface
                {...surface}
                pageNum={page}
                pageAyahs={current ? activePageAyahs : peekPageVerses(page)!}
                showPageDivider={false}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
