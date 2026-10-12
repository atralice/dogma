'use client';

import Link from 'next/link';
import { NavTabs } from '@appmap/ui';

/** Route segment of each kind of map item: `/f/<id>`, `/s/<id>`, `/m/<id>`, `/fl/<id>`. */
export const ROUTES: Record<string, string> = { feature: 'f', surface: 's', module: 'm', flow: 'fl' };
const LABELS = { feature: 'Feature', surface: 'Surface', module: 'Module', flow: 'Flow' } as const;

/** Overview and E2E tests tabs of a feature, a surface, a module or a flow. `gap` marks a critical one with no e2e tests. */
export function E2ETabs({ basePath, kind, id, current, gap }: { basePath: string; kind: 'feature' | 'surface' | 'module' | 'flow'; id: string; current: 'overview' | 'e2e'; gap?: boolean }) {
  const href = `${basePath}/${ROUTES[kind]}/${id}`;
  return (
    <NavTabs
      aria-label={LABELS[kind]}
      linkAs={Link}
      current={current}
      items={[
        { id: 'overview', label: 'Overview', href },
        { id: 'e2e', label: gap ? 'E2E tests ▲' : 'E2E tests', href: `${href}/e2e` },
      ]}
      style={{ marginBottom: '24px' }}
    />
  );
}
