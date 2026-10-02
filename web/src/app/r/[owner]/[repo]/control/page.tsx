import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../RepoHeader';
import ControlView from './ControlView';
import { Text } from '@appmap/ui';
import { whoowns, formatWhoOwnsMarkdown } from '@appmap/core';

function normalizeSubject(param: string | string[] | undefined): string | null {
  if (!param) return null;
  if (Array.isArray(param)) return param[0] || null;
  return param;
}

export default async function ControlPage({ 
  params,
  searchParams,
}: { 
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ subject?: string | string[] }>;
}) {
  const { owner, repo } = await params;
  const { subject: subjectParam } = await searchParams;
  const { map, sha } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} />
        <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
          <Text tone="muted">Map not available</Text>
        </main>
      </div>
    );
  }

  const mapData = {
    surfaces: map.surfaces.map(s => s.data),
    features: map.features.map(f => f.data),
    zones: map.zones.map(z => z.data),
    ownership: map.ownership,
    criticality: map.criticality,
  };

  const subject = normalizeSubject(subjectParam);
  let whoOwnsResult: { markdown: string; json: any } | null = null;
  let subjectError: string | null = null;
  let resolvedSubject: string | null = null;

  if (subject) {
    try {
      const result = whoowns(map, subject);
      // whoowns can return single result or array; we only handle single subject queries
      if (!Array.isArray(result)) {
        resolvedSubject = result.subject;
        whoOwnsResult = {
          markdown: formatWhoOwnsMarkdown(result, { repo: `${owner}/${repo}`, sha }),
          json: result,
        };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.includes('not found') || errorMessage.includes('unknown')) {
        subjectError = "That item isn't in the map.";
      } else {
        subjectError = "Couldn't load ownership for this item.";
      }
    }
  }

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} />
      <ControlView 
        owner={owner} 
        repo={repo} 
        mapData={mapData} 
        selectedSubject={resolvedSubject}
        whoOwnsResult={whoOwnsResult}
        subjectError={subjectError}
      />
    </div>
  );
}
