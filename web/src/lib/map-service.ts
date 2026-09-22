import { loadMap, type AppMap } from '@appmap/core';
import { GitHubFS } from './github-fs';

interface CacheEntry {
  map: AppMap;
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();
const CACHE_TTL = 5 * 60 * 1000;

export interface LoadedMap {
  map: AppMap;
  sha: string;
  repo: string;
}

export async function loadMapFromGitHub(
  owner: string,
  repo: string,
  token: string,
  ref: string = 'HEAD'
): Promise<LoadedMap> {
  const defaultBranch = ref === 'HEAD' ? await getDefaultBranch(owner, repo, token) : ref;
  const sha = await getRefSha(owner, repo, defaultBranch, token);
  const cacheKey = `${owner}/${repo}@${sha}`;

  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return { map: cached.map, sha, repo: `${owner}/${repo}` };
  }

  const fs = new GitHubFS({ owner, repo, ref: defaultBranch, token });
  const map = await loadMap(fs, '.map');

  cache.set(cacheKey, { map, timestamp: Date.now() });

  if (cache.size > 100) {
    const oldest = Array.from(cache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp)[0];
    cache.delete(oldest[0]);
  }

  return { map, sha, repo: `${owner}/${repo}` };
}

async function getDefaultBranch(owner: string, repo: string, token: string): Promise<string> {
  const url = `https://api.github.com/repos/${owner}/${repo}`;
  const response = await fetch(url, {
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to get repo info: ${response.statusText}`);
  }

  const data = await response.json();
  return data.default_branch || 'main';
}

async function getRefSha(owner: string, repo: string, ref: string, token: string): Promise<string> {
  const url = `https://api.github.com/repos/${owner}/${repo}/git/ref/heads/${ref}`;
  const response = await fetch(url, {
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!response.ok) {
    return ref;
  }

  const data = await response.json();
  return data.object.sha;
}

export async function listUserRepos(token: string): Promise<Array<{ owner: string; repo: string; hasMap: boolean }>> {
  const url = 'https://api.github.com/user/repos?per_page=100&affiliation=owner,collaborator';
  const response = await fetch(url, {
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!response.ok) {
    return [];
  }

  const repos = await response.json();
  
  const results = await Promise.all(
    repos.map(async (repo: any) => {
      const owner = repo.owner.login;
      const name = repo.name;
      const hasMap = await checkForMapDir(owner, name, token);
      return { owner, repo: name, hasMap };
    })
  );

  return results.filter(r => r.hasMap);
}

async function checkForMapDir(owner: string, repo: string, token: string): Promise<boolean> {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/.map/appmap.yaml`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AppMap/1.0',
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}
