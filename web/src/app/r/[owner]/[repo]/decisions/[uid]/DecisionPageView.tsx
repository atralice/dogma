import Link from 'next/link';
import { Panel, PanelBody, Text } from '@appmap/ui';
import type { DecisionsView } from '@/lib/glance';
import { DecisionItem } from '../../DecisionItem';

type Found = DecisionsView['all'][number];

/** The decision with this uid, or the newer one that superseded it, with its history. */
export const findDecision = (all: readonly Found[], uid: string) => all.find((d) => d.uid === uid || d.history.some((h) => h.uid === uid));

/** One decision on its own page (#147). `from` is the branch it was read from, when that is not the shown branch. */
export function DecisionPageView({ owner, repo, uid, found, shown, from, also }: {
  owner: string;
  repo: string;
  uid: string;
  found?: Found;
  shown: string;
  from?: string;
  /** The branch of the window, also searched when the shown branch does not have the decision. */
  also?: string;
}) {
  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <Text as="h1" variant="title">{found ? `${found.id} ${found.title}` : 'Decision not found'}</Text>
      {found ? (
        <>
          {from && <Text tone="muted">This decision is not on {shown}. This is the decision on {from}.</Text>}
          {found.uid !== uid && <Text tone="muted">A newer answer replaced the decision of this link. It is in the history below.</Text>}
          <Panel>
            <PanelBody>
              <DecisionItem d={found} history={found.history} defaultOpen />
            </PanelBody>
          </Panel>
        </>
      ) : (
        <Text tone="muted">
          No decision in this repo has the id {uid}, on {shown}{also ? ` or on ${also}` : ''}. A proposal on a branch that was deleted before it merged is gone with the branch.
        </Text>
      )}
      <Link href={`/r/${owner}/${repo}/decisions`} style={{ color: 'inherit' }}><Text variant="small">All decisions</Text></Link>
    </main>
  );
}
