'use server';

import { requireRepoToken, requireUser } from './auth';
import { github, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { defaultBranchOf, loadMapAt } from './map-service';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { checkControlEdits, controlIssue } from './control-requests';
import { signedInPerson, visitorKey } from './signed-in-person';

export type ControlResult = { ok: true; url: string; issue: number } | { ok: false; error: string };

/**
 * The stakeholder sends her control changes (#95): take back, hand off, mark, un-mark, always-ask. AppMap opens a
 * GitHub issue under its own identity with her name, the time and the prompt for the developer's agent. The web app never
 * writes to the repo. Only the stakeholder of the default branch's map can send.
 */
export async function sendControlChanges(owner: string, repo: string, edits: unknown[]): Promise<ControlResult> {
  // An invited stakeholder may run this action (#93).
  const token = await requireRepoToken(owner, repo, true);
  const { token: user } = await requireUser();
  if (!isAppMode()) return { ok: false, error: 'AppMap sends your changes as its GitHub App. This deployment does not use the App.' };
  const { map } = await loadMapAt(owner, repo, token, await defaultBranchOf(owner, repo, token), null);
  const me = signedInPerson(map, user);
  if (!me || me.id !== map.control.stakeholder) return { ok: false, error: 'Only the stakeholder changes who decides what here.' };
  const checked = checkControlEdits(map, edits);
  if ('error' in checked) return { ok: false, error: checked.error };

  let issuesToken: string;
  try {
    issuesToken = await createAppInstallationToken(owner, repo, { issues: 'write', metadata: 'read' });
  } catch {
    return { ok: false, error: 'The AppMap GitHub App needs the Issues (write) permission to send your changes. Ask the developer.' };
  }
  const res = await github(`${repoPath(owner, repo)}/issues`, issuesToken, {
    method: 'POST',
    body: JSON.stringify(controlIssue(map, `${owner}/${repo}`, checked.edits, { id: me.id, name: me.name }, new Date())),
  });
  if (!res.ok) {
    console.warn(`Control changes on ${owner}/${repo}: GitHub answered ${res.status}. ${(await res.text()).slice(0, 200)}`);
    return { ok: false, error: res.status === 403 ? 'The AppMap GitHub App needs the Issues (write) permission to send your changes.' : `GitHub did not take the changes (${res.status}).` };
  }
  const issue = (await res.json()) as { number: number; html_url: string };

  // The audit log, as IDs and a time. GitHub holds the request itself.
  const db = await tryDb();
  if (db) {
    await db
      .query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, 'control-change', $2, $3)`, [visitorKey(user)?.toLowerCase() ?? null, await repoId(db, `${owner}/${repo}`), String(issue.number)])
      .catch(() => {});
  }
  return { ok: true, url: issue.html_url, issue: issue.number };
}
