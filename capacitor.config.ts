import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.sakina.quran',
  appName: 'سكينة',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0c1613',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 2500,
      backgroundColor: '#0c1613',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0c1613',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_sakina',
      iconColor: '#1C6B52',
      sound: 'athan_makkah.mp3',
    },
  },
};

export default config;
