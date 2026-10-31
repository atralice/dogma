// Kept equal to package.json "version" by a test. The bundled bin has no package.json to read.
export const VERSION = '0.2.0';

declare const __BUILD_ID__: string | undefined;
/** A hash of the sources, set by the bundle script. The same sources give the same id, so the CI bundle check holds. */
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
