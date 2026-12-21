import gsap from 'gsap';

export const M3_EASE = {
  emphasized: 'power3.out',
  decelerate: 'power4.out',
  accelerate: 'power2.in',
  spring: 'back.out(1.35)',
  pageTurn: 'power3.out',
  subtle: 'power2.out',
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function animateRouteEnter(el: Element | null, direction: 'forward' | 'back' | 'none' = 'none'): void {
  if (!el) return;
  if (prefersReducedMotion()) {
    gsap.set(el, { opacity: 1, x: 0, y: 0, clearProps: 'transform' });
    return;
  }
  const y = direction === 'none' ? 10 : 6;
  const x = direction === 'forward' ? -14 : direction === 'back' ? 14 : 0;
  gsap.fromTo(
    el,
    { opacity: 0, x, y },
    { opacity: 1, x: 0, y: 0, duration: 0.28, ease: M3_EASE.emphasized, clearProps: 'transform' },
  );
}

export function animateSheetOpen(backdropEl: Element | null, cardEl: Element | null): void {
  if (prefersReducedMotion()) {
    if (backdropEl) gsap.set(backdropEl, { opacity: 1 });
    if (cardEl) gsap.set(cardEl, { opacity: 1, y: 0, scale: 1 });
    return;
  }
  if (backdropEl) {
    gsap.fromTo(backdropEl, { opacity: 0 }, { opacity: 1, duration: 0.22, ease: M3_EASE.subtle });
  }
  if (cardEl) {
    gsap.fromTo(
      cardEl,
      { opacity: 0, y: 36, scale: 0.98 },
      { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: M3_EASE.decelerate, clearProps: 'transform' },
    );
  }
}

export function animateStaggerList(container: Element | null, selector: string, delay = 0): void {
  if (!container) return;
  const items = container.querySelectorAll(selector);
  if (!items.length) return;
  if (prefersReducedMotion()) {
    gsap.set(items, { opacity: 1, y: 0, clearProps: 'transform' });
    return;
  }
  gsap.fromTo(
    items,
    { opacity: 0, y: 12 },
    {
      opacity: 1,
      y: 0,
      duration: 0.32,
      stagger: 0.04,
      delay,
      ease: M3_EASE.emphasized,
      clearProps: 'transform',
    },
  );
}

export function animateCounterPop(el: Element | null): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { scale: 1 },
    {
      scale: 1.18,
      duration: 0.1,
      ease: 'power2.out',
      yoyo: true,
      repeat: 1,
      clearProps: 'transform',
    },
  );
}

export function animatePillIndicator(el: Element | null): void {
  if (!el || prefersReducedMotion()) return;
  gsap.fromTo(
    el,
    { scaleX: 0.55, opacity: 0.7 },
    { scaleX: 1, opacity: 1, duration: 0.3, ease: M3_EASE.spring, clearProps: 'transform' },
  );
}
