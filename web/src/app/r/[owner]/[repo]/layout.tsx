import type { ReactNode } from 'react';
import { appmapOrigin } from '@/lib/appmap-origin';
import { RepoLinks } from './RepoLinks';

// Not an authorization point: each page calls loadRepoView. The layout only gives the production address to prompts.
export default async function RepoLayout({ children, params }: { children: ReactNode; params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const origin = appmapOrigin();
  return <RepoLinks production={origin && `${origin}/r/${owner}/${repo}`}>{children}</RepoLinks>;
}
