import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import Link from 'next/link';

async function getReposWithMaps(token: string) {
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
      return hasMap ? { owner, repo: name, fullName: repo.full_name } : null;
    })
  );

  return results.filter((r): r is NonNullable<typeof r> => r !== null);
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

  if (!token?.accessToken) {
    redirect('/auth/signin');
  }

  const repos = await getReposWithMaps(token.accessToken as string);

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
          <p>Choose a repository with a <code>.map/</code> directory:</p>
          
          {repos.length === 0 ? (
            <div style={{ marginTop: '1rem' }}>
              <p>No repositories with <code>.map/appmap.yaml</code> found.</p>
              <p style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#666' }}>
                Make sure you have access to repositories with AppMap configurations.
              </p>
            </div>
          ) : (
            <ul className="list" style={{ marginTop: '1rem' }}>
              {repos.map((repo) => (
                <li key={repo.fullName} className="list-item">
                  <Link href={`/r/${repo.owner}/${repo.repo}`}>
                    {repo.fullName}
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
