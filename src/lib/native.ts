import { useEffect, useRef } from 'react';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { SplashScreen } from '@capacitor/splash-screen';

/** android/app/src/main/java/app/husnmaab/quran/ShellPlugin.java */
const Shell = registerPlugin<{ setBackground(options: { color: string }): Promise<void> }>('Shell');

export const isNativePlatform = () => Capacitor.isNativePlatform();
export const isNativeAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

export async function hapticImpact(kind: 'light' | 'medium' | 'heavy' = 'light'): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      const style =
        kind === 'heavy' ? ImpactStyle.Heavy : kind === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
      await Haptics.impact({ style });
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(kind === 'heavy' ? 35 : kind === 'medium' ? 22 : 12);
    }
  } catch {
    // Best-effort only
  }
}

export async function hapticSelection(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.selectionStart();
      await Haptics.selectionChanged();
      await Haptics.selectionEnd();
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(10);
    }
  } catch {
    // Best-effort only
  }
}

export async function hapticNotification(type: 'success' | 'warning' | 'error' = 'success'): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      const t =
        type === 'error'
          ? NotificationType.Error
          : type === 'warning'
            ? NotificationType.Warning
            : NotificationType.Success;
      await Haptics.notification({ type: t });
      return;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(type === 'success' ? [30, 50, 70] : 40);
    }
  } catch {
    // Best-effort only
  }
}

export async function syncNativeSystemBars(theme: 'light' | 'dark'): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    // Dark style means light icons, on both the status and the navigation bar.
    await SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
    await Shell.setBackground({ color: theme === 'dark' ? '#0c1613' : '#ffffff' });
  } catch {
    // Ignore on unsupported web/API combinations
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 240 });
  } catch {
    // Ignore
  }
}

export function subscribeBackButton(handler: (canGoBack: boolean) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let removed = false;
  let removeFn: (() => Promise<void>) | null = null;
  void App.addListener('backButton', ({ canGoBack }) => handler(canGoBack)).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      removeFn = () => handle.remove();
    }
  });
  return () => {
    removed = true;
    if (removeFn) void removeFn();
  };
}

export function subscribeAppResume(handler: () => void): () => void {
  if (!Capacitor.isNativePlatform()) {
    const onVis = () => {
      if (document.visibilityState === 'visible') handler();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }
  let removed = false;
  let removeFn: (() => Promise<void>) | null = null;
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) handler();
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      removeFn = () => handle.remove();
    }
  });
  return () => {
    removed = true;
    if (removeFn) void removeFn();
  };
}

export function exitNativeApp(): void {
  if (Capacitor.isNativePlatform()) {
    void App.exitApp();
  }
}

export async function getNetworkOnline(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  }
  try {
    const status = await Network.getStatus();
    return status.connected;
  } catch {
    return typeof navigator === 'undefined' ? true : navigator.onLine;
  }
}

export function subscribeNetworkStatus(cb: (online: boolean) => void): () => void {
  if (!Capacitor.isNativePlatform()) {
    const onOnline = () => cb(true);
    const onOffline = () => cb(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }
  let removed = false;
  let removeFn: (() => Promise<void>) | null = null;
  void Network.addListener('networkStatusChange', (status) => {
    cb(status.connected);
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      removeFn = () => handle.remove();
    }
  });
  return () => {
    removed = true;
    if (removeFn) void removeFn();
  };
}

const backHandlers: (() => void)[] = [];

/** While active, the Android back button runs this instead of leaving the screen. Last opened wins. */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!active) return;
    const handler = () => latest.current();
    backHandlers.push(handler);
    return () => {
      backHandlers.splice(backHandlers.indexOf(handler), 1);
    };
  }, [active]);
}

/** Runs the topmost back handler. False when nothing is open. */
export function runBackHandler(): boolean {
  const handler = backHandlers.at(-1);
  handler?.();
  return Boolean(handler);
}
