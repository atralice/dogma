import type { AppMap, VirtualFS } from './types.js';
export declare function validate(map: AppMap, fs: VirtualFS, basePath?: string): Promise<string[]>;
