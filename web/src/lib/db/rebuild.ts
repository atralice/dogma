import { repoId, type Db } from './client';
import { migrate } from './migrations';
import { pullRow, upsertPull, type GitHubPull } from './pulls';

// The rebuild (spec 4d, 5g): delete the database and rebuild it from git and GitHub. What comes from git and GitHub
// comes back the same: pull requests and their metrics, and what later steps add (the change index, the inbox).
// Operational state starts fresh: users and visits (sign-in sessions and read state), notifications, local check
// results, and events that only the database had (ticket picks, step-ins, usage from the harnesses).

/** What a rebuild reads from GitHub. The web app reads it with the GitHub App; tests use a fake. */
export interface GitHubReader {
  /** The repos to rebuild, as `owner/repo`: every repo the App is installed on. */
  repos(): Promise<string[]>;
  /** Every pull request of a repo, open and closed. */
  pulls(fullName: string): Promise<GitHubPull[]>;
}

export interface RebuildStep {
  name: string;
  run(db: Db, github: GitHubReader, repo: { id: number; fullName: string }): Promise<number>;
}

/** The pull request index. Each later index adds a step here, in the order that they depend on each other. */
export const REBUILD_STEPS: RebuildStep[] = [
  {
    name: 'pull requests',
    async run(db, github, repo) {
      const pulls = await github.pulls(repo.fullName);
      for (const p of pulls) await upsertPull(db, repo.id, pullRow(p, repo.fullName));
      return pulls.length;
    },
  },
];

/** Runs every step for one repo. The webhook sync (5g) keeps the same rows up to date between rebuilds. */
export async function syncRepo(db: Db, github: GitHubReader, fullName: string, steps: readonly RebuildStep[] = REBUILD_STEPS): Promise<Record<string, number>> {
  const repo = { id: await repoId(db, fullName), fullName: fullName.toLowerCase() };
  const counts: Record<string, number> = {};
  for (const step of steps) counts[step.name] = await step.run(db, github, repo);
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
export async function rebuild(db: Db, github: GitHubReader, repos?: readonly string[], steps: readonly RebuildStep[] = REBUILD_STEPS): Promise<Record<string, Record<string, number>>> {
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
  for (const fullName of list) out[fullName.toLowerCase()] = await syncRepo(db, github, fullName, steps);
  return out;
}
