import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import type { DecisionStatus } from '../../lib/schema.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, space } from '../../tokens/tokens.stylex.js';
import { SubjectId } from '../SubjectId/SubjectId.js';
import { Tag, type TagTone } from '../Tag/Tag.js';

export interface DecisionGateProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'className' | 'style'>, StyleProps {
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

const s = stylex.create({
  gate: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    alignItems: 'start',
    gap: `6px ${space.s3}`,
    paddingBlock: 14,
    paddingInline: space.s4,
    borderBottomWidth: { default: 1, ':last-child': 0 },
    borderBottomStyle: 'solid',
    borderBottomColor: colors.line,
  },
  blocking: { backgroundColor: colors.critWash },
  title: { margin: 0, fontSize: 13.5, lineHeight: '20px', fontWeight: 500 },
  superseded: { color: colors.inkMuted, textDecorationLine: 'line-through', textDecorationColor: colors.inkFaint },
  marker: { marginRight: 4, fontSize: 10, verticalAlign: 1, color: colors.crit },
  full: { gridColumn: '1 / -1' },
  meta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px 10px' },
  byline: { fontSize: 12.5, lineHeight: '18px', color: colors.inkFaint },
  why: { margin: 0, fontSize: 12.5, lineHeight: '18px', color: colors.inkMuted },
  rejected: { color: colors.inkFaint },
  actions: { display: 'flex', gap: 6, marginTop: 2 },
});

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
  xstyle,
  className,
  style,
  ...rest
}: DecisionGateProps) {
  const state = blocking ? { tone: 'crit' as const, label: 'blocking merge' } : STATE[status];
  const hasMeta = Boolean(flags?.length || subject || byline);
  return (
    <article data-status={status} data-blocking={blocking || undefined} {...rest} {...sx([s.gate, blocking && s.blocking, xstyle], className, style)}>
      <h3 {...stylex.props(s.title, status === 'superseded' && s.superseded)}>
        {blocking && (
          <span aria-hidden {...stylex.props(s.marker)}>
            ▲
          </span>
        )}
        {title}
      </h3>
      <Tag tone={state.tone}>{state.label}</Tag>
      {hasMeta && (
        <div {...stylex.props(s.full, s.meta)}>
          {flags?.map((f) => <Tag key={f}>{f}</Tag>)}
          {subject && <SubjectId subject={subject} />}
          {byline && <span {...stylex.props(s.byline)}>{byline}</span>}
        </div>
      )}
      {(rejected || why) && (
        <p {...stylex.props(s.full, s.why)}>
          {rejected && (
            <>
              Rejected: <s {...stylex.props(s.rejected)}>{rejected}</s>.{' '}
            </>
          )}
          {why}
        </p>
      )}
      {actions && <div {...stylex.props(s.full, s.actions)}>{actions}</div>}
    </article>
  );
}
