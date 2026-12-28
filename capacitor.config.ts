// Configuration ready for Capacitor Android packaging (Phase 4)
// Run `npm install @capacitor/core @capacitor/cli @capacitor/android && npx cap add android`
// when ready to build the native APK/AAB.
const config = {
  appId: 'com.antigravity.poolsito',
  appName: 'Poolsito',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#0e1713',
      showSpinner: false,
    },
  },
};

export default config;
