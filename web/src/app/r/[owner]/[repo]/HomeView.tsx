'use client';

import { Suspense } from 'react';
import { Text } from '@appmap/ui';
import type { WaitingStripView } from '@/lib/waiting';
import type { DashboardView } from '@/lib/dashboard-service';
import { WaitingStrip } from './WaitingStrip';
import { Dashboard } from './Dashboard';
import type { AnswerAction } from './BranchAnswer';

interface Props {
  owner: string;
  repo: string;
  /** Waiting on you, live from GitHub. */
  waiting: Promise<WaitingStripView | null>;
  /** Needs you and What changed. */
  dashboard: Promise<DashboardView | null>;
  /** Posts an answer on a branch (a server action). */
  answer?: AnswerAction;
  /** The stakeholder's lists: no GitHub links and no branch names. */
  plain?: boolean;
}

/** What needs you, above the map on the home. */
export function HomeView({ owner, repo, waiting, dashboard, answer, plain }: Props) {
  return (
    <section aria-label="What needs you" style={{ maxWidth: '1200px', margin: '0 auto', padding: '24px 24px 0' }}>
      {/* The strip links pull requests on GitHub: the developer's work. */}
      {!plain && (
        <Suspense fallback={null}>
          <WaitingStrip waiting={waiting} />
        </Suspense>
      )}
      <Suspense fallback={<Text as="p" variant="small" tone="faint" style={{ marginBottom: '24px' }}>Loading what needs you…</Text>}>
        <Dashboard owner={owner} repo={repo} dashboard={dashboard} answer={answer} plain={plain} />
      </Suspense>
    </section>
  );
}
