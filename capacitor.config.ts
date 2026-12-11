import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tokobangunan.pos',
  appName: 'Kasir Bangunan',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
