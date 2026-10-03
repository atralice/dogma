import { Callout } from '@appmap/ui';
import { ONBOARD_PROMPT } from '@appmap/core';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import EmptyMapState from './EmptyMapState';
import { RepoHeader } from './RepoHeader';
import GlanceView from './GlanceView';
import { buildGlance } from '@/lib/glance';

export default async function RepoPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, warnings, otherBranch } = await loadRepoView(owner, repo);

  const status = mapStatus(map);
  if (status.kind === 'missing') {
    return <EmptyMapState owner={owner} repo={repo} prompt={ONBOARD_PROMPT} />;
  }
  if (status.kind === 'error') {
    return (
      <div>
        <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
        <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
          <Callout tone="crit" title="Couldn't load .map/appmap.yaml" role="alert">
            {status.message}
          </Callout>
        </main>
      </div>
    );
  }

  const glance = buildGlance(map, warnings);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={otherBranch} />
      <GlanceView owner={owner} repo={repo} glance={glance} />
    </div>
  );
}
