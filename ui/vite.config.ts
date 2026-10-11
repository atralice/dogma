import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { stylexOptions } from './stylex.config.js';

// Library build: compiled ESM + one stylesheet (renamed to dist/styles.css by scripts/build-styles.mjs). Two entries: the
// components (index, a 'use client' module) and the app map as data (app-map, pure functions a server can call).
// Consumers import the CSS once and don't need StyleX in their own build.
export default defineConfig({
  plugins: [stylex.vite(stylexOptions), react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    lib: { entry: { index: 'src/index.ts', 'app-map': 'src/app-map.ts' }, formats: ['es'], fileName: (_format, name) => `${name}.js` },
    rollupOptions: {
      // React Flow is a dependency the consumer installs; its base stylesheet goes into dist/styles.css.
      external: (id) => ['react', 'react-dom', 'react/jsx-runtime', '@stylexjs/stylex'].includes(id) || (id.startsWith('@xyflow/') && !id.endsWith('.css')),
      // Components use hooks and context, so the index entry is a client module. Bundlers drop per-file directives, so
      // the directive goes on the output instead. Only on index: the app-map entry and the chunk it shares with index
      // hold pure functions, and a server must be able to call them.
      output: { banner: (chunk) => (chunk.isEntry && chunk.name === 'index' ? "'use client';" : '') },
    },
  },
});
