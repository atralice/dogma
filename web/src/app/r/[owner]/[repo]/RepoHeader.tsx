'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppBar, AppBarSpacer, LinkButton, RepoCrumb, Wordmark, Text, NavTabs } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';
import { ThemeToggle } from '@/app/ThemeToggle';

export function RepoHeader({ owner, repo, config, branch }: { owner: string; repo: string; config?: AppMapConfig; branch?: string }) {
  const pathname = usePathname();
  const basePath = `/r/${owner}/${repo}`;
  
  const tabs = [
    { id: 'home', label: 'Product', href: basePath },
    { id: 'map', label: 'Map', href: `${basePath}/map` },
    { id: 'implementation', label: 'Implementation', href: `${basePath}/implementation` },
    { id: 'decisions', label: 'Decisions', href: `${basePath}/decisions` },
    { id: 'tickets', label: 'Tickets', href: `${basePath}/tickets` },
    { id: 'control', label: 'Control', href: `${basePath}/control` },
  ];
  const current =
    pathname === basePath ? 'home'
    : pathname.startsWith(`${basePath}/z/`) ? 'implementation'
    : tabs.find((t) => t.id !== 'home' && pathname.startsWith(t.href))?.id;

  const appName = config?.name || `${owner}/${repo}`;
  const repoPath = config?.name ? `${owner}/${repo}` : undefined;
  
  return (
    <>
      <AppBar>
        <Wordmark />
        {repoPath ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <RepoCrumb repo={appName} />
            <Text variant="small" tone="faint" style={{ fontSize: '12px' }}>
              {repoPath}
              {branch && <> · map from branch <Text variant="data">{branch}</Text></>}
            </Text>
          </div>
        ) : (
          <RepoCrumb repo={appName} />
        )}
        <LinkButton as={Link} href="/" variant="ghost" size="sm">← Back to repos</LinkButton>
        <AppBarSpacer />
        <ThemeToggle />
      </AppBar>
      {config && (
        <NavTabs aria-label="Repo" linkAs={Link} items={tabs} current={current} style={{ paddingInline: '24px' }} />
      )}
    </>
  );
}
