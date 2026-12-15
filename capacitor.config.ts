const config = {
  appId: 'com.supremetalented.spiritualhome',
  appName: 'Supreme Talented',
  webDir: 'dist',
  ...(process.env.CAPACITOR_SERVER_URL
    ? {
        server: {
          url: process.env.CAPACITOR_SERVER_URL,
          cleartext: false,
        },
      }
    : {}),
  android: {
    allowMixedContent: false,
    backgroundColor: '#143326',
  },
};

export default config;
