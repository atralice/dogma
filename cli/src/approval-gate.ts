import { execFileSync } from 'child_process';
import { loadMap, approvalStatus, approvalLines } from '@appmap/core';
import type { AppMap, PullReview, VirtualFS } from '@appmap/core';

// `map gate --pr <n>` (D-92-1): the merge gate also needs the stakeholder's approval when the pull request changes a
// part that she decides. It reads the pull request, its files and its reviews from GitHub with GITHUB_TOKEN, and the
// base map from git. The base map says who must approve, so a pull request cannot change that for itself.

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

/** The map of the base branch: fetched by name, so a shallow checkout works too. */
export async function loadBaseMap(root: string, baseRef: string): Promise<AppMap> {
  execFileSync('git', ['-C', root, 'fetch', '--no-tags', '--depth=1', 'origin', baseRef], { stdio: 'ignore' });
  return loadMap(new GitFS(root, 'FETCH_HEAD'), '.map');
}

export interface GitHubEnv {
  token: string;
  /** owner/repo */
  repo: string;
  api?: string;
  fetch?: typeof fetch;
}

/** The most files that GitHub lists in a compare. */
export const COMPARE_LIMIT = 300;

async function get<T>(env: GitHubEnv, path: string): Promise<{ status: number; data: T | null }> {
  const res = await (env.fetch ?? fetch)(`${env.api ?? 'https://api.github.com'}/repos/${env.repo}${path}`, {
    headers: { Authorization: `Bearer ${env.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (res.status === 404) return { status: 404, data: null };
  if (!res.ok) throw new Error(`GitHub ${path}: ${res.status}`);
  return { status: res.status, data: (await res.json()) as T };
}

async function all<T>(env: GitHubEnv, path: string): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; ; page++) {
    const { data } = await get<T[]>(env, `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    out.push(...(data ?? []));
    if (!data || data.length < 100) return out;
  }
}

/** The approval lines of `map gate --pr`: none when the pull request does not need her, or she approved it. */
export async function pullApprovalLines(root: string, head: AppMap, pr: number, env: GitHubEnv, appLogin: string | undefined, base?: AppMap): Promise<string[]> {
  const { data: pull } = await get<{ head: { sha: string }; base: { ref: string } }>(env, `/pulls/${pr}`);
  if (!pull) throw new Error(`No pull request #${pr} in ${env.repo}.`);
  const [files, reviews, baseMap] = await Promise.all([
    all<{ filename: string; previous_filename?: string }>(env, `/pulls/${pr}/files`),
    all<PullReview>(env, `/pulls/${pr}/reviews`),
    base ?? loadBaseMap(root, pull.base.ref),
  ]);
  const status = await approvalStatus({
    base: baseMap,
    head,
    files: files.flatMap(f => [f.filename, ...(f.previous_filename ? [f.previous_filename] : [])]),
    headSha: pull.head.sha,
    reviews,
    appLogin,
    changedFrom: async sha => {
      const { data } = await get<{ files?: Array<{ filename: string; previous_filename?: string }> }>(env, `/compare/${sha}...${pull.head.sha}`);
      // GitHub lists at most 300 files in a compare: a longer list may hide a change in her part, so it reads as unknown.
      if (!data || (data.files ?? []).length >= COMPARE_LIMIT) return null;
      return (data.files ?? []).flatMap(f => [f.filename, ...(f.previous_filename ? [f.previous_filename] : [])]);
    },
  });
  return approvalLines(baseMap, status);
}
