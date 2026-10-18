'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppBar, AppBarSpacer, RepoCrumb, Wordmark, Text, NavTabs } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';
import type { BranchView } from '@/lib/branch-view';
import { BranchBar, BranchPicker } from './BranchBar';
import { ThemeToggle } from '@/app/ThemeToggle';
import { useInvited } from './RepoLinks';
import { isInvitedPage } from '@/lib/invited-pages';

export function RepoHeader({ owner, repo, config, branch }: { owner: string; repo: string; config?: AppMapConfig; branch?: BranchView }) {
  const pathname = usePathname();
  // A person with no GitHub account (#93) sees the Map, Decisions and Control (D-172-1), with no branch picker.
  const invited = useInvited();
  const basePath = `/r/${owner}/${repo}`;
  
  const allTabs = [
    { id: 'map', label: 'Map', href: basePath },
    { id: 'decisions', label: 'Decisions', href: `${basePath}/decisions` },
    { id: 'tickets', label: 'Tickets', href: `${basePath}/tickets` },
    { id: 'control', label: 'Control', href: `${basePath}/control` },
    { id: 'measure', label: 'Measure', href: `${basePath}/measure` },
  ];
  const tabs = invited ? allTabs.filter((t) => isInvitedPage(t.href.slice(basePath.length))) : allTabs;
  const current =
    pathname === basePath || pathname.startsWith(`${basePath}/fl/`) || pathname.startsWith(`${basePath}/f/`) ? 'map'
    : tabs.find((t) => t.id !== 'map' && pathname.startsWith(t.href))?.id;

  const appName = config?.name || `${owner}/${repo}`;
  // The full name only when the product name does not already say it.
  const repoPath = config?.name && config.name !== repo ? `${owner}/${repo}` : undefined;

  return (
    <>
      <AppBar>
        <Link href="/" aria-label="All repositories" title="All repositories" style={{ color: 'inherit', textDecoration: 'none' }}>
          <Wordmark />
        </Link>
        <RepoCrumb repo={appName} branch={branch && !invited && <BranchPicker branch={branch} />} title={`${owner}/${repo}`} />
        {repoPath && <Text variant="small" tone="faint">{repoPath}</Text>}
        <AppBarSpacer />
        <ThemeToggle />
      </AppBar>
      {config && (
        <NavTabs aria-label="Repo" linkAs={Link} items={tabs} current={current} style={{ paddingInline: '24px' }} />
      )}
      {branch && !invited && <BranchBar owner={owner} repo={repo} branch={branch} />}
    </>
  );
}
