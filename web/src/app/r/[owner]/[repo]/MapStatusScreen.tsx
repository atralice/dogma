import { Callout } from '@appmap/ui';
import { ONBOARD_PROMPT, type AppMapConfig } from '@appmap/core';
import type { MapStatus } from '@/lib/map-status';
import type { BranchView } from '@/lib/branch-view';
import EmptyMapState from './EmptyMapState';
import { RepoHeader } from './RepoHeader';

/**
 * What every repo page shows when the map is not usable: the Install screen for a repo without a map,
 * or the load error with its reason. A server component, so core's onboarding prompt stays out of the client bundle.
 */
export function MapStatusScreen({ owner, repo, status, config, branch }: {
  owner: string;
  repo: string;
  status: Exclude<MapStatus, { kind: 'ok' }>;
  config?: AppMapConfig;
  branch?: BranchView;
}) {
  if (status.kind === 'missing') return <EmptyMapState owner={owner} repo={repo} prompt={ONBOARD_PROMPT} branch={branch} />;
  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={config} branch={branch} />
      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
        <Callout tone="crit" title="Couldn't load .map/appmap.yaml" role="alert">
          {status.message}
        </Callout>
      </main>
    </div>
  );
}
