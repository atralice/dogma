'use server';

import { approvalComment, personByGithub, personName, type Approval } from '@appmap/core';
import { requireRepoToken, requireUser } from './auth';
import { github, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { loadPullApprovals } from './approvals-service';
import { loadMapAt } from './map-service';
import { tryDb } from './db/client';
import { repoId } from './db/db';

export type ApprovalResult = { ok: true; url: string } | { ok: false; error: string };

const MAX_WHY = 1000;

/**
 * The stakeholder approves or rejects the decision part of a pull request (spec 6b, 7; D-92-1). AppMap posts it as a
 * review under its own GitHub App, so GitHub holds the record and the merge gate runs again. Only the stakeholder of the
 * base map can do it, and only for the head commit that she saw. The web app never writes to the repo.
 */
export async function approveOnBranch(owner: string, repo: string, pr: number, headSha: string, verdict: Approval['verdict'], reason?: string): Promise<ApprovalResult> {
  const repoToken = await requireRepoToken(owner, repo);
  const { token: user } = await requireUser();
  if (!isAppMode()) return { ok: false, error: 'AppMap posts approvals as its GitHub App. This deployment does not use the App.' };
  if (verdict !== 'approved' && verdict !== 'rejected') return { ok: false, error: 'Approve or reject.' };
  const why = reason?.trim() || undefined;
  if (verdict === 'rejected' && !why) return { ok: false, error: 'Say why you reject it, in your words. The agent changes the code from your reason.' };
  if (why && why.length > MAX_WHY) return { ok: false, error: `Keep the reason under ${MAX_WHY} characters.` };

  const item = (await loadPullApprovals(owner, repo))?.find((a) => a.pr === pr);
  if (!item) return { ok: false, error: `#${pr} does not wait for an approval. Reload the page.` };
  if (item.headSha !== headSha) return { ok: false, error: `#${pr} has new commits since this page loaded. Reload the page and look again.` };
  // The base map, not the head: a branch could name the signed-in login as the stakeholder.
  const { map: base } = await loadMapAt(owner, repo, repoToken, item.baseRef, null);
  const person = personByGithub(base, user?.login);
  if (!person || person.agent || person.id !== item.stakeholder) {
    return { ok: false, error: `${item.stakeholderName} approves #${pr}. Your sign-in is not that person in .map/appmap.yaml.` };
  }

  const approval: Approval = { by: person.id, at: new Date().toISOString().slice(0, 10), sha: headSha, verdict, ...(why && { why }) };
  let token: string;
  try {
    token = await createAppInstallationToken(owner, repo, { pull_requests: 'write', metadata: 'read' });
  } catch {
    return { ok: false, error: 'The AppMap GitHub App needs the Pull requests (write) permission to post your approval. Ask the developer.' };
  }
  const res = await github(`${repoPath(owner, repo)}/pulls/${pr}/reviews`, token, {
    method: 'POST',
    body: JSON.stringify({ event: 'COMMENT', commit_id: headSha, body: approvalComment(approval, personName(base, person.id), item.parts) }),
  });
  if (!res.ok) {
    console.warn(`Approval on ${owner}/${repo}#${pr}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return { ok: false, error: `GitHub did not take the review (${res.status}).` };
  }
  const review = await res.json();

  // The audit log, as IDs and a time. GitHub holds the approval itself.
  const db = await tryDb();
  if (db) {
    await db
      .query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, $2, $3, $4)`, [user?.login?.toLowerCase() ?? null, verdict === 'approved' ? 'approve' : 'reject', await repoId(db, `${owner}/${repo}`), `${pr}:${headSha}`])
      .catch(() => {});
  }
  return { ok: true, url: review.html_url };
}
