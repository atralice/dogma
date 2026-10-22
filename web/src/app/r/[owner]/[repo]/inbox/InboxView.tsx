'use client';

import { Suspense } from 'react';
import { Text } from '@appmap/ui';
import type { DashboardView } from '@/lib/dashboard-service';
import { Dashboard } from '../Dashboard';
import type { AnswerAction } from '../BranchAnswer';

interface Props {
  owner: string;
  repo: string;
  /** Needs you and What changed. */
  dashboard: Promise<DashboardView | null>;
  /** Posts an answer on a branch (a server action). */
  answer?: AnswerAction;
  /** The stakeholder's lists: no GitHub links and no branch names. */
  plain?: boolean;
}

/** The Inbox tab: what needs you, then what changed. The map has its own tab. */
export function InboxView({ owner, repo, dashboard, answer, plain }: Props) {
  return (
    <main style={{ width: '100%', maxWidth: '1200px', margin: '0 auto', padding: '24px', boxSizing: 'border-box' }}>
      <Suspense fallback={<Text as="p" variant="small" tone="faint">Loading what needs you…</Text>}>
        <Dashboard owner={owner} repo={repo} dashboard={dashboard} answer={answer} plain={plain} />
      </Suspense>
    </main>
  );
}
