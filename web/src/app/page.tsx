import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { github, githubAll, GitHubUnavailableError, repoPath } from '@/lib/github';
import { ttlCache } from '@/lib/ttl-cache';
import { canUserRead, installationToken, isAppMode, listAppInstallations, listInstallationRepos } from '@/lib/github-app';
import { RepoListClient } from './RepoListClient';

type Repo = { owner: string; repo: string; fullName: string; hasMap: boolean };

// Whether a repo has a map, kept 5 min. Keyed by token too: in OAuth mode the call is the user's own access.
const hasMapCache = ttlCache<boolean>(1000);

async function withMapFlag(repos: Array<{ owner: string; repo: string }>, token: string): Promise<Repo[]> {
  return Promise.all(
    repos.map(async ({ owner, repo }) => ({
      owner,
      repo,
      fullName: `${owner}/${repo}`,
      hasMap: await hasMapCache(`${token}:${owner.toLowerCase()}/${repo.toLowerCase()}`, 5 * 60 * 1000, async () =>
        (await github(`${repoPath(owner, repo)}/contents/.map/appmap.yaml`, token).catch(() => null))?.ok ?? false),
    })),
  );
}

async function listRepos(accessToken: string, login: string | undefined): Promise<Repo[]> {
  if (isAppMode()) {
    if (!login) return [];
    const perInstallation = await Promise.all(
      (await listAppInstallations()).map(async ({ installationId }) => {
        const token = await installationToken(installationId);
        // Only the repos this login can read on GitHub (D-29).
        const repos = await listInstallationRepos(installationId);
        // One failed check (rate limit, outage) hides that repo only, not the whole list.
        const readable = await Promise.all(repos.map((r) => canUserRead(r.owner, r.repo, login, token, r.private).catch((err) => {
          console.warn(`Access check for ${r.owner}/${r.repo}: ${(err as Error).message}`);
          return false;
        })));
        return withMapFlag(repos.filter((_, i) => readable[i]), token);
      }),
    );
    return perInstallation.flat();
  }

  const repos = await githubAll<any>('/user/repos?affiliation=owner,collaborator', accessToken, 'GitHub repos list error');
  return withMapFlag(repos.map((r) => ({ owner: r.owner.login, repo: r.name })), accessToken);
}

export default async function Home() {
  const { session, token } = await requireUser();
  // A person with no GitHub account opens one repo, and only its overseer view (#93).
  if (token?.invited) redirect(`/r/${token.invited.repo}/overseer`);
  // Outside the try below: redirect() works by throwing, and the catch would swallow it.
  if (!isAppMode() && !token?.accessToken) redirect('/auth/signin');

  let repos: Repo[] = [];
  let error: string | null = null;
  let githubUnavailable = false;
  try {
    repos = await listRepos(token?.accessToken ?? '', token?.login);
  } catch (err) {
    error = err instanceof Error ? err.message : 'Failed to load repositories';
    githubUnavailable = err instanceof GitHubUnavailableError;
    console.error('Repository loading error:', err);
  }

  return <RepoListClient userName={session.user?.name} repos={repos} error={error} githubUnavailable={githubUnavailable} isAppMode={isAppMode()} />;
}
