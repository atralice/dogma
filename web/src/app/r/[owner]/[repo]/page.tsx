import { getServerSession } from 'next-auth';
import { getToken } from 'next-auth/jwt';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loadMapFromGitHub } from '@/lib/map-service';
import Link from 'next/link';
import MapView from './MapView';

export default async function RepoPage({ params }: { params: { owner: string; repo: string } }) {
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

  const { owner, repo } = params;
  const { map } = await loadMapFromGitHub(owner, repo, token.accessToken as string);

  if (map.errors.length > 0 && map.errors.some(e => e.fatal)) {
    return (
      <div>
        <div className="header">
          <div className="header-content">
            <Link href="/">← Back to repos</Link>
          </div>
        </div>
        <div className="container">
          <div className="card">
            <h2>Error Loading Map</h2>
            <ul style={{ color: 'red', marginTop: '1rem' }}>
              {map.errors.map((err, i) => (
                <li key={i}>
                  {err.file}: {err.error}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    );
  }

  const mapData = {
    config: map.config,
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    decisions: map.decisions.map(d => d.data),
    ownership: map.ownership,
    criticality: map.criticality,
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
