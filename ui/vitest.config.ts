import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import stylex from '@stylexjs/unplugin';
import { stylexOptions } from './stylex.config.js';

/**
 * StyleX must be compiled in tests too (`stylex.create` throws at runtime otherwise), but only the
 * transform is needed. The plugin's dev-server hook starts a timer that is cleared only when an HTTP
 * server closes; Vitest never starts one, so the hook would keep the process alive after the run.
 */
function stylexTransformOnly(): Plugin {
  const { configureServer: _devServer, ...plugin } = stylex.vite(stylexOptions) as Plugin;
  return plugin;
}

export default defineConfig({
  plugins: [stylexTransformOnly(), react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    include: ['src/**/__tests/*.test.{ts,tsx}'],
  },
});
