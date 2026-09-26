import { fileURLToPath } from 'node:url';

/** One StyleX setup for the library build, the tests and the gallery, so hashes always match. */
export const stylexOptions = {
  unstable_moduleResolution: { type: 'commonJS' as const, rootDir: fileURLToPath(new URL('.', import.meta.url)) },
};
