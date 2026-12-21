import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { AthanSettingsState } from '../stores/useAthanStore';
import { getUpcomingPrayersForSchedule } from './athanEngine';

// Canonical channel IDs — must match MainActivity.java exactly to prevent immutable drift
export const ATHAN_CHANNEL_FULL_ID = 'sakina_athan_full_v1';
export const ATHAN_CHANNEL_SHORT_ID = 'sakina_athan_short_v1';

let activeAthanAudio: HTMLAudioElement | null = null;

export function playAthanAudio(kind: 'full' | 'short', onEnded?: () => void): boolean {
  stopAthanAudio();
  try {
    const file = kind === 'full' ? './audio/athan-makkah.mp3' : './audio/athan-takbeer.mp3';
    const audio = new Audio(file);
    audio.preload = 'auto';
    audio.onended = () => {
      activeAthanAudio = null;
      onEnded?.();
    };
    activeAthanAudio = audio;
    void audio.play().catch((err) => {
      console.warn('Athan audio playback blocked or failed:', err);
      activeAthanAudio = null;
      onEnded?.();
    });
    return true;
  } catch {
    return false;
  }
}

export function stopAthanAudio(): void {
  if (!activeAthanAudio) return;
  try {
    activeAthanAudio.pause();
    activeAthanAudio.currentTime = 0;
  } catch {}
  activeAthanAudio = null;
}

export function isAthanAudioPlaying(): boolean {
  return activeAthanAudio !== null && !activeAthanAudio.paused;
}

export async function ensureAthanChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: ATHAN_CHANNEL_FULL_ID,
      name: 'الأذان الكامل',
      description: 'تنبيهات أوقات الصلاة بصوت الأذان الكامل بدون إنترنت',
      importance: 5,
      visibility: 1,
      sound: 'athan_makkah.mp3',
      vibration: true,
      lights: true,
      lightColor: '#1C6B52',
    });
    await LocalNotifications.createChannel({
      id: ATHAN_CHANNEL_SHORT_ID,
      name: 'تنبيه الأذان القصير',
      description: 'تنبيه مختصر بتكبيرة الإحرام عند دخول وقت الصلاة',
      importance: 4,
      visibility: 1,
      sound: 'athan_takbeer.mp3',
      vibration: true,
      lights: true,
      lightColor: '#1C6B52',
    });
  } catch (err) {
    console.warn('Failed to create Athan notification channels:', err);
  }
}

export async function requestAthanPermissions(): Promise<'granted' | 'denied'> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification !== 'undefined') {
      const res = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
      return res === 'granted' ? 'granted' : 'denied';
    }
    return 'denied';
  }
  try {
    await ensureAthanChannels();
    const res = await LocalNotifications.requestPermissions();
    return res.display === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export async function checkAthanPermission(): Promise<'granted' | 'prompt' | 'denied'> {
  if (!Capacitor.isNativePlatform()) {
    if (typeof Notification === 'undefined') return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return 'prompt';
  }
  try {
    const res = await LocalNotifications.checkPermissions();
    if (res.display === 'granted') return 'granted';
    if (res.display === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'denied';
  }
}

export async function cancelScheduledAthanNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= 1000 && n.id < 1200);
    if (ours.length > 0) {
      await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    }
  } catch {
    // Ignore
  }
}

export async function checkExactAlarmGranted(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted';
  } catch {
    return true;
  }
}

export async function promptExactAlarmSetting(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const res = await LocalNotifications.changeExactNotificationSetting();
    return res.exact_alarm === 'granted';
  } catch {
    return false;
  }
}

export async function scheduleUpcomingAthanNotifications(
  settings: Pick<
    AthanSettingsState,
    | 'city'
    | 'customCoords'
    | 'useGps'
    | 'calculationMethod'
    | 'madhab'
    | 'adjustments'
    | 'prayerAlerts'
    | 'notificationsEnabled'
  >,
): Promise<{ scheduled: number; permission: 'granted' | 'denied' | 'web' }> {
  if (!Capacitor.isNativePlatform()) {
    return { scheduled: 0, permission: 'web' };
  }

  await cancelScheduledAthanNotifications();

  if (!settings.notificationsEnabled) {
    return { scheduled: 0, permission: 'granted' };
  }

  const perm = await checkAthanPermission();
  if (perm !== 'granted') {
    return { scheduled: 0, permission: 'denied' };
  }

  await ensureAthanChannels();

  const items = getUpcomingPrayersForSchedule(settings, 7);
  if (items.length === 0) {
    return { scheduled: 0, permission: 'granted' };
  }

  const notifications = items.map((item) => ({
    id: item.id,
    title: item.prayer === 'sunrise' ? 'حان وقت الشروق' : `حان الآن موعد أذان ${item.labelAr}`,
    body:
      item.prayer === 'sunrise'
        ? 'أشرقت الشمس · سكينة'
        : item.prayer === 'fajr'
          ? 'الصلاة خيرٌ من النوم · سكينة'
          : 'حيّ على الصلاة · سكينة',
    channelId: item.mode === 'full_athan' ? ATHAN_CHANNEL_FULL_ID : ATHAN_CHANNEL_SHORT_ID,
    sound: item.mode === 'full_athan' ? 'athan_makkah.mp3' : 'athan_takbeer.mp3',
    smallIcon: 'ic_stat_sakina',
    iconColor: '#1C6B52',
    schedule: {
      at: item.at,
      allowWhileIdle: true,
    },
  }));

  try {
    await LocalNotifications.schedule({ notifications });
    return { scheduled: notifications.length, permission: 'granted' };
  } catch (err) {
    console.warn('Athan local notification scheduling failed:', err);
    return { scheduled: 0, permission: 'granted' };
  }
}
