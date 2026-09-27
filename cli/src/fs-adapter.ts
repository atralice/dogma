import { existsSync, readFileSync, readdirSync } from 'fs';
import type { VirtualFS } from '@appmap/core';

/** `VirtualFS` over the local disk. Missing paths read as `null` / `[]`. */
export class NodeFSAdapter implements VirtualFS {
  async readFile(path: string): Promise<string | null> {
    try {
      return readFileSync(path, 'utf-8');
    } catch {
      return null;
    }
  }

  async exists(path: string): Promise<boolean> {
    return existsSync(path);
  }

  async readDir(path: string): Promise<string[]> {
    try {
      return readdirSync(path);
    } catch {
      return [];
    }
  }
}
