import type { VirtualFS } from '@appmap/core';
import { github } from './github';

export interface GitHubFSOptions {
  owner: string;
  repo: string;
  ref?: string;
  token: string;
}

/** Read-only `VirtualFS` over the GitHub contents API. Network errors read as missing. */
export class GitHubFS implements VirtualFS {
  private files = new Map<string, string | null>();

  constructor(private options: GitHubFSOptions) {}

  private async get(path: string): Promise<any> {
    const { owner, repo, ref = 'HEAD', token } = this.options;
    try {
      const res = await github(`/repos/${owner}/${repo}/contents/${path}?ref=${ref}`, token);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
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
