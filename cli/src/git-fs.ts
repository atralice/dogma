import { execFileSync } from 'child_process';
import type { VirtualFS } from '@appmap/core';

/** `VirtualFS` over one commit of a git repo. Missing paths read as `null` / `[]`. */
export class GitFS implements VirtualFS {
  constructor(private root: string, private rev: string) {}
  private git(...args: string[]): string {
    return execFileSync('git', ['-C', this.root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 * 1024 * 1024 });
  }
  async readFile(path: string): Promise<string | null> {
    try {
      return this.git('show', `${this.rev}:${path}`);
    } catch {
      return null;
    }
  }
  /** True when the commit is there: in a shallow clone, a parent commit can be missing. */
  hasCommit(): boolean {
    try {
      this.git('rev-parse', '--verify', '--quiet', `${this.rev}^{commit}`);
      return true;
    } catch {
      return false;
    }
  }
  async exists(path: string): Promise<boolean> {
    try {
      this.git('cat-file', '-e', `${this.rev}:${path}`);
      return true;
    } catch {
      return false;
    }
  }
  async readDir(path: string): Promise<string[]> {
    try {
      return this.git('ls-tree', '--name-only', this.rev, `${path.replace(/\/$/, '')}/`).split('\n').filter(Boolean).map(p => p.split('/').pop()!);
    } catch {
      return [];
    }
  }
}

/** The paths that changed from `rev` to the working tree's HEAD, renames on both sides. */
export function changedFiles(root: string, rev: string): string[] {
  const out = execFileSync('git', ['-C', root, 'diff', '--name-only', '--no-renames', rev, 'HEAD'], { encoding: 'utf8' });
  return out.split('\n').filter(Boolean);
}
