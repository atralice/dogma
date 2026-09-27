'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppBar, LinkButton, RepoCrumb, Wordmark, Text } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';

export function RepoHeader({ owner, repo, config }: { owner: string; repo: string; config?: AppMapConfig }) {
  const pathname = usePathname();
  const basePath = `/r/${owner}/${repo}`;
  
  const isHome = pathname === basePath;
  const isImplementation = pathname.startsWith(`${basePath}/implementation`) || pathname.startsWith(`${basePath}/z/`);
  const isControl = pathname.startsWith(`${basePath}/control`);
  
  return (
    <>
      <AppBar>
        <Wordmark />
        <RepoCrumb repo={config?.name || `${owner}/${repo}`} />
        <LinkButton as={Link} href="/" variant="ghost" size="sm">← Back to repos</LinkButton>
      </AppBar>
      {config && (
        <div style={{ borderBottom: '1px solid var(--border-default)', padding: '12px 24px', display: 'flex', gap: '16px', alignItems: 'center' }}>
          <Link href={basePath} style={{ textDecoration: 'none', color: isHome ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isHome ? 600 : 400 }}>
            Product
          </Link>
          <Link href={`${basePath}/implementation`} style={{ textDecoration: 'none', color: isImplementation ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isImplementation ? 600 : 400 }}>
            Implementation
          </Link>
          <Link href={`${basePath}/control`} style={{ textDecoration: 'none', color: isControl ? 'var(--text-default)' : 'var(--text-muted)', fontWeight: isControl ? 600 : 400 }}>
            Control
          </Link>
        </div>
      )}
    </>
  );
}
