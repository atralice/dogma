'use client';

import { Suspense, type ReactNode } from 'react';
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
  /** The map, under the lists. */
  children: ReactNode;
}

/**
 * The home: what needs you, then the map. It fills the screen under the header (the page gives it the space): the lists
 * take at most 40% and scroll on their own, and the map fills the rest, so the page never scrolls and the wheel always
 * zooms the map.
 */
export function HomeView({ owner, repo, waiting, dashboard, answer, plain, children }: Props) {
  return (
    <main style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0', minHeight: 0 }}>
      <section aria-label="What needs you" style={{ flex: '0 1 auto', maxHeight: '40%', overflowY: 'auto', width: '100%', maxWidth: '1200px', margin: '0 auto', padding: '24px 24px 8px', boxSizing: 'border-box' }}>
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
      <div style={{ flex: '1 1 0', minHeight: 0 }}>{children}</div>
    </main>
  );
}
