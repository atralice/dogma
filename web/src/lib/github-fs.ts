import type { VirtualFS } from '@appmap/core';
import { github } from './github';

export interface GitHubFSOptions {
  owner: string;
  repo: string;
  /** A commit SHA, so every read comes from the same snapshot. */
  ref: string;
  token: string;
}

/**
 * Read-only `VirtualFS` over the GitHub contents API. A 404 reads as missing; anything else
 * (401/403, rate limit, 5xx, network) throws, so auth or outage problems aren't mistaken for an
 * empty map.
 */
export class GitHubFS implements VirtualFS {
  private files = new Map<string, string | null>();

  constructor(private options: GitHubFSOptions) {}

  private async get(path: string): Promise<any> {
    const { owner, repo, ref, token } = this.options;
    const res = await github(`/repos/${owner}/${repo}/contents/${path}?ref=${ref}`, token);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub ${res.status} reading ${path}: ${await res.text().catch(() => res.statusText)}`);
    return res.json();
  }

  async readFile(path: string): Promise<string | null> {
    if (!this.files.has(path)) {
      const data = await this.get(path);
      this.files.set(path, data?.type === 'file' && data.content ? Buffer.from(data.content, 'base64').toString('utf-8') : null);
    }
    return this.files.get(path)!;
  }

  async exists(path: string): Promise<boolean> {
    return (await this.get(path)) !== null;
  }

  async readDir(path: string): Promise<string[]> {
    const data = await this.get(path);
    if (!Array.isArray(data)) return [];
    return data.filter((item) => item.type === 'file' && /\.ya?ml$/.test(item.name)).map((item) => item.name);
  }
}
