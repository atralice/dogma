import type { AppMap } from '@appmap/core';
import { repoId, type Db } from './db';
import { migrate } from './migrations';
import type { GitHubPull } from './pulls';
import { indexCommit, indexPull, type CommitInfo, type ReviewInfo } from './sync';
import { ACTIONS, saveNames, type ProviderName } from './secret-names';

// The rebuild (spec 4d, 5g): delete the database and rebuild it from git and GitHub. What comes from git and GitHub
// comes back the same: closed pull requests and their metrics, and commits on the default branch.
// Operational state starts fresh: users and visits (sign-in sessions and read state), local check
// results, and events that only the database had (ticket picks, step-ins). Usage from the harnesses has no other copy:
// it lives in the appmap_usage schema, which a rebuild keeps.

/** What a rebuild reads from GitHub. The web app reads it with the GitHub App; tests use a fake. */
export interface GitHubReader {
  /** The repos to rebuild, as `owner/repo`: every repo the App is installed on. */
  repos(): Promise<string[]>;
  /** Every pull request of a repo, open and closed. */
  pulls(fullName: string): Promise<GitHubPull[]>;
  /** The open pull requests of a repo. */
  openPulls(fullName: string): Promise<GitHubPull[]>;
  /** The paths a pull request changes. */
  pullFiles(fullName: string, number: number): Promise<string[]>;
  /** When the first commit of a pull request was made, or null. */
  pullFirstCommitAt(fullName: string, number: number): Promise<string | null>;
  /** The reviews of a pull request. */
  pullReviews(fullName: string, number: number): Promise<ReviewInfo[]>;
  /** The map at a commit, or at the head of a branch. */
  mapAt(fullName: string, sha: string): Promise<AppMap>;
  /** The paths changed from `base` to `head`; null when GitHub does not know `base` (for example after a force push), or lists only part of them. */
  compareFiles?(fullName: string, base: string, head: string): Promise<string[] | null>;
  /** The merged pull requests that brought a commit to the default branch. */
  commitPulls(fullName: string, sha: string): Promise<number[]>;
  /** The paths a commit changes. */
  commitFiles(fullName: string, sha: string): Promise<string[]>;
  /** Commits on the default branch since a time, newest first. */
  defaultCommits(fullName: string, since: string): Promise<CommitInfo[]>;
  /** The names of the repo's GitHub Actions secrets and variables. Never a value. */
  actionsNames(fullName: string): Promise<ProviderName[]>;
}

/** How far back a rebuild reads commits on the default branch: "what changed" never looks further back. */
export const COMMIT_WINDOW_DAYS = 90;

export interface RebuildStep {
  name: string;
  run(db: Db, github: GitHubReader, repo: { id: number; fullName: string }): Promise<number>;
}

/** The indexes, in the order that they depend on each other. Each later index adds a step here. */
export const REBUILD_STEPS: RebuildStep[] = [
  {
    // Each closed pull request: its row, parts and zones, first commit and reviews. Open ones are read live.
    name: 'pull requests',
    async run(db, github, repo) {
      const closed = (await github.pulls(repo.fullName)).filter((p) => p.state === 'closed');
      for (const p of closed) await indexPull(db, github, repo, p);
      return closed.length;
    },
  },
  {
    // Commits on the default branch, and the parts and zones of those outside the proof loop.
    name: 'commits',
    async run(db, github, repo) {
      const since = new Date(Date.now() - COMMIT_WINDOW_DAYS * 86_400_000).toISOString();
      const commits = await github.defaultCommits(repo.fullName, since);
      for (const c of commits) await indexCommit(db, github, repo, c, () => github.mapAt(repo.fullName, c.sha));
      return commits.length;
    },
  },
  {
    // The names imported from GitHub Actions (spec 4d: a rebuild reads the name list again). Without the App's
    // Secrets and Variables permissions there are none, and the rebuild goes on.
    name: 'secret names',
    async run(db, github, repo) {
      const names = await github.actionsNames(repo.fullName).catch(() => null);
      if (names) await saveNames(db, repo.id, ACTIONS, names);
      return names?.length ?? 0;
    },
  },
];

/** Runs every step for one repo. The webhook sync (5g) keeps the same rows up to date between rebuilds. */
export async function syncRepo(db: Db, github: GitHubReader, fullName: string): Promise<Record<string, number>> {
  const repo = { id: await repoId(db, fullName), fullName: fullName.toLowerCase() };
  const counts: Record<string, number> = {};
  for (const step of REBUILD_STEPS) counts[step.name] = await step.run(db, github, repo);
  return counts;
}

/** Deletes every AppMap table. Nothing else in the database is touched. */
export async function dropAll(db: Db): Promise<void> {
  await db.exec('DROP SCHEMA IF EXISTS appmap CASCADE');
}

/** Deletes the rows of these repos only: every per-repo table deletes with its repo row. Other repos keep theirs. */
export async function dropRepos(db: Db, repos: readonly string[]): Promise<void> {
  await db.query('DELETE FROM appmap.repos WHERE full_name = ANY($1)', [repos.map((r) => r.toLowerCase())]);
}

/**
 * Rebuilds from GitHub. With no `repos`, it deletes the whole database and rebuilds every repo the App is installed on.
 * With `repos`, it deletes and rebuilds those repos only: the data of other repos, and the people who signed in, stay.
 * Returns the row counts of each step for each repo.
 */
export async function rebuild(db: Db, github: GitHubReader, repos?: readonly string[]): Promise<Record<string, Record<string, number>>> {
  const named = !!repos?.length;
  const list = named ? [...repos!] : await github.repos();
  if (named) {
    await migrate(db);
    await dropRepos(db, list);
  } else {
    await dropAll(db);
    await migrate(db);
  }
  const out: Record<string, Record<string, number>> = {};
  for (const fullName of list) out[fullName.toLowerCase()] = await syncRepo(db, github, fullName);
  return out;
}
