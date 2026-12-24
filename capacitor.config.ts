import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.husnmaab.quran',
  appName: 'حسن مآب',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#0c1613',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      // Its logo and colours are in android/app/src/main/res/values/styles.xml
    },
    SystemBars: {
      // index.html already asks for viewport-fit=cover; saying so here avoids a jump on launch.
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
