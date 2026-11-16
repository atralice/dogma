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

/** The branch that holds the plans and the decisions of a repo (D-78). One fixed name, so no repo needs a setting. */
export const BLUEPRINT = 'blueprint';

/**
 * Where the blueprint branch is read from: the local branch when there is one, else the copy of the remote, else null.
 * It does not use the network: a read command never waits for a fetch.
 */
export function blueprintRev(root: string): { rev: string; sha: string } | null {
  for (const rev of [`refs/heads/${BLUEPRINT}`, `refs/remotes/origin/${BLUEPRINT}`]) {
    try {
      const sha = execFileSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `${rev}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (sha) return { rev, sha };
    } catch {
      // no such ref: try the next one
    }
  }
  return null;
}

/**
 * `VirtualFS` over one folder of one commit, read with two git calls in all. The control hook loads the map before
 * every edit, and one `git show` for each decision file is too slow for that.
 */
export class GitDirFS implements VirtualFS {
  private files: Map<string, string> | null = null;
  private found = false;
  constructor(private root: string, private rev: string, private dir: string) {}
  private load(): Map<string, string> {
    if (this.files) return this.files;
    const files = new Map<string, string>();
    const git = (args: string[], input?: string): Buffer =>
      execFileSync('git', ['-C', this.root, ...args], { input, stdio: ['pipe', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });
    try {
      const names = git(['ls-tree', '-z', '--name-only', this.rev, `${this.dir}/`]).toString('utf8').split('\0').filter(Boolean);
      this.found = true;
      if (names.length > 0) {
        // `cat-file --batch` answers each name with a header line, then the content and a newline. Sizes are in bytes.
        const out = git(['cat-file', '--batch'], names.map(n => `${this.rev}:${n}`).join('\n') + '\n');
        let at = 0;
        for (const name of names) {
          const eol = out.indexOf(10, at);
          const [, type, size] = out.subarray(at, eol).toString('utf8').split(' ');
          at = eol + 1;
          if (type === 'missing') continue;
          if (type === 'blob') files.set(name, out.subarray(at, at + Number(size)).toString('utf8'));
          at += Number(size) + 1;
        }
      }
    } catch {
      // no such commit or folder: it reads as empty
    }
    return (this.files = files);
  }
  async readFile(path: string): Promise<string | null> {
    return this.load().get(path) ?? null;
  }
  async exists(path: string): Promise<boolean> {
    return this.load().has(path) || (path.replace(/\/$/, '') === this.dir && this.found);
  }
  async readDir(path: string): Promise<string[]> {
    const dir = path.replace(/\/$/, '');
    return dir === this.dir ? [...this.load().keys()].map(n => n.slice(dir.length + 1)) : [];
  }
}

/** The paths that changed from `rev` to the working tree's HEAD, renames on both sides. */
export function changedFiles(root: string, rev: string): string[] {
  const out = execFileSync('git', ['-C', root, 'diff', '--name-only', '--no-renames', rev, 'HEAD'], { encoding: 'utf8' });
  return out.split('\n').filter(Boolean);
}
