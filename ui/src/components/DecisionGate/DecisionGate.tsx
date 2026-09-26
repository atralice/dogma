import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../../lib/cx.js';
import type { DecisionStatus } from '../../lib/schema.js';
import { SubjectId } from '../SubjectId/SubjectId.js';
import { Tag, type TagTone } from '../Tag/Tag.js';

export interface DecisionGateProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  /** The `chosen` text. */
  title: ReactNode;
  status: DecisionStatus;
  /** An important decision holding a merge until its owner confirms. */
  blocking?: boolean;
  /** Importance flags from the classifier: `money`, `auth`, `data`, `irreversible`… */
  flags?: readonly string[];
  /** Decision or subject reference, e.g. `decision:zone-not-region`. */
  subject?: string;
  /** Who proposed it and when: `proposed by claude-code · 2d`. */
  byline?: ReactNode;
  /** The `rejected` option, shown struck through. */
  rejected?: ReactNode;
  /** Rationale or assumption after the rejected option. */
  why?: ReactNode;
  /** Confirm / Reject buttons, when the viewer is the owner. */
  actions?: ReactNode;
}

const STATE: Record<DecisionStatus, { tone: TagTone; label: string }> = {
  inferred: { tone: 'pending', label: 'awaiting owner' },
  confirmed: { tone: 'confirmed', label: 'confirmed' },
  superseded: { tone: 'neutral', label: 'superseded' },
};

/**
 * A decision at the human gate. Agents propose (`inferred`), owners confirm or reject.
 * Every decision is recorded; importance only decides whether it blocks.
 */
export function DecisionGate({
  title,
  status,
  blocking,
  flags,
  subject,
  byline,
  rejected,
  why,
  actions,
  className,
  ...rest
}: DecisionGateProps) {
  const state = blocking ? { tone: 'crit' as const, label: 'blocking merge' } : STATE[status];
  const hasMeta = Boolean(flags?.length || subject || byline);
  return (
    <article
      className={cx('am-gate', blocking && 'am-gate--blocking', status === 'superseded' && 'am-gate--superseded', className)}
      {...rest}
    >
      <h3 className="am-gate__title">{title}</h3>
      <Tag tone={state.tone} className="am-gate__state">
        {state.label}
      </Tag>
      {hasMeta && (
        <div className="am-gate__meta">
          {flags?.map((f) => <Tag key={f}>{f}</Tag>)}
          {subject && <SubjectId subject={subject} />}
          {byline && <span className="am-gate__byline">{byline}</span>}
        </div>
      )}
      {(rejected || why) && (
        <p className="am-gate__why">
          {rejected && (
            <>
              Rejected: <s>{rejected}</s>.{' '}
            </>
          )}
          {why}
        </p>
      )}
      {actions && <div className="am-gate__actions">{actions}</div>}
    </article>
  );
}
