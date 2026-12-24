import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNativeAndroid } from '../lib/native';
import { useAthanStore, type AthanSettingsState } from '../stores/useAthanStore';
import { formatPrayerTimeAr, getActiveLocation, getUpcomingPrayersForSchedule } from './athanEngine';

interface AthanItem {
  at: number;
  title: string;
  body: string;
  mode: 'full' | 'short';
}

export interface AthanStatus {
  /** Android lets this app show notifications. */
  notifications: boolean;
  /** Android lets this app ring at the exact minute. */
  exact: boolean;
  /** The athan channel was switched off in Android settings. */
  channelMuted: boolean;
  nextAt?: number;
}

interface AthanPlugin {
  schedule(options: { items: AthanItem[] }): Promise<AthanStatus>;
  clear(): Promise<AthanStatus>;
  getStatus(): Promise<AthanStatus>;
  test(item: AthanItem): Promise<AthanStatus>;
  dismiss(): Promise<void>;
  requestNotifications(): Promise<AthanStatus>;
  openNotificationSettings(): Promise<AthanStatus>;
  openExactAlarmSettings(): Promise<AthanStatus>;
  /** A notification was tapped, including the one that launched the app. */
  addListener(event: 'open', handler: (target: { route: 'athan' | 'audio' }) => void): Promise<PluginListenerHandle>;
}

/** android/app/src/main/java/app/sakina/quran/AthanPlugin.java */
export const Athan = registerPlugin<AthanPlugin>('Athan');

/** Android keeps ringing this long without the app being opened. */
const SCHEDULE_DAYS = 30;

function buildItems(settings: AthanSettingsState): AthanItem[] {
  const { label, tz } = getActiveLocation(settings);
  const upcoming = getUpcomingPrayersForSchedule(settings, SCHEDULE_DAYS);
  return upcoming.map(({ prayer, labelAr, at, mode }, index) => ({
    at: at.getTime(),
    title: prayer === 'sunrise' ? 'الشروق' : `أذان ${labelAr}`,
    body:
      index === upcoming.length - 1
        ? 'هذا آخر أذان مجدول. افتح التطبيق لتستمر التنبيهات.'
        : `${formatPrayerTimeAr(at, tz)} · ${label}`,
    mode: mode === 'full_athan' ? 'full' : 'short',
  }));
}

/** Hands Android the coming month of prayers, or clears them when alerts are off. */
export async function syncAthanAlarms(): Promise<AthanStatus | null> {
  if (!isNativeAndroid()) return null;
  const settings = useAthanStore.getState();
  try {
    return settings.notificationsEnabled
      ? await Athan.schedule({ items: buildItems(settings) })
      : await Athan.clear();
  } catch (error) {
    console.error('Could not schedule the athan', error);
    return null;
  }
}

/** Keeps the alarms in step with every setting that moves or mutes a prayer. */
export function watchAthanSettings(): () => void {
  if (!isNativeAndroid()) return () => {};
  let timer = 0;
  void syncAthanAlarms();
  const unsubscribe = useAthanStore.subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void syncAthanAlarms(), 400);
  });
  return () => {
    window.clearTimeout(timer);
    unsubscribe();
  };
}

/** Asks Android for permission and turns the alarms on if it is granted. */
export async function enableAthan(): Promise<AthanStatus> {
  const status = await Athan.requestNotifications();
  if (status.notifications) useAthanStore.getState().setNotificationsEnabled(true);
  return status;
}

export function testAthanNotification(mode: AthanItem['mode']): Promise<AthanStatus> {
  return Athan.test({
    at: Date.now(),
    title: 'تجربة الأذان',
    body: 'هكذا يصلك التنبيه عند دخول وقت الصلاة.',
    mode,
  });
}

// ---------- In-page athan (web, and Android when alerts are off) ----------

let activeAthanAudio: HTMLAudioElement | null = null;

export function playAthanAudio(kind: 'full' | 'short', onEnded?: () => void): void {
  stopAthanAudio();
  const audio = new Audio(kind === 'full' ? '/audio/athan-makkah.mp3' : '/audio/athan-takbeer.mp3');
  const finish = () => {
    if (activeAthanAudio === audio) activeAthanAudio = null;
    onEnded?.();
  };
  audio.onended = finish;
  activeAthanAudio = audio;
  audio.play().catch(finish);
}

export function stopAthanAudio(): void {
  activeAthanAudio?.pause();
  activeAthanAudio = null;
}
