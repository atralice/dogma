import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { isAppMode, listAppInstallations, listInstallationRepos, createAppInstallationToken } from '@/lib/github-app';
import { requireAllowedUser } from '@/lib/allowlist';
import Link from 'next/link';

async function getReposForAppMode(): Promise<Array<{ owner: string; repo: string; fullName: string; hasMap: boolean }>> {
  const installations = await listAppInstallations();
  const allRepos: Array<{ owner: string; repo: string; fullName: string; hasMap: boolean }> = [];

  for (const installation of installations) {
    const repos = await listInstallationRepos(installation.installationId);
    const token = await createAppInstallationToken(installation.owner, '');

    for (const repo of repos) {
      const hasMap = await checkForMapDir(repo.owner, repo.repo, token);
      allRepos.push({
        owner: repo.owner,
        repo: repo.repo,
        fullName: `${repo.owner}/${repo.repo}`,
        hasMap,
      });
    }
  }

  return allRepos;
}

async function getReposForOAuthMode(token: string): Promise<Array<{ owner: string; repo: string; fullName: string; hasMap: boolean }>> {
  const url = 'https://api.github.com/user/repos?per_page=100&affiliation=owner,collaborator';
  const response = await fetch(url, {
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
    cache: 'no-store',
  });

  if (!response.ok) {
    return [];
  }

  const repos = await response.json();
  
  const results = await Promise.all(
    repos.map(async (repo: any) => {
      const owner = repo.owner.login;
      const name = repo.name;
      const hasMap = await checkForMapDir(owner, name, token);
      return { owner, repo: name, fullName: repo.full_name, hasMap };
    })
  );

  return results;
}

async function checkForMapDir(owner: string, repo: string, token: string): Promise<boolean> {
  try {
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/.map/appmap.yaml`;
    const response = await fetch(url, {
      headers: {
        'Authorization': `token ${token}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AppMap/1.0',
      },
    });
    return response.ok;
  } catch {
    return false;
  }
}

export default async function Home() {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/auth/signin');
  }

  const token = await getToken({
    req: { cookies: await cookies() } as any,
    secret: process.env.NEXTAUTH_SECRET,
  });

  requireAllowedUser(token?.login as string | undefined);

  let repos: Array<{ owner: string; repo: string; fullName: string; hasMap: boolean }> = [];
  let error: string | null = null;

  try {
    if (isAppMode()) {
      repos = await getReposForAppMode();
    } else {
      if (!token?.accessToken) {
        redirect('/auth/signin');
      }

      repos = await getReposForOAuthMode(token.accessToken as string);
    }
  } catch (err) {
    error = err instanceof Error ? err.message : 'Failed to load repositories';
    console.error('Repository loading error:', err);
  }

  const reposWithMaps = repos.filter(r => r.hasMap);

  return (
    <div>
      <div className="header">
        <div className="header-content">
          <h1>AppMap Mission Control</h1>
          <div className="nav">
            <span>{session.user?.name}</span>
            <a href="/api/auth/signout" className="btn btn-secondary">Sign out</a>
          </div>
        </div>
      </div>

      <div className="container">
        <div className="card">
          <h2>Select a Repository</h2>
          <p>
            {isAppMode() 
              ? 'Repositories where AppMap GitHub App is installed:' 
              : 'Choose a repository with a .map/ directory:'}
          </p>
          
          {error ? (
            <div style={{ 
              marginTop: '1rem', 
              padding: '1rem', 
              background: '#fee', 
              border: '1px solid #fcc',
              borderRadius: '4px'
            }}>
              <h3 style={{ margin: '0 0 0.5rem 0', color: '#c00' }}>Configuration Error</h3>
              <p style={{ margin: 0, fontSize: '0.9rem' }}>{error}</p>
              {isAppMode() && (
                <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#666' }}>
                  Check GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_APP_INSTALLATION_ID environment variables.
                </p>
              )}
            </div>
          ) : repos.length === 0 ? (
            <div style={{ marginTop: '1rem' }}>
              <p>
                {isAppMode()
                  ? 'No repositories found. Install the AppMap GitHub App on your repos.'
                  : 'No repositories with .map/appmap.yaml found.'}
              </p>
              <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#666' }}>
                {isAppMode()
                  ? 'The GitHub App needs Contents: Read permission.'
                  : 'Make sure you have access to repositories with AppMap configurations.'}
              </p>
            </div>
          ) : (
            <ul className="list" style={{ marginTop: '1rem' }}>
              {repos.map((repo) => (
                <li key={repo.fullName} className="list-item">
                  <Link href={`/r/${repo.owner}/${repo.repo}`}>
                    {repo.fullName}
                    {!repo.hasMap && <span style={{ marginLeft: '0.5rem', color: '#999', fontSize: '0.9rem' }}>(no .map/)</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
