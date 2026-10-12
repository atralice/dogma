import * as stylex from '@stylexjs/stylex';
import { Children, cloneElement, isValidElement, type HTMLAttributes, type ReactElement, type ReactNode } from 'react';
import type { DecisionState } from '../../lib/schema.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, space } from '../../tokens/tokens.stylex.js';
import { SubjectId } from '../SubjectId/SubjectId.js';
import { Tag, type TagTone } from '../Tag/Tag.js';

/** Where a decision stands: its `DecisionState`, or `superseded` for an older decision in a chain. */
export type DecisionStatus = DecisionState | 'superseded';

export interface DecisionGateProps extends Omit<HTMLAttributes<HTMLElement>, 'title' | 'className' | 'style'>, StyleProps {
  /** The decision's title, or the answer it settled on. */
  title: ReactNode;
  status: DecisionStatus;
  /** An important decision holding a merge until its owner confirms. */
  blocking?: boolean;
  /** Importance flags from the classifier: `money`, `auth`, `data`, `irreversible`… */
  flags?: readonly string[];
  /** Decision or subject reference, e.g. `decision:module-not-region`. */
  subject?: string;
  /** Who proposed it and when: `proposed by claude-code · 2d`. */
  byline?: ReactNode;
  /** An option the person did not choose, shown struck through. */
  rejected?: ReactNode;
  /** The reason the person gave (`answer.why`), after the option they did not choose. */
  why?: ReactNode;
  /** Confirm / Reject buttons, when the viewer is the owner. */
  actions?: ReactNode;
  /** Hairline above, separating it from the previous decision. `DecisionList` sets this. */
  divided?: boolean;
}

const STATE: Record<DecisionStatus, { tone: TagTone; label: string }> = {
  open: { tone: 'pending', label: 'awaiting answer' },
  proposed: { tone: 'pending', label: 'proposed' },
  answered: { tone: 'confirmed', label: 'answered' },
  superseded: { tone: 'neutral', label: 'superseded' },
};

const s = stylex.create({
  gate: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto',
    alignItems: 'start',
    rowGap: 6,
    columnGap: space.s3,
    paddingBlock: 14,
    paddingInline: space.s4,
  },
  divided: { borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  list: { display: 'flex', flexDirection: 'column' },
  blocking: { backgroundColor: colors.critWash },
  title: { margin: 0, fontSize: 13.5, lineHeight: '20px', fontWeight: 500 },
  superseded: { color: colors.inkMuted, textDecorationLine: 'line-through', textDecorationColor: colors.inkFaint },
  marker: { marginRight: space.s1, fontSize: 10, verticalAlign: 1, color: colors.crit },
  full: { gridColumnStart: 1, gridColumnEnd: -1 },
  meta: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 6, columnGap: 10 },
  byline: { fontSize: 12.5, lineHeight: '18px', color: colors.inkFaint },
  why: { margin: 0, fontSize: 12.5, lineHeight: '18px', color: colors.inkMuted },
  rejected: { color: colors.inkFaint },
  actions: { display: 'flex', gap: 6, marginTop: 2 },
});

/**
 * A decision at the human gate. Agents may only propose; a person answers.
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
  divided,
  xstyle,
  className,
  style,
  ...rest
}: DecisionGateProps) {
  const state = blocking ? { tone: 'crit' as const, label: 'blocking merge' } : STATE[status];
  const hasMeta = Boolean(flags?.length || subject || byline);
  return (
    <article data-status={status} data-blocking={blocking || undefined} data-divided={divided || undefined} {...rest} {...sx([s.gate, divided && s.divided, blocking && s.blocking, xstyle], className, style)}>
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

/** A stack of `DecisionGate`s with hairlines between them — the decision queue inside a `Panel`. */
export function DecisionList({ xstyle, className, style, children, ...rest }: Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'> & StyleProps) {
  return (
    <div {...rest} {...sx([s.list, xstyle], className, style)}>
      {Children.map(children, (child, i) =>
        isValidElement(child) ? cloneElement(child as ReactElement<DecisionGateProps>, { divided: i > 0 }) : child,
      )}
    </div>
  );
}
