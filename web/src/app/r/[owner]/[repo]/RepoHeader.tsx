'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppBar, AppBarSpacer, RepoCrumb, Wordmark, Text, NavTabs } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';
import type { BranchView } from '@/lib/branch-view';
import { BranchBar, BranchPicker } from './BranchBar';
import { ThemeToggle } from '@/app/ThemeToggle';

/**
 * `overseer`: the signed-in person may open the stakeholder's overseer view, so the tab shows.
 * `overseerOnly`: a person with no GitHub account (#93) sees only that view, with no branch picker.
 */
export function RepoHeader({ owner, repo, config, branch, overseer, overseerOnly }: { owner: string; repo: string; config?: AppMapConfig; branch?: BranchView; overseer?: boolean; overseerOnly?: boolean }) {
  const pathname = usePathname();
  const basePath = `/r/${owner}/${repo}`;
  
  const allTabs = [
    { id: 'home', label: 'Product', href: basePath },
    { id: 'map', label: 'Map', href: `${basePath}/map` },
    { id: 'implementation', label: 'Implementation', href: `${basePath}/implementation` },
    { id: 'decisions', label: 'Decisions', href: `${basePath}/decisions` },
    { id: 'tickets', label: 'Tickets', href: `${basePath}/tickets` },
    { id: 'control', label: 'Control', href: `${basePath}/control` },
    { id: 'measure', label: 'Measure', href: `${basePath}/measure` },
    ...(overseer || pathname.startsWith(`${basePath}/overseer`) ? [{ id: 'overseer', label: 'Overseer', href: `${basePath}/overseer` }] : []),
  ];
  const tabs = overseerOnly ? allTabs.filter((t) => t.id === 'overseer') : allTabs;
  const current =
    pathname === basePath ? 'home'
    : pathname.startsWith(`${basePath}/z/`) ? 'implementation'
    : pathname.startsWith(`${basePath}/fl/`) || pathname.startsWith(`${basePath}/ro/`) ? 'map'
    : tabs.find((t) => t.id !== 'home' && pathname.startsWith(t.href))?.id;

  const appName = config?.name || `${owner}/${repo}`;
  // The full name only when the product name does not already say it.
  const repoPath = config?.name && config.name !== repo ? `${owner}/${repo}` : undefined;

  return (
    <>
      <AppBar>
        <Link href="/" aria-label="All repositories" title="All repositories" style={{ color: 'inherit', textDecoration: 'none' }}>
          <Wordmark />
        </Link>
        <RepoCrumb repo={appName} branch={branch && !overseerOnly && <BranchPicker branch={branch} />} title={`${owner}/${repo}`} />
        {repoPath && <Text variant="small" tone="faint">{repoPath}</Text>}
        <AppBarSpacer />
        <ThemeToggle />
      </AppBar>
      {config && (
        <NavTabs aria-label="Repo" linkAs={Link} items={tabs} current={current} style={{ paddingInline: '24px' }} />
      )}
      {branch && !overseerOnly && <BranchBar owner={owner} repo={repo} branch={branch} />}
    </>
  );
}
