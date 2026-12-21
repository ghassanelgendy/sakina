import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Compass, Navigation } from 'lucide-react';
import { prefersReducedMotion } from '../../lib/motion';

interface QiblaCompassProps {
  qiblaDegrees: number;
  locationLabel: string;
}

export function QiblaCompass({ qiblaDegrees, locationLabel }: QiblaCompassProps) {
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [needsPermission, setNeedsPermission] = useState(false);
  const dialRef = useRef<SVGGElement | null>(null);
  const angleRef = useRef(0);
  const rotateToRef = useRef<((val: number) => void) | null>(null);

  useEffect(() => {
    if (!dialRef.current) return;
    if (prefersReducedMotion()) {
      rotateToRef.current = (v: number) => {
        gsap.set(dialRef.current, { rotation: v, transformOrigin: '50% 50%' });
      };
    } else {
      rotateToRef.current = gsap.quickTo(dialRef.current, 'rotation', {
        duration: 0.35,
        ease: 'power2.out',
      });
    }
  }, []);

  // Shortest-angle delta so the compass never spins 350° across 0/360
  const applyTargetAngle = (target: number) => {
    const current = angleRef.current;
    const diff = ((((target - current) % 360) + 540) % 360) - 180;
    const next = current + diff;
    angleRef.current = next;
    rotateToRef.current?.(next);
  };

  useEffect(() => {
    const target = heading === null ? qiblaDegrees : qiblaDegrees - heading;
    applyTargetAngle(target);
  }, [heading, qiblaDegrees]);

  const attachSensor = () => {
    const handleOrientation = (event: DeviceOrientationEvent) => {
      const anyEvt = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      let deg: number | null = null;
      if (typeof anyEvt.webkitCompassHeading === 'number') {
        deg = anyEvt.webkitCompassHeading;
      } else if (typeof event.alpha === 'number') {
        // Android: alpha increases counter-clockwise from north when absolute=true
        deg = (360 - event.alpha) % 360;
      }
      if (deg !== null && Number.isFinite(deg)) {
        setHeading(deg);
        setSensorActive(true);
      }
    };

    const win = window as Window & {
      ondeviceorientationabsolute?: ((this: Window, ev: DeviceOrientationEvent) => unknown) | null;
    };
    const eventName =
      'ondeviceorientationabsolute' in win ? 'deviceorientationabsolute' : 'deviceorientation';

    window.addEventListener(eventName, handleOrientation as EventListener, true);
    return () => window.removeEventListener(eventName, handleOrientation as EventListener, true);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') return;
    const doe = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof doe.requestPermission === 'function') {
      setNeedsPermission(true);
      return;
    }
    return attachSensor();
  }, []);

  const requestSensor = async () => {
    const doe = DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof doe.requestPermission === 'function') {
      try {
        const res = await doe.requestPermission();
        if (res === 'granted') {
          setNeedsPermission(false);
          attachSensor();
        }
      } catch {}
    }
  };

  const relativeDiff = heading === null ? null : Math.abs((((qiblaDegrees - heading) % 360) + 540) % 360 - 180);
  const aligned = relativeDiff !== null && relativeDiff < 7;

  return (
    <section
      className="rounded-[24px] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6 space-y-4"
      aria-label="بوصلة القبلة"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]">
            <Compass size={20} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-foreground">اتجاه القبلة</h2>
            <p className="text-xs text-muted-foreground truncate">{locationLabel}</p>
          </div>
        </div>
        <div className="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 text-xs font-bold tabular-nums text-foreground">
          {qiblaDegrees}° شمال
        </div>
      </div>

      <div className="flex flex-col items-center justify-center py-2 gap-3">
        <div className="relative flex size-48 items-center justify-center">
          <svg viewBox="0 0 200 200" className="size-full overflow-visible" aria-hidden="true">
            <circle
              cx="100"
              cy="100"
              r="88"
              fill="none"
              stroke="var(--md-sys-color-outline-variant)"
              strokeWidth="2"
            />
            <circle
              cx="100"
              cy="100"
              r="76"
              fill="var(--md-sys-color-surface-container)"
              stroke={aligned ? 'var(--md-sys-color-primary)' : 'transparent'}
              strokeWidth="2.5"
            />
            {/* Cardinal ticks */}
            <text x="100" y="25" textAnchor="middle" fill="var(--md-sys-color-on-surface-variant)" fontSize="11" fontWeight="700">ش</text>
            <text x="100" y="183" textAnchor="middle" fill="var(--md-sys-color-on-surface-variant)" fontSize="11" fontWeight="700">ج</text>
            <text x="179" y="104" textAnchor="middle" fill="var(--md-sys-color-on-surface-variant)" fontSize="11" fontWeight="700">ق</text>
            <text x="21" y="104" textAnchor="middle" fill="var(--md-sys-color-on-surface-variant)" fontSize="11" fontWeight="700">غ</text>

            {/* Rotating Qibla Pointer */}
            <g ref={dialRef} style={{ transformOrigin: '100px 100px' }}>
              <polygon
                points="100,26 110,96 100,88 90,96"
                fill={aligned ? 'var(--md-sys-color-primary)' : 'var(--md-sys-color-tertiary)'}
              />
              <polygon
                points="100,174 108,104 100,112 92,104"
                fill="var(--md-sys-color-outline-variant)"
                opacity="0.7"
              />
              <circle cx="100" cy="100" r="8" fill="var(--md-sys-color-on-surface)" />
              <circle cx="100" cy="100" r="3" fill="var(--md-sys-color-surface)" />
            </g>
          </svg>
        </div>

        <p className="text-center text-xs text-muted-foreground leading-relaxed max-w-xs">
          {aligned ? (
            <span className="font-bold text-primary">الجهاز متجه الآن نحو القبلة المشرفة</span>
          ) : sensorActive ? (
            'أدر الهاتف حتى يتطابق السهم الذهبي مع اتجاه الأعلى.'
          ) : (
            `زاوية القبلة الدقيقة من الشمال الجغرافي: ${qiblaDegrees}° (تعمل البوصلة تلقائياً على الأجهزة المزودة بحساس مغناطيسي).`
          )}
        </p>

        {needsPermission && (
          <button
            type="button"
            onClick={requestSensor}
            className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--md-sys-color-secondary-container)] px-5 text-xs font-bold text-[var(--md-sys-color-on-secondary-container)] cursor-pointer active:scale-95 transition-transform"
          >
            <Navigation size={15} />
            <span>تفعيل حساس البوصلة</span>
          </button>
        )}
      </div>
    </section>
  );
}
