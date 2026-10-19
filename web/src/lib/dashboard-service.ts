import 'server-only';
import type { AppMap } from '@appmap/core';
import { github, json } from './github';
import { createAppInstallationToken, isAppMode } from './github-app';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { changesSince } from './db/sync';
import { recordVisit } from './db/visits';
import { buildDecisionsView } from './glance';
import { buildNeedsYou, buildWhatChanged, changeTextQuery, parseChangeTexts, type NeedsYou, type WhatChanged } from './dashboard';
import type { BranchDecisions } from './branch-inbox';
import { loadReviews } from './waiting-service';
import { withTimeout } from './with-timeout';
import { signedInPerson, visitorKey, type SessionIdentity } from './signed-in-person';
import { loadControlRequests } from './control-requests-service';

export interface DashboardView {
  needsYou: NeedsYou;
  /** Null: no database, so no change index and no last visit. */
  whatChanged: WhatChanged | null;
}

/** On a first visit (or after a rebuild), What changed shows this many days. */
export const FIRST_VISIT_DAYS = 7;
const MAX_CHANGES = 50;

/** A token that reads pull request descriptions and commit messages. */
async function textToken(owner: string, repo: string, repoToken: string): Promise<string> {
  return isAppMode() ? createAppInstallationToken(owner, repo, { contents: 'read', pull_requests: 'read', issues: 'read', metadata: 'read' }) : repoToken;
}

async function whatChanged(owner: string, repo: string, repoToken: string, map: AppMap, visitor: string | undefined): Promise<WhatChanged | null> {
  const db = await tryDb();
  if (!db) return null;
  const fullName = `${owner}/${repo}`;
  const id = await repoId(db, fullName);
  const now = new Date();
  const last = visitor ? await recordVisit(db, visitor, id, 'dashboard', now) : null;
  const since = last ?? new Date(now.getTime() - FIRST_VISIT_DAYS * 86_400_000);
  const changes = (await changesSince(db, id, since)).slice(0, MAX_CHANGES);
  let texts = {};
  if (changes.length) {
    try {
      const res = await github('/graphql', await textToken(owner, repo, repoToken), { method: 'POST', cache: 'no-store', body: JSON.stringify({ query: changeTextQuery(changes), variables: { owner, repo } }) });
      texts = parseChangeTexts(changes, (await json(res, 'Failed to read the changes')).data?.repository ?? {});
    } catch (error) {
      // The list still shows, with numbers instead of titles and summaries.
      console.warn(`What changed in ${fullName}: ${(error as Error).message}`);
    }
  }
  return buildWhatChanged(map, changes, texts, fullName, since, last !== null);
}

/** Needs you and What changed for the signed-in person (a GitHub login, or an invited person). */
export async function loadDashboard(
  owner: string,
  repo: string,
  repoToken: string,
  map: AppMap,
  who: SessionIdentity | null | undefined,
  inbox: Promise<BranchDecisions[] | null>,
): Promise<DashboardView> {
  const personId = signedInPerson(map, who)?.id;
  const isDeveloper = !!personId && personId === map.control.developer;
  const [branches, reviews, changed, control] = await Promise.all([
    inbox,
    // Reviews are the developer's work. After 8 s a slow GitHub cannot hold the list.
    isDeveloper && who?.login ? withTimeout(loadReviews(owner, repo, who.login), 8000, null) : null,
    whatChanged(owner, repo, repoToken, map, visitorKey(who)).catch((error) => {
      console.warn(`What changed in ${owner}/${repo}: ${(error as Error).message}`);
      return null;
    }),
    isDeveloper ? loadControlRequests(owner, repo) : null,
  ]);
  return { needsYou: buildNeedsYou(personId, branches, buildDecisionsView(map).all, reviews, map.control.developer, control ?? []), whatChanged: changed };
}
