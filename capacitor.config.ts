import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.birthday.harbourchaos',
  appName: 'Victoria Harbour Chaos',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#09151c'
  }
};

export default config;
