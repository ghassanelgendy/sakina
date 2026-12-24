import gsap from 'gsap';

/**
 * Every GSAP animation in the app. The rules:
 * - call these from `useGSAP`, which undoes them when the component goes away;
 * - an element is animated either here or by CSS, never both;
 * - only position, scale and opacity (and an SVG ring's dash) move;
 * - nothing in the app waits for an animation to finish;
 * - Quran text never moves, and page turns stay in HorizontalMushafPager, where they follow the finger;
 * - with reduced motion on, everything is simply in its final place.
 */
const EASE = {
  enter: 'power3.out',
  soft: 'power2.out',
  spring: 'back.out(1.6)',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

type Target = Element | null | undefined;

/** A tab comes in from the side it sits on in the bar. `fadeOnly` is for the Quran page. */
export function animateRouteEnter(el: Target, direction: 'forward' | 'back' | 'none', fadeOnly: boolean): void {
  if (!el || prefersReducedMotion()) return;
  const x = fadeOnly || direction === 'none' ? 0 : direction === 'forward' ? -14 : 14;
  gsap.fromTo(
    el,
    { opacity: 0, x },
    { opacity: 1, x: 0, duration: 0.28, ease: EASE.enter, overwrite: true, clearProps: 'transform,opacity' },
  );
}

export function animatePillIndicator(el: Target): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { scaleX: 0.55 },
    { scaleX: 1, duration: 0.32, ease: EASE.spring, overwrite: true, clearProps: 'transform' },
  );
}

export function animateSheetOpen(backdrop: Target, card: Target): void {
  if (prefersReducedMotion()) return;
  if (backdrop) gsap.fromTo(backdrop, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: EASE.soft, clearProps: 'opacity' });
  if (card) {
    gsap.fromTo(card, { y: 48 }, { y: 0, duration: 0.36, ease: 'power4.out', clearProps: 'transform' });
  }
}

/** Rows arrive one after another. Long lists stop after the first screenful. */
export function animateList(container: Target, selector: string): void {
  if (!container || prefersReducedMotion()) return;
  const items = Array.from(container.querySelectorAll(selector)).slice(0, 12);
  if (!items.length) return;
  gsap.fromTo(
    items,
    { opacity: 0, y: 12 },
    { opacity: 1, y: 0, duration: 0.32, stagger: 0.035, ease: EASE.enter, clearProps: 'transform,opacity' },
  );
}

/** One count. Fast tapping restarts it instead of piling up. */
export function animateCount(el: Target): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { scale: 1.18 },
    { scale: 1, duration: 0.26, ease: EASE.soft, overwrite: true, clearProps: 'transform' },
  );
}

/** Moves a progress ring to `offset`; the first call only places it. */
export function moveRing(circle: SVGCircleElement | null, offset: number, animate: boolean): void {
  if (!circle) return;
  if (!animate || prefersReducedMotion()) gsap.set(circle, { strokeDashoffset: offset, overwrite: true });
  else gsap.to(circle, { strokeDashoffset: offset, duration: 0.3, ease: EASE.soft, overwrite: true });
}

/** The next dhikr slides in from the side the reader is moving towards. */
export function animateSlide(el: Target, direction: 'next' | 'prev' | null): void {
  if (!el || prefersReducedMotion()) return;
  const x = direction === 'next' ? -28 : direction === 'prev' ? 28 : 0;
  gsap.fromTo(
    el,
    { opacity: 0, x },
    { opacity: 1, x: 0, duration: 0.28, ease: EASE.enter, overwrite: true, clearProps: 'transform,opacity' },
  );
}

/** A finished set of azkar: the mark lands, its eight points open, then the words follow. */
export function animateCompletion(container: Target): void {
  if (!container || prefersReducedMotion()) return;
  const all = (name: string) => container.querySelectorAll(`[data-done="${name}"]`);
  gsap
    .timeline()
    .fromTo(all('mark'), { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: EASE.spring, clearProps: 'transform,opacity' })
    .fromTo(
      all('point'),
      { scale: 0, opacity: 0, transformOrigin: '50% 50%' },
      { scale: 1, opacity: 1, duration: 0.4, stagger: 0.03, ease: EASE.spring },
      '-=0.2',
    )
    .fromTo(
      all('text'),
      { opacity: 0, y: 14 },
      { opacity: 1, y: 0, duration: 0.36, stagger: 0.06, ease: EASE.enter, clearProps: 'transform,opacity' },
      '-=0.3',
    );
}

/** The next prayer has changed: its name and countdown settle in. */
export function animateSwap(container: Target): void {
  if (!container || prefersReducedMotion()) return;
  gsap.fromTo(
    container.children,
    { opacity: 0, y: 16 },
    { opacity: 1, y: 0, duration: 0.42, stagger: 0.07, ease: EASE.enter, overwrite: true, clearProps: 'transform,opacity' },
  );
}

/** One quiet beat, for the moment the phone faces the qibla. */
export function animatePulse(el: Target): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(el, { scale: 1.05 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.5)', overwrite: true, clearProps: 'transform' });
}
