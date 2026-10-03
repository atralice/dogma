'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppBar, LinkButton, RepoCrumb, Wordmark, Text } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';

export function RepoHeader({ owner, repo, config, branch }: { owner: string; repo: string; config?: AppMapConfig; branch?: string }) {
  const pathname = usePathname();
  const basePath = `/r/${owner}/${repo}`;
  
  const isHome = pathname === basePath;
  const isImplementation = pathname.startsWith(`${basePath}/implementation`) || pathname.startsWith(`${basePath}/z/`);
  const isControl = pathname.startsWith(`${basePath}/control`);
  const isMap = pathname.startsWith(`${basePath}/map`);
  const isDecisions = pathname.startsWith(`${basePath}/decisions`);
  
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
              {branch && <> · map from branch <span style={{ fontFamily: 'var(--font-mono, monospace)' }}>{branch}</span></>}
            </Text>
          </div>
        ) : (
          <RepoCrumb repo={appName} />
        )}
        <LinkButton as={Link} href="/" variant="ghost" size="sm">← Back to repos</LinkButton>
      </AppBar>
      {config && (
        <div style={{ borderBottom: '1px solid var(--border-default)', padding: '12px 24px', display: 'flex', gap: '16px', alignItems: 'center' }}>
          <Link href={basePath} style={{ textDecoration: 'none', color: isHome ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isHome ? 600 : 400 }}>
            Product
          </Link>
          <Link href={`${basePath}/map`} style={{ textDecoration: 'none', color: isMap ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isMap ? 600 : 400 }}>
            Map
          </Link>
          <Link href={`${basePath}/implementation`} style={{ textDecoration: 'none', color: isImplementation ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isImplementation ? 600 : 400 }}>
            Implementation
          </Link>
          <Link href={`${basePath}/decisions`} style={{ textDecoration: 'none', color: isDecisions ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isDecisions ? 600 : 400 }}>
            Decisions
          </Link>
          <Link href={`${basePath}/control`} style={{ textDecoration: 'none', color: isControl ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isControl ? 600 : 400 }}>
            Control
          </Link>
        </div>
      )}
    </>
  );
}
