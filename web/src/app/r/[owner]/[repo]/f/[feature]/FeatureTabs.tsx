'use client';

import Link from 'next/link';
import { NavTabs } from '@appmap/ui';

/** Views of one feature. `gap` marks a critical feature with no e2e tests. */
export function FeatureTabs({ basePath, id, current, gap }: { basePath: string; id: string; current: 'overview' | 'e2e'; gap?: boolean }) {
  return (
    <NavTabs
      aria-label="Feature"
      linkAs={Link}
      current={current}
      items={[
        { id: 'overview', label: 'Overview', href: `${basePath}/f/${id}` },
        { id: 'e2e', label: gap ? 'E2E tests ▲' : 'E2E tests', href: `${basePath}/f/${id}/e2e` },
      ]}
      style={{ marginBottom: '24px' }}
    />
  );
}
