import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { stylexOptions } from '../stylex.config.js';

export default defineConfig({
  plugins: [stylex.vite({ ...stylexOptions, devMode: 'full' }), react()],
  server: { port: 5178 },
  build: { outDir: '../dist-gallery', emptyOutDir: true },
});
