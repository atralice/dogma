'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from './auth';
import { loadMapFromGitHub } from './map-service';
import { pack, whoowns, formatPackMarkdown, formatWhoOwnsMarkdown } from '@appmap/core';

export async function getMapData(owner: string, repo: string) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    throw new Error('Not authenticated');
  }

  const { map } = await loadMapFromGitHub(owner, repo, session.accessToken as string);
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
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    throw new Error('Not authenticated');
  }

  const loaded = await loadMapFromGitHub(owner, repo, session.accessToken as string);
  const result = pack(loaded.map, target);
  
  return {
    json: result,
    markdown: formatPackMarkdown(result, { repo: loaded.repo, sha: loaded.sha }),
  };
}

export async function getWhoOwns(owner: string, repo: string, subject: string | null) {
  const session = await getServerSession(authOptions);
  if (!session?.accessToken) {
    throw new Error('Not authenticated');
  }

  const loaded = await loadMapFromGitHub(owner, repo, session.accessToken as string);
  const result = whoowns(loaded.map, subject);
  
  return {
    json: result,
    markdown: formatWhoOwnsMarkdown(result, { repo: loaded.repo, sha: loaded.sha }),
  };
}
