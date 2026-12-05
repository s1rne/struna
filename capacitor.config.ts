import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.s1rne.struna',
  appName: 'Struna',
  webDir: 'dist',
  backgroundColor: '#050507',
  android: {
    backgroundColor: '#050507',
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
};

export default config;
