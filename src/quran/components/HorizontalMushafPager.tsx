import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Ayah } from '../types/quran';
import { fetchPageVerses } from '../services/quranApi';
import { MushafPageSurface, type MushafPageSurfaceProps } from './MushafPageSurface';
import { hapticImpact } from '../../lib/native';
import { M3_EASE, prefersReducedMotion } from '../../lib/motion';

interface HorizontalMushafPagerProps
  extends Omit<MushafPageSurfaceProps, 'pageNum' | 'pageAyahs' | 'showPageDivider'> {
  activePage: number;
  activePageAyahs: Ayah[];
  onPageChange: (nextPage: number) => void;
  onPinchZoom?: (scale: number) => void;
  baseScale: number;
  /** Incrementing key triggers a crisp programmatic 3D page-turn animation */
  turnSignal?: { page: number; dir: 'next' | 'prev'; id: number } | null;
}

const EDGE_DEADZONE_PX = 18; // Avoid competing with Android predictive-back edge gesture

export function HorizontalMushafPager({
  activePage,
  activePageAyahs,
  onPageChange,
  onPinchZoom,
  baseScale,
  turnSignal,
  ...surfaceProps
}: HorizontalMushafPagerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const currentRef = useRef<HTMLDivElement | null>(null);
  const underRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const animatingRef = useRef(false);

  const [prevAyahs, setPrevAyahs] = useState<Ayah[]>([]);
  const [nextAyahs, setNextAyahs] = useState<Ayah[]>([]);
  const [peekDir, setPeekDir] = useState<'next' | 'prev' | null>(null);

  // Preload adjacent pages from local offline cache for zero-latency flips
  useEffect(() => {
    let cancelled = false;
    if (activePage > 1) {
      void fetchPageVerses(activePage - 1)
        .then((data) => {
          if (!cancelled) setPrevAyahs(data);
        })
        .catch(() => {});
    } else {
      setPrevAyahs([]);
    }
    if (activePage < 604) {
      void fetchPageVerses(activePage + 1)
        .then((data) => {
          if (!cancelled) setNextAyahs(data);
        })
        .catch(() => {});
    } else {
      setNextAyahs([]);
    }
    return () => {
      cancelled = true;
    };
  }, [activePage]);

  // Track mount state & kill running GSAP tweens cleanly on page change / unmount
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (currentRef.current) gsap.killTweensOf(currentRef.current);
      if (underRef.current) gsap.killTweensOf(underRef.current);
      if (shadowRef.current) gsap.killTweensOf(shadowRef.current);
    };
  }, []);

  // Reset transforms cleanly whenever activePage commits
  useEffect(() => {
    if (currentRef.current) {
      gsap.killTweensOf(currentRef.current);
      gsap.set(currentRef.current, { x: 0, rotateY: 0, opacity: 1, scale: 1 });
    }
    if (underRef.current) {
      gsap.killTweensOf(underRef.current);
      gsap.set(underRef.current, { scale: 0.965, opacity: 0.85, x: 0 });
    }
    if (shadowRef.current) {
      gsap.killTweensOf(shadowRef.current);
      gsap.set(shadowRef.current, { opacity: 0 });
    }
    setPeekDir(null);
    animatingRef.current = false;
  }, [activePage]);

  // Programmatic animated turn (triggered by edge arrows, bottom buttons, keyboard)
  const lastTurnIdRef = useRef<number>(-1);
  useEffect(() => {
    if (!turnSignal || turnSignal.id === lastTurnIdRef.current) return;
    lastTurnIdRef.current = turnSignal.id;
    const { page: targetPage, dir } = turnSignal;
    if (targetPage === activePage || targetPage < 1 || targetPage > 604) return;
    if (prefersReducedMotion() || !currentRef.current || !stageRef.current) {
      onPageChange(targetPage);
      return;
    }

    const width = stageRef.current.clientWidth || 380;
    animatingRef.current = true;
    setPeekDir(dir);
    gsap.killTweensOf(currentRef.current);
    const exitX = dir === 'next' ? width * 0.92 : -width * 0.92;
    const exitRot = dir === 'next' ? -16 : 16;

    gsap.to(currentRef.current, {
      x: exitX,
      rotateY: exitRot,
      opacity: 0.2,
      duration: 0.26,
      ease: M3_EASE.pageTurn,
      onComplete: () => {
        if (!mountedRef.current) return;
        void hapticImpact('light');
        onPageChange(targetPage);
      },
    });
  }, [turnSignal, activePage, onPageChange]);

  // Interactive gesture state (kept in refs so dragging hits locked 60fps without React re-renders)
  const gestureRef = useRef<{
    startX: number;
    startY: number;
    startTime: number;
    locked: 'horizontal' | 'vertical' | null;
    dx: number;
    pinchDist: number | null;
    pinchBaseScale: number;
  } | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (animatingRef.current) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      gestureRef.current = {
        startX: 0,
        startY: 0,
        startTime: Date.now(),
        locked: null,
        dx: 0,
        pinchDist: Math.hypot(dx, dy),
        pinchBaseScale: baseScale,
      };
      return;
    }
    if (e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    const vw = window.innerWidth;
    // Respect Android system edge-back gesture zones
    if (x < EDGE_DEADZONE_PX || x > vw - EDGE_DEADZONE_PX) {
      gestureRef.current = null;
      return;
    }
    gestureRef.current = {
      startX: x,
      startY: y,
      startTime: Date.now(),
      locked: null,
      dx: 0,
      pinchDist: null,
      pinchBaseScale: baseScale,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;
    if (!g || animatingRef.current) return;

    // Two-finger pinch zoom
    if (e.touches.length === 2 && g.pinchDist !== null && onPinchZoom) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextScale = Math.min(2.0, Math.max(0.65, Number((g.pinchBaseScale * (dist / g.pinchDist)).toFixed(2))));
      onPinchZoom(nextScale);
      return;
    }

    if (e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - g.startX;
    const dy = e.touches[0].clientY - g.startY;

    if (!g.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        g.locked = 'horizontal';
      } else {
        g.locked = 'vertical';
        return;
      }
    }
    if (g.locked !== 'horizontal') return;

    g.dx = dx;
    const width = stageRef.current?.clientWidth || 380;
    // Strict RTL Arabic book direction:
    //   dx > 0 (drag left-to-right) => flip to NEXT page (activePage + 1)
    //   dx < 0 (drag right-to-left) => return to PREV page (activePage - 1)
    const dir: 'next' | 'prev' = dx > 0 ? 'next' : 'prev';
    const atBoundary = (dir === 'next' && activePage >= 604) || (dir === 'prev' && activePage <= 1);
    const effectiveDx = atBoundary ? dx * 0.22 : dx;
    const progress = Math.min(1, Math.abs(effectiveDx) / width);

    if (peekDir !== dir && !atBoundary) {
      setPeekDir(dir);
    }

    if (currentRef.current) {
      gsap.set(currentRef.current, {
        x: effectiveDx,
        rotateY: Math.max(-20, Math.min(20, (effectiveDx / width) * -18)),
        transformOrigin: dir === 'next' ? 'right center' : 'left center',
      });
    }
    if (underRef.current && !atBoundary) {
      gsap.set(underRef.current, {
        scale: 0.965 + 0.035 * progress,
        opacity: 0.8 + 0.2 * progress,
      });
    }
    if (shadowRef.current) {
      gsap.set(shadowRef.current, {
        opacity: Math.min(0.85, progress * 1.15),
      });
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || g.locked !== 'horizontal' || animatingRef.current) return;

    const width = stageRef.current?.clientWidth || 380;
    const elapsed = Math.max(16, Date.now() - g.startTime);
    const velocity = Math.abs(g.dx) / elapsed;
    const dir: 'next' | 'prev' = g.dx > 0 ? 'next' : 'prev';
    const targetPage = dir === 'next' ? activePage + 1 : activePage - 1;
    const canFlip = targetPage >= 1 && targetPage <= 604;
    const shouldCommit = canFlip && (Math.abs(g.dx) > width * 0.2 || (velocity > 0.38 && Math.abs(g.dx) > 40));

    if (!shouldCommit) {
      if (currentRef.current) {
        gsap.to(currentRef.current, {
          x: 0,
          rotateY: 0,
          duration: prefersReducedMotion() ? 0.001 : 0.32,
          ease: 'back.out(1.2)',
        });
      }
      if (shadowRef.current) {
        gsap.to(shadowRef.current, { opacity: 0, duration: 0.2 });
      }
      return;
    }

    animatingRef.current = true;
    const exitX = dir === 'next' ? width * 1.02 : -width * 1.02;
    const exitRot = dir === 'next' ? -18 : 18;

    gsap.to(currentRef.current, {
      x: exitX,
      rotateY: exitRot,
      opacity: 0.35,
      duration: prefersReducedMotion() ? 0.001 : 0.26,
      ease: M3_EASE.pageTurn,
      onComplete: () => {
        void hapticImpact('light');
        onPageChange(targetPage);
      },
    });
    if (underRef.current) {
      gsap.to(underRef.current, {
        scale: 1,
        opacity: 1,
        duration: prefersReducedMotion() ? 0.001 : 0.26,
        ease: M3_EASE.pageTurn,
      });
    }
    if (shadowRef.current) {
      gsap.to(shadowRef.current, { opacity: 0, duration: 0.24 });
    }
  };

  const peekPageNum = peekDir === 'next' ? activePage + 1 : peekDir === 'prev' ? activePage - 1 : null;
  const peekAyahs = peekDir === 'next' ? nextAyahs : peekDir === 'prev' ? prevAyahs : [];

  return (
    <div
      ref={stageRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="mushaf-stage w-full touch-pan-y select-none"
      data-testid="horizontal-mushaf-pager"
    >
      {/* Underneath revealed page (physical book stack feel) */}
      {peekPageNum && peekPageNum >= 1 && peekPageNum <= 604 && peekAyahs.length > 0 && (
        <div
          ref={underRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex justify-center overflow-hidden"
        >
          <MushafPageSurface
            {...surfaceProps}
            pageNum={peekPageNum}
            pageAyahs={peekAyahs}
            showPageDivider={false}
          />
        </div>
      )}

      {/* Dynamic Spine Fold Shadow */}
      <div
        ref={shadowRef}
        aria-hidden="true"
        className="mushaf-spine-shadow absolute inset-y-0 right-0 z-10 w-24 opacity-0"
      />

      {/* Foreground interactive turning page */}
      <div ref={currentRef} className="mushaf-sheet-3d relative z-20 rounded-[24px]">
        <MushafPageSurface
          {...surfaceProps}
          pageNum={activePage}
          pageAyahs={activePageAyahs}
          showPageDivider={false}
        />
      </div>
    </div>
  );
}
