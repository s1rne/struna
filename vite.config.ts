import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [preact()],
  worker: { format: 'es' },
  server: { port: 5190, host: true },
});
