import type { ReactNode } from 'react';
import { appmapOrigin } from '@/lib/appmap-origin';
import { requireUser } from '@/lib/auth';
import { RepoLinks } from './RepoLinks';

// Not an authorization point: each page calls loadRepoView. The layout gives the production address to prompts, and
// tells the pages when the person was invited with no GitHub account: no code and no GitHub links for them (D-172-1).
export default async function RepoLayout({ children, params }: { children: ReactNode; params: Promise<{ owner: string; repo: string }> }) {
  const [{ owner, repo }, { token }] = await Promise.all([params, requireUser()]);
  const origin = appmapOrigin();
  return <RepoLinks production={origin && `${origin}/r/${owner}/${repo}`} invited={!!token?.invited}>{children}</RepoLinks>;
}
