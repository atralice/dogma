'use client';

import Link from 'next/link';
import { AppBar, LinkButton, RepoCrumb, Wordmark } from '@appmap/ui';

export function RepoHeader({ owner, repo }: { owner: string; repo: string }) {
  return (
    <AppBar>
      <Wordmark />
      <RepoCrumb repo={`${owner}/${repo}`} />
      <LinkButton as={Link} href="/" variant="ghost" size="sm">← Back to repos</LinkButton>
    </AppBar>
  );
}
