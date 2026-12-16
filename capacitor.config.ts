const isAdminTarget =
  process.env.CAPACITOR_APP_TARGET === 'admin' ||
  process.env.VITE_APP_TARGET === 'admin' ||
  process.env.CAPACITOR_APP_ID === 'com.supremetalented.admin';

const appId =
  process.env.CAPACITOR_APP_ID?.trim() ||
  (isAdminTarget ? 'com.supremetalented.admin' : 'com.supremetalented.spiritualhome');
const appName =
  process.env.CAPACITOR_APP_NAME?.trim() ||
  (isAdminTarget ? 'Supreme Admin' : 'Supreme Talented');
const webDir =
  process.env.CAPACITOR_WEB_DIR?.trim() ||
  (isAdminTarget ? 'dist-admin' : 'dist');

const config = {
  appId,
  appName,
  webDir,
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    SplashScreen: {
      launchShowDuration: 1600,
      backgroundColor: '#143326',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#143326',
  },
};

export default config;
