'use client';

import Link from 'next/link';
import { NavTabs } from '@appmap/ui';

/** Views inside Control. They stay out of the repo nav, so it does not grow. */
export function ControlTabs({ owner, repo, current, gaps }: { owner: string; repo: string; current: 'overview' | 'e2e'; gaps?: number }) {
  const base = `/r/${owner}/${repo}/control`;
  return (
    <NavTabs
      aria-label="Control"
      linkAs={Link}
      current={current}
      items={[
        { id: 'overview', label: 'Overview', href: base },
        { id: 'e2e', label: 'E2E tests', href: `${base}/e2e`, count: gaps || undefined },
      ]}
      style={{ marginBottom: '24px' }}
    />
  );
}
