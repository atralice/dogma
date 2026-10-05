import 'server-only';
import type { AppMap } from '@appmap/core';
import type { BranchView } from './branch-view';
import { buildBranchInbox, type BranchDecisions } from './branch-inbox';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { inboxItems } from './db/inbox';
import { loadMapAt } from './map-service';

/**
 * The decisions inbox across open branches, with each decision read from GitHub at its branch head when the page shows
 * it. Null when there is no database, or it does not answer.
 */
export async function loadBranchInbox(owner: string, repo: string, token: string, branchView?: BranchView): Promise<BranchDecisions[] | null> {
  const db = await tryDb();
  if (!db) return null;
  try {
    const items = await inboxItems(db, await repoId(db, `${owner}/${repo}`));
    const maps = new Map<string, AppMap>();
    await Promise.all(
      [...new Map(items.map((i) => [i.headSha, i.branch]))].map(async ([sha, branch]) => {
        maps.set(sha, (await loadMapAt(owner, repo, token, branch, sha)).map);
      }),
    );
    const titles = Object.fromEntries((branchView?.branches ?? []).flatMap((b) => (b.pr ? [[b.pr.number, b.pr.title]] : [])));
    return buildBranchInbox(`${owner}/${repo}`, items, (sha) => maps.get(sha), titles);
  } catch (error) {
    console.warn(`Decisions inbox of ${owner}/${repo}: ${(error as Error).message}`);
    return null;
  }
}
