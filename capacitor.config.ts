import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'org.priva.browser',
  appName: 'PRIVA',
  webDir: 'dist-mobile',
  backgroundColor: '#09090B',
  android: {
    allowMixedContent: false,
    backgroundColor: '#09090B',
  },
  ios: {
    backgroundColor: '#09090B',
    contentInset: 'automatic',
  },
  plugins: {
    Browser: {
      presentationStyle: 'fullscreen',
    },
  },
};

export default config;
