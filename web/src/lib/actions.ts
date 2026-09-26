'use server';

import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { authOptions } from './auth';
import { loadMapFromGitHub } from './map-service';
import { pack, whoowns, formatPackMarkdown, formatWhoOwnsMarkdown } from '@appmap/core';
import { isAppMode, createAppInstallationToken, isRepoInInstallation } from './github-app';

async function getAccessToken(owner: string, repo: string): Promise<string> {
  const session = await getServerSession(authOptions);
  if (!session) {
    throw new Error('Not authenticated');
  }

  if (isAppMode()) {
    // Verify owner/repo belongs to installation before any read
    const isAuthorized = await isRepoInInstallation(owner, repo);
    if (!isAuthorized) {
      throw new Error(`Repository ${owner}/${repo} is not in the GitHub App installation`);
    }
    
    // App mode: createAppInstallationToken → Contents (cached ~50min)
    return await createAppInstallationToken(owner, repo);
  }

  // oauth_repo mode: user JWT via getToken()
  const token = await getToken({
    req: { cookies: await cookies() } as any,
    secret: process.env.NEXTAUTH_SECRET,
  });

  if (!token?.accessToken) {
    throw new Error('No access token available');
  }

  return token.accessToken as string;
}

export async function getMapData(owner: string, repo: string) {
  const accessToken = await getAccessToken(owner, repo);
  const { map } = await loadMapFromGitHub(owner, repo, accessToken);
  
  return {
    config: map.config,
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    decisions: map.decisions.map(d => d.data),
    ownership: map.ownership,
    criticality: map.criticality,
    errors: map.errors,
  };
}

export async function packFeature(owner: string, repo: string, target: string) {
  const accessToken = await getAccessToken(owner, repo);
  const loaded = await loadMapFromGitHub(owner, repo, accessToken);
  const result = pack(loaded.map, target);
  
  return {
    json: result,
    markdown: formatPackMarkdown(result, { repo: loaded.repo, sha: loaded.sha }),
  };
}

export async function getWhoOwns(owner: string, repo: string, subject: string | null) {
  const accessToken = await getAccessToken(owner, repo);
  const loaded = await loadMapFromGitHub(owner, repo, accessToken);
  const result = whoowns(loaded.map, subject);
  
  return {
    json: result,
    markdown: formatWhoOwnsMarkdown(result, { repo: loaded.repo, sha: loaded.sha }),
  };
}
