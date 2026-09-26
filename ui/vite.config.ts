import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { stylexOptions } from './stylex.config.js';

// Library build: compiled ESM + one stylesheet (renamed to dist/styles.css by scripts/build-styles.mjs).
// Consumers import the CSS once and don't need StyleX in their own build.
export default defineConfig({
  plugins: [stylex.vite(stylexOptions), react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index' },
    rollupOptions: {
      external: ['react', 'react-dom', 'react/jsx-runtime', '@stylexjs/stylex'],
    },
  },
});
