'use server';

import { pack, formatPackMarkdown } from '@appmap/core';
import { requireRepoToken } from './auth';
import { loadMapFromGitHub } from './map-service';

export async function packFeature(owner: string, repo: string, target: string) {
  const loaded = await loadMapFromGitHub(owner, repo, await requireRepoToken(owner, repo));
  const result = pack(loaded.map, target);
  return { json: result, markdown: formatPackMarkdown(result, { repo: loaded.repo, sha: loaded.sha }) };
}
