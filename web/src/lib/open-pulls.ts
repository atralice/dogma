import type { AppMap } from '@appmap/core';
import { MINUTE, ttlCache } from './ttl-cache';
import type { GitHubPull } from './db/pulls';
import type { GitHubReader } from './db/rebuild';
import { changeSubjects } from './db/sync';
import { inboxItemsOf, type InboxItem } from './db/inbox';

// Open pull requests, read live from GitHub when a page asks (not stored). The database keeps finished work only:
// merged and closed pull requests, and commits on the default branch. What a pull request touches and which decisions
// it adds depend only on its head commit, so they are kept by head sha: a push gives a new sha, and a new read.

export interface OpenPull {
  number: number;
  title?: string;
  draft: boolean;
  branch: string;
  headSha: string;
  /** The branch that it merges into. */
  baseRef: string;
  /** The description, with the plain summary and the proof. */
  body?: string | null;
  /** The paths that it changes. */
  files: string[];
  /** The parts and zones it touches, as map ids. */
  subjects: string[];
  /** The decisions it adds or changes that have no answer (D-21). */
  inbox: InboxItem[];
  /** The map at its head commit. */
  map: AppMap;
}

const byHead = ttlCache<Pick<OpenPull, 'files' | 'subjects' | 'inbox' | 'map'>>(500);

export async function openPulls(github: GitHubReader, fullName: string): Promise<OpenPull[]> {
  const pulls = await github.openPulls(fullName);
  return Promise.all(
    pulls.map(async (p: GitHubPull) => {
      const head = await byHead(`${fullName.toLowerCase()}#${p.number}@${p.head.sha}`, 30 * MINUTE, async () => {
        const [files, map] = await Promise.all([github.pullFiles(fullName, p.number), github.mapAt(fullName, p.head.sha)]);
        return { files, subjects: changeSubjects(map, files), inbox: inboxItemsOf(map, files, p), map };
      });
      return { number: p.number, title: p.title, draft: !!p.draft, branch: p.head.ref, headSha: p.head.sha, baseRef: p.base.ref, body: p.body, ...head };
    }),
  );
}

/** Every inbox item of the open pull requests, oldest waiting first. */
export const inboxOf = (open: readonly OpenPull[]): InboxItem[] =>
  open.flatMap((p) => p.inbox).sort((a, b) => a.since.localeCompare(b.since) || a.pr - b.pr || a.decisionId.localeCompare(b.decisionId));

/** An open pull request that touches a feature's zones: the feature is in flight (D-3). */
export interface InFlight {
  number: number;
  draft: boolean;
  /** It changes files under the feature's entry, not only files in its zones. */
  direct: boolean;
}

/** Derived from the open pull requests, never stored (spec 5g). Newest first. */
export function inFlightOf(open: readonly OpenPull[], feature: { id: string; zones?: string[] }): InFlight[] {
  const zones = new Set((feature.zones ?? []).map((z) => `zone:${z}`));
  return open
    .filter((p) => p.subjects.some((s) => zones.has(s) || s === `feature:${feature.id}`))
    .map((p) => ({ number: p.number, draft: p.draft, direct: p.subjects.includes(`feature:${feature.id}`) }))
    .sort((a, b) => b.number - a.number);
}
