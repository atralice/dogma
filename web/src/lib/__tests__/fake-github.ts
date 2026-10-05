import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { loadMap, type AppMap, type VirtualFS } from '@appmap/core';
import type { GitHubPull } from '../db/pulls';
import type { GitHubReader } from '../db/rebuild';
import type { CommitInfo, ReviewInfo } from '../db/sync';
import type { ProviderName } from '../db/secret-names';

const disk: VirtualFS = {
  readFile: async (p) => (existsSync(p) ? readFileSync(p, 'utf-8') : null),
  exists: async (p) => existsSync(p),
  readDir: async (p) => (existsSync(p) ? readdirSync(p) : []),
};
/** This repo's own map, from disk: the fake answers every `mapAt` with it. */
export const ownMap = (): Promise<AppMap> => loadMap(disk, join(__dirname, '..', '..', '..', '..', '.map'));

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

/** GitHub in memory: what a repo has, and how many calls each read made. */
export class FakeGitHub implements GitHubReader {
  calls: Record<string, number> = {};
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
      actions?: ProviderName[];
      firstCommits?: Record<number, string>;
    } = {},
  ) {}
  private count(name: string) {
    this.calls[name] = (this.calls[name] ?? 0) + 1;
  }
  async repos() {
    this.count('repos');
    return this.data.repos ?? ['atralice/appmap'];
  }
  async pulls() {
    this.count('pulls');
    return this.data.pulls ?? [];
  }
  async pullFiles(_: string, n: number) {
    this.count('pullFiles');
    return this.data.files?.[n] ?? [];
  }
  async pullFirstCommitAt(_: string, n: number) {
    this.count('pullFirstCommitAt');
    return this.data.firstCommits?.[n] ?? null;
  }
  async pullReviews(_: string, n: number) {
    this.count('pullReviews');
    return this.data.reviews?.[n] ?? [];
  }
  async mapAt(_: string, sha: string) {
    this.count('mapAt');
    return this.data.maps?.[sha] ?? (this.data.map ?? ownMap)();
  }
  async commitPulls(_: string, sha: string) {
    this.count('commitPulls');
    const c = this.data.commits?.find((x) => x.sha === sha);
    return c?.pr ? [c.pr] : [];
  }
  async commitFiles(_: string, sha: string) {
    this.count('commitFiles');
    return this.data.commits?.find((x) => x.sha === sha)?.files ?? [];
  }
  async actionsNames() {
    this.count('actionsNames');
    return this.data.actions ?? [];
  }
  async defaultCommits() {
    this.count('defaultCommits');
    return (this.data.commits ?? []).map(({ sha, at, author }) => ({ sha, at, author }));
  }
}
