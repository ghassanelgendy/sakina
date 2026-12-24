import { useEffect, useRef, useState } from 'react';
import { useGSAP } from '@gsap/react';
import { animatePulse, prefersReducedMotion } from '../../lib/motion';

interface QiblaCompassProps {
  qiblaDegrees: number;
  locationLabel: string;
}

const CENTER = 100;
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);
const LETTERS = [
  { at: 0, label: 'ش' },
  { at: 90, label: 'ق' },
  { at: 180, label: 'ج' },
  { at: 270, label: 'غ' },
];
const ALIGNED_WITHIN = 7;

/** Signed shortest turn from one bearing to another, so the dial never spins the long way round. */
const turnBetween = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

type OrientationEventClass = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };

/** The dial turns with the phone; the needle sits on the dial at the qibla. Up is where the phone points. */
export function QiblaCompass({ qiblaDegrees, locationLabel }: QiblaCompassProps) {
  const dialRef = useRef<SVGGElement | null>(null);
  const compassRef = useRef<SVGSVGElement | null>(null);
  const headingRef = useRef<number | null>(null);
  const [live, setLive] = useState(false);
  const [aligned, setAligned] = useState(false);
  const [granted, setGranted] = useState(false);
  // iPhones ask first. Android may have the same function but sends readings without it.
  const canAsk = typeof (globalThis.DeviceOrientationEvent as OrientationEventClass | undefined)?.requestPermission === 'function';

  useEffect(() => {
    let frame = 0;
    let shown = 0;

    // The angle goes into the SVG itself, around the dial's own centre, so nothing can move off it.
    const draw = () => {
      const heading = headingRef.current ?? 0;
      const left = turnBetween(shown, heading);
      const settled = Math.abs(left) < 0.2 || prefersReducedMotion();
      shown = settled ? heading : shown + left * 0.18;
      dialRef.current?.setAttribute('transform', `rotate(${-shown} ${CENTER} ${CENTER})`);
      frame = settled ? 0 : requestAnimationFrame(draw);
    };

    const onOrientation = (event: Event) => {
      const { alpha, webkitCompassHeading } = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      // Android's alpha grows counter-clockwise from north
      const heading = webkitCompassHeading ?? (alpha === null ? NaN : (360 - alpha) % 360);
      if (!Number.isFinite(heading)) return;
      headingRef.current = heading;
      setLive(true);
      setAligned(Math.abs(turnBetween(heading, qiblaDegrees)) < ALIGNED_WITHIN);
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const type = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(type, onOrientation, true);
    return () => {
      window.removeEventListener(type, onOrientation, true);
      cancelAnimationFrame(frame);
    };
  }, [granted, qiblaDegrees]);

  useGSAP(() => (aligned ? animatePulse(compassRef.current) : undefined), { dependencies: [aligned] });

  const askForSensor = async () => {
    const answer = await (DeviceOrientationEvent as OrientationEventClass).requestPermission?.().catch(() => 'denied');
    if (answer === 'granted') setGranted(true);
  };

  const needle = aligned ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)';

  return (
    <section aria-label="بوصلة القبلة" className="space-y-4 pt-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">القبلة</h2>
        <p className="truncate text-sm text-muted-foreground">
          {locationLabel} · <span className="tabular-nums">{qiblaDegrees}°</span>
        </p>
      </div>

      <svg ref={compassRef} viewBox="0 0 200 200" className="mx-auto block size-60" aria-hidden="true">
        <circle cx={CENTER} cy={CENTER} r="92" fill="var(--md-sys-color-surface-container)" />
        <g ref={dialRef}>
          {TICKS.map((at) => (
            <line
              key={at}
              x1={CENTER}
              x2={CENTER}
              y1="12"
              y2={at % 90 === 0 ? 19 : 16}
              stroke="var(--md-sys-color-outline)"
              strokeWidth={at % 90 === 0 ? 2 : 1}
              transform={`rotate(${at} ${CENTER} ${CENTER})`}
            />
          ))}
          {LETTERS.map(({ at, label }) => (
            <text
              key={at}
              x={CENTER}
              y="34"
              textAnchor="middle"
              fontSize="13"
              fontWeight="700"
              fill="var(--md-sys-color-on-surface-variant)"
              transform={`rotate(${at} ${CENTER} ${CENTER})`}
            >
              {label}
            </text>
          ))}
          <g transform={`rotate(${qiblaDegrees} ${CENTER} ${CENTER})`}>
            <polygon points="100,42 111,100 89,100" fill={needle} />
            <polygon points="100,146 107,100 93,100" fill="var(--md-sys-color-outline-variant)" />
          </g>
        </g>
        <circle cx={CENTER} cy={CENTER} r="6" fill="var(--md-sys-color-on-surface)" />
        {/* Where the phone points */}
        <polygon points="93,1 107,1 100,11" fill={aligned ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-on-surface)'} />
      </svg>

      <p className={`text-center text-sm leading-6 ${aligned ? 'font-bold text-primary' : 'text-muted-foreground'}`}>
        {aligned
          ? 'أنت باتجاه القبلة'
          : live
            ? 'أدر الهاتف حتى يصل السهم إلى العلامة في الأعلى.'
            : 'ضع أعلى الدائرة نحو الشمال، ويشير السهم إلى القبلة.'}
      </p>

      {canAsk && !granted && !live && (
        <button
          type="button"
          onClick={() => void askForSensor()}
          className="mx-auto block min-h-11 rounded-full bg-secondary px-5 text-sm font-bold cursor-pointer"
        >
          تشغيل البوصلة
        </button>
      )}
    </section>
  );
}
