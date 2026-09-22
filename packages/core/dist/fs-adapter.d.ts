import type { VirtualFS } from './types.js';
export declare class NodeFSAdapter implements VirtualFS {
    readFile(path: string): Promise<string | null>;
    exists(path: string): Promise<boolean>;
    readDir(path: string): Promise<string[]>;
}
