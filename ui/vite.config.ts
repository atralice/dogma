import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { stylexOptions } from './stylex.config.js';

// Library build: compiled ESM (a 'use client' module) + one stylesheet (renamed to dist/styles.css by scripts/build-styles.mjs).
// Consumers import the CSS once and don't need StyleX in their own build.
export default defineConfig({
  plugins: [stylex.vite(stylexOptions), react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: 'index' },
    rollupOptions: {
      // React Flow is a dependency the consumer installs; its base stylesheet goes into dist/styles.css.
      external: (id) => ['react', 'react-dom', 'react/jsx-runtime', '@stylexjs/stylex'].includes(id) || (id.startsWith('@xyflow/') && !id.endsWith('.css')),
      // Components use hooks and context, so the whole bundle is a client module. Bundlers drop
      // per-file directives, so the directive goes on the output instead.
      output: { banner: "'use client';" },
    },
  },
});
