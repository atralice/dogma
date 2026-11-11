'use server';

import { reduceMapDecisions } from '@appmap/core';
import { visitorKey } from './signed-in-person';
import { requireRepoToken, requireUser } from './auth';
import { github, json, repoPath } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { defaultBranchOf, loadMapAt } from './map-service';
import { requirePullsToken } from './tickets';
import { answerComment, checkAnswer, whoAnswers, type AnswerInput } from './answers';
import { tryDb } from './db/client';
import { repoId } from './db/db';

import type { AnswerResult } from '@/app/r/[owner]/[repo]/BranchAnswer';

/**
 * Answers a decision on an open pull request (spec 6c). Only the person who decides it can answer. AppMap posts the answer
 * as a review comment on the pull request under its own identity; the agent later writes it into the decision file.
 * The web app never writes to the repo.
 */
export async function answerOnBranch(owner: string, repo: string, pr: number, uid: string, input: AnswerInput): Promise<AnswerResult> {
  // The access check: the signed-in person must be able to open the repo. An invited stakeholder may answer (#93).
  await requireRepoToken(owner, repo, true);
  const { token: user } = await requireUser();
  if (!isAppMode()) return { ok: false, error: 'AppMap posts answers as its GitHub App. This deployment does not use the App.' };
  if (!Number.isInteger(pr) || pr <= 0) return { ok: false, error: 'No such pull request.' };

  const pull = await json<{ state: string; head: { ref: string; sha: string } }>(
    await github(`${repoPath(owner, repo)}/pulls/${pr}`, await requirePullsToken(owner, repo, {}, true), { cache: 'no-store' }),
    'Failed to read the pull request',
  );
  if (pull.state !== 'open') return { ok: false, error: `#${pr} is not open any more.` };
  const repoToken = await requireRepoToken(owner, repo, true);
  const { map } = await loadMapAt(owner, repo, repoToken, pull.head.ref, pull.head.sha);
  const log = reduceMapDecisions(map);
  const d = log.byUid.get(uid);
  if (!d || log.supersededBy.has(uid)) return { ok: false, error: 'The branch does not have this question any more. Reload the page.' };

  // Who is who, and who decides, come from the default branch: the branch under review cannot change them for itself.
  const { map: base } = await loadMapAt(owner, repo, repoToken, await defaultBranchOf(owner, repo, repoToken), null);
  const who = whoAnswers(base, d, user);
  if ('error' in who) return { ok: false, error: who.error };
  const { person } = who;
  const answer = checkAnswer(d, person.id, input, new Date().toISOString().slice(0, 10));
  if ('error' in answer) return { ok: false, error: answer.error };

  let token: string;
  try {
    token = await createAppInstallationToken(owner, repo, { pull_requests: 'write', metadata: 'read' });
  } catch {
    return { ok: false, error: 'The AppMap GitHub App needs the Pull requests (write) permission to post your answer. Ask the developer.' };
  }
  const res = await github(`${repoPath(owner, repo)}/pulls/${pr}/reviews`, token, {
    method: 'POST',
    body: JSON.stringify({ event: 'COMMENT', commit_id: pull.head.sha, body: answerComment(answer, d, person.name) }),
  });
  if (!res.ok) {
    const error = `GitHub did not take the review comment (${res.status}).`;
    console.warn(`Answer on ${owner}/${repo}#${pr}: ${error} ${(await res.text()).slice(0, 200)}`);
    return { ok: false, error: res.status === 403 ? 'The AppMap GitHub App needs the Pull requests (write) permission to post your answer.' : error };
  }
  const review = await res.json();

  // The audit log, as IDs and a time. GitHub holds the answer itself.
  const db = await tryDb();
  if (db) {
    await db
      .query(`INSERT INTO appmap.audit_log (actor, action, repo_id, ref) VALUES ($1, 'answer', $2, $3)`, [visitorKey(user)?.toLowerCase() ?? null, await repoId(db, `${owner}/${repo}`), `${pr}:${uid}`])
      .catch(() => {});
  }
  return { ok: true, url: review.html_url };
}
