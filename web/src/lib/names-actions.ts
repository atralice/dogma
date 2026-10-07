'use server';

import { requireGitHubRepoToken as requireRepoToken, requireUser } from './auth';
import { appReader } from './db/github-reader';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { ACTIONS, saveNames } from './db/secret-names';

export type ImportResult = { ok: true; count: number } | { ok: false; error: string };

/** Imports the GitHub Actions secret and variable names of a repo (spec 5e). Names only; a value never leaves memory. */
export async function importActionsNames(owner: string, repo: string): Promise<ImportResult> {
  await requireRepoToken(owner, repo);
  const { token } = await requireUser();
  const db = await tryDb();
  if (!db) return { ok: false, error: 'AppMap keeps imported names in its database, and this deployment has none.' };
  let names;
  try {
    names = await appReader().actionsNames(`${owner}/${repo}`);
  } catch {
    // The error text could hold a part of an answer: it is not passed on or logged.
    return { ok: false, error: 'GitHub did not give the names. The AppMap GitHub App needs the Secrets (read) and Variables (read) permissions.' };
  }
  const id = await repoId(db, `${owner}/${repo}`);
  await saveNames(db, id, ACTIONS, names);
  await db.query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, 'import-names', $2, $3)`, [token?.login?.toLowerCase() ?? null, id, ACTIONS]).catch(() => {});
  return { ok: true, count: names.length };
}
