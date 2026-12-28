import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

const appVersion = (process.env.VITE_APP_VERSION || pkg.version).replace(/^v/i, '');

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: true,
  },
});
