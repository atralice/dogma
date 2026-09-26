import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { github } from '@/lib/github';
import { installationToken, isAppMode, listAppInstallations, listInstallationRepos } from '@/lib/github-app';
import { RepoListClient } from './RepoListClient';

type Repo = { owner: string; repo: string; fullName: string; hasMap: boolean };

async function withMapFlag(repos: Array<{ owner: string; repo: string }>, token: string): Promise<Repo[]> {
  return Promise.all(
    repos.map(async ({ owner, repo }) => ({
      owner,
      repo,
      fullName: `${owner}/${repo}`,
      hasMap: (await github(`/repos/${owner}/${repo}/contents/.map/appmap.yaml`, token).catch(() => null))?.ok ?? false,
    })),
  );
}

async function listRepos(accessToken: string): Promise<Repo[]> {
  if (isAppMode()) {
    const perInstallation = await Promise.all(
      (await listAppInstallations()).map(async ({ installationId }) =>
        withMapFlag(await listInstallationRepos(installationId), await installationToken(installationId)),
      ),
    );
    return perInstallation.flat();
  }

  const res = await github('/user/repos?per_page=100&affiliation=owner,collaborator', accessToken, { cache: 'no-store' });
  if (!res.ok) return [];
  const repos: any[] = await res.json();
  return withMapFlag(repos.map((r) => ({ owner: r.owner.login, repo: r.name })), accessToken);
}

export default async function Home() {
  const { session, token } = await requireUser();
  // Outside the try below: redirect() works by throwing, and the catch would swallow it.
  if (!isAppMode() && !token?.accessToken) redirect('/auth/signin');

  let repos: Repo[] = [];
  let error: string | null = null;
  try {
    repos = await listRepos(token?.accessToken ?? '');
  } catch (err) {
    error = err instanceof Error ? err.message : 'Failed to load repositories';
    console.error('Repository loading error:', err);
  }

  return <RepoListClient userName={session.user?.name} repos={repos} error={error} isAppMode={isAppMode()} />;
}
