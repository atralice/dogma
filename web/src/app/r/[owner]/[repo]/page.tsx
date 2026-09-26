import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loadMapFromGitHub } from '@/lib/map-service';
import { isAppMode, createAppInstallationToken, isRepoInInstallation } from '@/lib/github-app';
import { requireAllowedUser } from '@/lib/allowlist';
import Link from 'next/link';
import MapView from './MapView';
import EmptyMapState from './EmptyMapState';

export default async function RepoPage({ params }: { params: { owner: string; repo: string } }) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect('/auth/signin');
  }

  const { owner, repo } = params;
  
  const token = await getToken({
    req: { cookies: await cookies() } as any,
    secret: process.env.NEXTAUTH_SECRET,
  });

  requireAllowedUser(token?.login as string | undefined);
  
  let accessToken: string;
  if (isAppMode()) {
    const isAuthorized = await isRepoInInstallation(owner, repo);
    if (!isAuthorized) {
      throw new Error(`Repository ${owner}/${repo} is not in the GitHub App installation`);
    }
    
    accessToken = await createAppInstallationToken(owner, repo);
  } else {
    if (!token?.accessToken) {
      redirect('/auth/signin');
    }

    accessToken = token.accessToken as string;
  }
  
  let mapResult;
  try {
    mapResult = await loadMapFromGitHub(owner, repo, accessToken);
  } catch (error) {
    // If loading fails, check if it's because .map/ is missing
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('not found') || message.includes('404')) {
      return <EmptyMapState owner={owner} repo={repo} />;
    }
    throw error;
  }

  const { map } = mapResult;

  // Empty-state: missing `.map/appmap.yaml` (404) OR no map / empty tree
  // NOT for validate errors (show soft-fail errors instead)
  const missingConfig = map.errors.some(e => 
    e.file === '.map/appmap.yaml' && e.error.includes('not found')
  );
  if (missingConfig || (map.surfaces.length === 0 && map.features.length === 0 && map.zones.length === 0)) {
    return <EmptyMapState owner={owner} repo={repo} />;
  }

  const mapData = {
    config: map.config,
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    decisions: map.decisions.map(d => d.data),
    ownership: map.ownership,
    criticality: map.criticality,
    errors: map.errors,
  };

  return (
    <div>
      <div className="header">
        <div className="header-content">
          <div>
            <Link href="/">← Back to repos</Link>
            <h1 style={{ marginTop: '0.5rem' }}>
              {owner}/{repo}
            </h1>
          </div>
        </div>
      </div>

      <MapView owner={owner} repo={repo} mapData={mapData} />
    </div>
  );
}
