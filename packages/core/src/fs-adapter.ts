import { readFileSync, readdirSync, existsSync } from 'fs';
import { extname } from 'path';
import type { VirtualFS } from './types.js';

export class NodeFSAdapter implements VirtualFS {
  async readFile(path: string): Promise<string | null> {
    try {
      if (!existsSync(path)) {
        return null;
      }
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
      if (!existsSync(path)) {
        return [];
      }
      return readdirSync(path).filter(f => {
        const ext = extname(f);
        return ext === '.yaml' || ext === '.yml';
      });
    } catch {
      return [];
    }
  }
}
