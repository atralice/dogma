import { execFileSync, execSync } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { loadMap, type AppMap, type VirtualFS } from '@appmap/core';
import type { GitHubPull } from '../db/pulls';
import type { GitHubReader } from '../db/rebuild';
import type { CommitInfo, ReviewInfo } from '../db/sync';

const repo = join(__dirname, '..', '..', '..', '..');
export const disk: VirtualFS = {
  readFile: async (p) => (existsSync(p) ? readFileSync(p, 'utf-8') : null),
  exists: async (p) => existsSync(p),
  readDir: async (p) => (existsSync(p) ? readdirSync(p) : []),
};

let blueprintDir: string | undefined;
/** This repo's decisions are on the blueprint branch (D-78). The tests unpack it one time; CI fetches it as origin/blueprint. */
export function ownBlueprint(): VirtualFS {
  if (!blueprintDir) {
    const ref = ['refs/remotes/origin/blueprint', 'refs/heads/blueprint'].find((r) => {
      try { execFileSync('git', ['rev-parse', '--verify', '-q', r], { cwd: repo, stdio: 'ignore' }); return true; } catch { return false; }
    });
    if (!ref) throw new Error('No blueprint branch. Run git fetch origin blueprint:refs/remotes/origin/blueprint');
    const dir = mkdtempSync(join(tmpdir(), 'appmap-blueprint-'));
    execSync(`git archive ${ref} decisions | tar -x -C "${dir}"`, { cwd: repo });
    blueprintDir = dir;
  }
  const root = blueprintDir;
  return { readFile: (p) => disk.readFile(join(root, p)), exists: (p) => disk.exists(join(root, p)), readDir: (p) => disk.readDir(join(root, p)) };
}

/** This repo's own map, from disk and the blueprint: the fake answers every `mapAt` with it. */
export const ownMap = (): Promise<AppMap> => loadMap(disk, join(repo, '.map'), ownBlueprint());

export const pull = (number: number, over: Partial<GitHubPull> = {}): GitHubPull => ({
  number,
  state: 'closed',
  draft: false,
  merged_at: null,
  closed_at: null,
  created_at: '2026-10-01T10:00:00Z',
  body: '',
  user: { login: 'Atralice' },
  head: { ref: `claude/${number}-work`, sha: `sha${number}` },
  base: { ref: 'main' },
  ...over,
});

export interface FakeCommit extends CommitInfo {
  files: string[];
  /** The merged pull request that brought it. */
  pr?: number;
}

/** GitHub in memory: what a repo has. */
export class FakeGitHub implements GitHubReader {
  constructor(
    public data: {
      repos?: string[];
      pulls?: GitHubPull[];
      files?: Record<number, string[]>;
      reviews?: Record<number, ReviewInfo[]>;
      commits?: FakeCommit[];
      map?: () => Promise<AppMap>;
      /** The map at a sha; any other sha gets `map`, else this repo's own map. */
      maps?: Record<string, AppMap>;
      firstCommits?: Record<number, string>;
      /** The commits of each pull request, by sha. */
      prCommits?: Record<number, string[]>;
    } = {},
  ) {}
  async repos() {
    return this.data.repos ?? ['atralice/appmap'];
  }
  async pulls() {
    return this.data.pulls ?? [];
  }
  async openPulls() {
    return (this.data.pulls ?? []).filter((p) => p.state === 'open');
  }
  async pullFiles(_: string, n: number) {
    return this.data.files?.[n] ?? [];
  }
  async pullCommits(_: string, n: number) {
    const first = this.data.firstCommits?.[n];
    return [...(first ? [{ sha: `first${n}`, at: first }] : []), ...(this.data.prCommits?.[n] ?? []).map((sha) => ({ sha, at: null }))];
  }
  async pullReviews(_: string, n: number) {
    return this.data.reviews?.[n] ?? [];
  }
  async mapAt(_: string, sha: string) {
    return this.data.maps?.[sha] ?? (this.data.map ?? ownMap)();
  }
  async commitPulls(_: string, sha: string) {
    const c = this.data.commits?.find((x) => x.sha === sha);
    return c?.pr ? [c.pr] : [];
  }
  async commitFiles(_: string, sha: string) {
    return this.data.commits?.find((x) => x.sha === sha)?.files ?? [];
  }
  async defaultCommits() {
    return (this.data.commits ?? []).map(({ sha, at, author }) => ({ sha, at, author }));
  }
}
