'use client';

import Link from 'next/link';
import { AppBar, Button, Text } from '@appmap/ui';

export function RepoHeader({ owner, repo }: { owner: string; repo: string }) {
  return (
    <AppBar>
      <Link href="/" style={{ textDecoration: 'none' }}>
        <Button variant="ghost" size="sm">← Back to repos</Button>
      </Link>
      <Text variant="body" style={{ marginLeft: '16px' }}>
        {owner}/{repo}
      </Text>
    </AppBar>
  );
}
