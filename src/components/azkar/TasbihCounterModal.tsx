import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useGSAP } from '@gsap/react';
import { animateCount, moveRing } from '../../lib/motion';
import { X, RotateCcw, Volume2, VolumeX, Smartphone } from 'lucide-react';
import { cn } from '../../lib/utils';
import { useBackHandler } from '../../lib/native';
import { useAzkarStore } from '../../stores/useAzkarStore';

const DEFAULT_PRESETS = [
  { text: 'سُبْحَانَ اللَّهِ', count: 33 },
  { text: 'الْحَمْدُ لِلَّهِ', count: 33 },
  { text: 'اللَّهُ أَكْبَرُ', count: 34 },
  { text: 'لَا إِلَهَ إِلَّا اللَّهُ', count: 100 },
  { text: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', count: 100 },
  { text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', count: 100 },
  { text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', count: 100 },
];

const RING = 2 * Math.PI * 96;

export function TasbihCounterModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const {
    tasbihCount,
    tasbihTarget,
    tasbihZekrText,
    incrementTasbih,
    resetTasbih,
    setTasbihTarget,
    setTasbihZekrText,
    hapticFeedback,
    soundEnabled,
    toggleHaptic,
    toggleSound,
  } = useAzkarStore();

  useBackHandler(isOpen, onClose);

  const [isCompletedAnim, setIsCompletedAnim] = useState(false);
  const countRef = useRef<HTMLSpanElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const wasOpen = useRef(false);

  const triggerHaptic = useCallback(() => {
    if (!hapticFeedback) return;
    try {
      if (typeof window !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(25);
      }
    } catch {}
  }, [hapticFeedback]);

  const handleTap = useCallback(() => {
    triggerHaptic();
    incrementTasbih();

    if (tasbihTarget > 0 && tasbihCount + 1 >= tasbihTarget) {
      setIsCompletedAnim(true);
      if (soundEnabled && typeof window !== 'undefined' && 'AudioContext' in window) {
        try {
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
          gain.gain.setValueAtTime(0.1, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        } catch {}
      }
      setTimeout(() => setIsCompletedAnim(false), 800);
    }
  }, [triggerHaptic, incrementTasbih, tasbihTarget, tasbihCount, soundEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        handleTap();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleTap, onClose]);

  const progress = tasbihTarget > 0 ? Math.min(1, tasbihCount / tasbihTarget) : 0;
  useGSAP(
    () => {
      moveRing(ringRef.current, RING * (1 - progress), wasOpen.current);
      if (wasOpen.current && tasbihCount > 0) animateCount(countRef.current);
      wasOpen.current = isOpen;
    },
    { dependencies: [isOpen, tasbihCount, tasbihTarget] },
  );

  if (!isOpen) return null;

  // On the body, so it covers the navigation bar; it scrolls when the screen is short
  return createPortal(
    <div
      dir="rtl"
      className="fixed inset-0 z-[10001] flex items-center-safe justify-center overflow-y-auto bg-background px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-[calc(16px+env(safe-area-inset-top,0px))] animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tasbih-modal-title"
    >
      <div className="relative w-full max-w-md bg-card rounded-2xl p-4 sm:p-6 flex flex-col items-center select-none">
        {/* Header */}
        <div className="w-full flex items-center justify-between pb-3">
          <h2 id="tasbih-modal-title" className="text-lg font-semibold flex items-center gap-2">
            <span lang="ar">السبحة الإلكترونية</span>
          </h2>
          <button
            onClick={onClose}
            aria-label="إغلاق"
            className="flex size-12 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X size={20} />
          </button>
        </div>

        {/* Preset Selector */}
        <div className="w-full flex gap-1.5 overflow-x-auto py-3 no-scrollbar">
          {DEFAULT_PRESETS.map((preset) => {
            const isSelected = tasbihZekrText === preset.text;
            return (
              <button
                key={preset.text}
                onClick={() => {
                  setTasbihZekrText(preset.text);
                  setTasbihTarget(preset.count);
                }}
                aria-pressed={isSelected}
                className={cn(
                  'min-h-12 px-3 text-sm rounded-lg whitespace-nowrap transition border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'bg-primary text-primary-foreground border-primary font-medium '
                    : 'bg-secondary/60 hover:bg-secondary text-muted-foreground border-transparent'
                )}
              >
                <span lang="ar">{preset.text}</span> ({preset.count})
              </button>
            );
          })}
        </div>

        {/* Selected Zekr Title */}
        <div className="my-4 text-center px-4">
          <p className="text-xl sm:text-2xl font-bold font-arabic-quran text-foreground leading-relaxed" dir="rtl" lang="ar">
            {tasbihZekrText}
          </p>
          <div className="flex items-center justify-center gap-2 mt-2">
            <span className="text-xs text-muted-foreground">الهدف:</span>
            {[33, 100, 0].map((tgt) => (
              <button
                key={tgt}
                onClick={() => setTasbihTarget(tgt)}
                aria-pressed={tasbihTarget === tgt}
                className={cn(
                  'min-h-12 min-w-12 px-3 text-sm rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  tasbihTarget === tgt
                    ? 'bg-primary/20 text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tgt === 0 ? 'مفتوح (∞)' : tgt}
              </button>
            ))}
          </div>
        </div>

        {/* Large Circular Tap Area */}
        <div
          onClick={handleTap}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation(); // the window listener would count it again
              handleTap();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label={`عدّاد التسبيح، ${tasbihCount}${tasbihTarget > 0 ? ` من أصل ${tasbihTarget}` : ''}`}
          className={cn(
            'relative cursor-pointer size-48 sm:size-56 rounded-full flex flex-col items-center justify-center transition duration-150 active:scale-95 my-2  group focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring',
            isCompletedAnim ? 'ring-4 ring-emerald-500 bg-emerald-500/10' : 'hover:bg-primary/5'
          )}
        >
          {/* Radial progress ring */}
          <svg className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" viewBox="0 0 220 220">
            <circle
              cx="110"
              cy="110"
              r="96"
              fill="transparent"
              stroke="currentColor"
              strokeWidth="6"
              className="text-secondary/50"
            />
            {tasbihTarget > 0 && (
              <circle
                ref={ringRef}
                cx="110"
                cy="110"
                r="96"
                fill="transparent"
                stroke="currentColor"
                strokeWidth="7"
                strokeDasharray={RING}
                strokeLinecap="round"
                className="text-primary"
              />
            )}
          </svg>

          <span
            ref={countRef}
            className="text-5xl sm:text-6xl font-extrabold tracking-tight tabular-nums text-foreground select-none"
            aria-live="polite"
          >
            {tasbihCount}
          </span>
          {tasbihTarget > 0 && (
            <span className="text-xs font-medium text-muted-foreground mt-1">
              من أصل {tasbihTarget}
            </span>
          )}
          <span className="text-xs text-muted-foreground/60 mt-3 group-hover:text-primary transition-colors">
            اضغط للعدّ
          </span>
        </div>

        {/* Control Toolbar */}
        <div className="w-full flex items-center justify-between pt-4 mt-2 text-sm">
          <div className="flex items-center gap-1">
            <button
              onClick={toggleHaptic}
              title="الاهتزاز"
              aria-pressed={hapticFeedback}
              aria-label="الاهتزاز"
              className={cn(
                'flex size-12 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                hapticFeedback ? 'border-primary/40 text-primary bg-primary/10' : 'border-border text-muted-foreground'
              )}
            >
              <Smartphone size={16} />
            </button>
            <button
              onClick={toggleSound}
              title="الصوت عند الإتمام"
              aria-pressed={soundEnabled}
              aria-label="الصوت عند الإتمام"
              className={cn(
                'flex size-12 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                soundEnabled ? 'border-primary/40 text-primary bg-primary/10' : 'border-border text-muted-foreground'
              )}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
          </div>

          <button
            onClick={resetTasbih}
            className="flex min-h-12 items-center gap-1.5 px-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw size={14} />
            <span>إعادة التصفير</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
