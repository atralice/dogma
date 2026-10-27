'use client';

import { SystemMap, type SystemData } from '@appmap/ui';

// The System page (D-68) draws what the apps of the repo run on with the design system's SystemMap; the local preview
// draws it with this same file.
export default function SystemView({ owner, repo, system }: { owner: string; repo: string; system: SystemData }) {
  return (
    <div style={{ height: '100%' }}>
      <h1 style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', margin: 0 }}>System</h1>
      <SystemMap system={system} repo={`${owner}/${repo}`} height="100%" />
    </div>
  );
}
