import type { VirtualFS } from '@appmap/core';

export interface GitHubFSOptions {
  owner: string;
  repo: string;
  ref?: string;
  token: string;
}

export class GitHubFS implements VirtualFS {
  private owner: string;
  private repo: string;
  private ref: string;
  private token: string;
  private cache: Map<string, string | null> = new Map();

  constructor(options: GitHubFSOptions) {
    this.owner = options.owner;
    this.repo = options.repo;
    this.ref = options.ref || 'HEAD';
    this.token = options.token;
  }

  async readFile(path: string): Promise<string | null> {
    const cacheKey = `${this.owner}/${this.repo}@${this.ref}:${path}`;
    
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey)!;
    }

    try {
      const url = `https://api.github.com/repos/${this.owner}/${this.repo}/contents/${path}?ref=${this.ref}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `token ${this.token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AppMap/1.0',
        },
      });

      if (!response.ok) {
        this.cache.set(cacheKey, null);
        return null;
      }

      const data = await response.json();
      
      if (data.type !== 'file' || !data.content) {
        this.cache.set(cacheKey, null);
        return null;
      }

      const content = Buffer.from(data.content, 'base64').toString('utf-8');
      this.cache.set(cacheKey, content);
      return content;
    } catch (error) {
      this.cache.set(cacheKey, null);
      return null;
    }
  }

  async exists(path: string): Promise<boolean> {
    try {
      const url = `https://api.github.com/repos/${this.owner}/${this.repo}/contents/${path}?ref=${this.ref}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `token ${this.token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AppMap/1.0',
        },
      });
      // Return true for any 200 response (file or directory)
      return response.ok;
    } catch {
      return false;
    }
  }

  async readDir(path: string): Promise<string[]> {
    try {
      const url = `https://api.github.com/repos/${this.owner}/${this.repo}/contents/${path}?ref=${this.ref}`;
      const response = await fetch(url, {
        headers: {
          'Authorization': `token ${this.token}`,
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'AppMap/1.0',
        },
      });

      if (!response.ok) {
        return [];
      }

      const data = await response.json();
      
      if (!Array.isArray(data)) {
        return [];
      }

      return data
        .filter((item: any) => item.type === 'file' && (item.name.endsWith('.yaml') || item.name.endsWith('.yml')))
        .map((item: any) => item.name);
    } catch (error) {
      return [];
    }
  }
}
