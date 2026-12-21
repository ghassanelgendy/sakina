import { hapticImpact, hapticNotification } from './../../lib/native';

/** Small tactile / audible confirmations for counting. Native Haptics on Capacitor Android, Web Vibration API fallback. */
export function vibrate(pattern: number | number[]) {
  if (Array.isArray(pattern)) {
    void hapticNotification('success');
    return;
  }
  void hapticImpact(pattern >= 30 ? 'medium' : 'light');
}

export function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {}
}
