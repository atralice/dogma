'use server';

import { requireGitHubRepoToken as requireRepoToken } from './auth';
import { loadMapFromGitHub } from './map-service';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { checkReport, saveLocalChecks } from './db/local-checks';

/** Keeps the result of the local checks that the companion ran (spec 5j). Ids, statuses, a machine hash and a time. */
export async function saveChecks(owner: string, repo: string, report: unknown): Promise<{ saved: boolean }> {
  const token = await requireRepoToken(owner, repo);
  const db = await tryDb();
  if (!db) return { saved: false };
  const { map } = await loadMapFromGitHub(owner, repo, token);
  const checked = checkReport(report, new Set((map.requirements ?? []).map((r) => r.id)));
  if (!checked) return { saved: false };
  await saveLocalChecks(db, await repoId(db, `${owner}/${repo}`), checked);
  return { saved: true };
}
