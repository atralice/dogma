import { loadMap, type AppMap, type VirtualFS } from '@appmap/core';
import { github, json, repoPath } from './github';
import { ttlCache } from './ttl-cache';

export interface GitHubFSOptions {
  owner: string;
  repo: string;
  /** A commit SHA, so every read comes from the same snapshot. */
  ref: string;
  token: string;
  /** The one folder this FS reads. Default: `.map`. The blueprint branch has `decisions` at its top (D-78). */
  root?: string;
}

// File contents by blob SHA. A blob SHA names one content forever, so a new commit fetches only the files it changed.
const blobs = ttlCache<string>(5000);
const DAY = 24 * 60 * 60 * 1000;

/**
 * Read-only `VirtualFS` over the GitHub Git data API. The first read lists every file under `root` with two
 * calls (the commit's top tree, then the `root` tree); each file is then one call, or none when its blob is
 * cached. A 404 reads as missing; anything else (401/403, rate limit, 5xx, network) throws, so auth or outage
 * problems aren't mistaken for an empty map.
 */
/** The branch that holds the plans and the decisions of a repo (D-78). */
export const BLUEPRINT = 'blueprint';

/**
 * The map of one commit. When the map says that its decisions live on the blueprint, they come from the head of
 * that branch, whatever the commit of the map: the decisions are not a part of a code branch any more.
 */
export function loadRepoMap(options: GitHubFSOptions): Promise<AppMap> {
  return loadMap(new GitHubFS(options), '.map', config => (config.decisions === 'blueprint' ? new GitHubFS({ ...options, ref: BLUEPRINT, root: 'decisions' }) : undefined));
}

export class GitHubFS implements VirtualFS {
  private index?: Promise<Map<string, string>>;

  constructor(private options: GitHubFSOptions) {}

  /** Path (`root/...`) → blob SHA, for every file under `root`. */
  private files(): Promise<Map<string, string>> {
    this.index ??= (async () => {
      const { owner, repo, ref, token } = this.options;
      const root = this.options.root ?? '.map'; // the only folder this FS reads; paths outside it read as missing
      const base = `${repoPath(owner, repo)}/git/trees`;
      const files = new Map<string, string>();

      const top = await github(`${base}/${encodeURIComponent(ref)}`, token);
      // 404: no such commit. 409: the repo is empty (no commits yet). Both read as no map.
      if (top.status === 404 || top.status === 409) return files;
      const dir = (await json<{ tree: TreeEntry[] }>(top, `GitHub tree of ${ref}`)).tree.find((e) => e.path === root && e.type === 'tree');
      if (!dir) return files;

      const res = await json<{ tree: TreeEntry[]; truncated: boolean }>(await github(`${base}/${dir.sha}?recursive=1`, token), `GitHub tree of ${root}`);
      if (res.truncated) throw new Error(`GitHub listed only part of ${root}/: it has too many files`);
      for (const e of res.tree) if (e.type === 'blob') files.set(`${root}/${e.path}`, e.sha);
      return files;
    })();
    this.index.catch(() => (this.index = undefined)); // a failed listing is not kept
    return this.index;
  }

  async readFile(path: string): Promise<string | null> {
    const sha = (await this.files()).get(path);
    if (!sha) return null;
    const { owner, repo, token } = this.options;
    return blobs(`${owner}/${repo}@${sha}`.toLowerCase(), DAY, async () => {
      const blob = await json<{ content: string }>(await github(`${repoPath(owner, repo)}/git/blobs/${sha}`, token), `GitHub blob of ${path}`);
      return Buffer.from(blob.content, 'base64').toString('utf-8');
    });
  }

  async exists(path: string): Promise<boolean> {
    const files = await this.files();
    return files.has(path) || [...files.keys()].some((p) => p.startsWith(`${path}/`));
  }

  async readDir(path: string): Promise<string[]> {
    const names: string[] = [];
    for (const p of (await this.files()).keys()) {
      const name = p.startsWith(`${path}/`) ? p.slice(path.length + 1) : '';
      if (name && !name.includes('/')) names.push(name);
    }
    return names;
  }
}

interface TreeEntry {
  path: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
}
