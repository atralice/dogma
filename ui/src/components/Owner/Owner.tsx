import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

export interface OwnerProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** The person's name, e.g. `Antonio Tralice`. `null`/omitted renders the no-owner state. */
  name?: string | null;
  /** Plain role, e.g. `Head of Payments`, shown muted after the name. */
  role?: string;
  /** Text for the no-owner state. */
  missingLabel?: string;
}

const s = stylex.create({
  root: {
    display: 'inline-flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 0,
    columnGap: 6,
    maxWidth: '100%',
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '18px',
    color: colors.ink,
  },
  name: { whiteSpace: 'nowrap' },
  list: { display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 4, columnGap: space.s3 },
  missing: { color: colors.inkMuted },
  // A long role wraps under the name instead of running past a narrow panel.
  role: { minWidth: 0, color: colors.inkMuted },
  mark: {
    display: 'inline-grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    width: 18,
    height: 18,
    flexShrink: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.raised,
    fontFamily: fonts.mono,
    fontSize: 9.5,
    fontWeight: 500,
    letterSpacing: 0,
    color: colors.inkMuted,
  },
  markMissing: { borderStyle: 'dashed', backgroundColor: 'transparent', color: colors.inkFaint },
});

/** `Antonio Tralice` → `AT`, `María del Carmen Rossi` → `MR`, `Antonio` → `AN`. Counts characters, not UTF-16 units. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean).map((w) => Array.from(w));
  if (words.length === 0) return '?';
  const letters = words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0].slice(0, 2).join('');
  return letters.toUpperCase();
}

/**
 * An owner: a person's name with a two-letter mark, and their role when known.
 * No owner is a normal state, not an error: shown as a dashed mark and "no owner yet", never in `crit`.
 */
export function Owner({ name, role, missingLabel = 'no owner yet', xstyle, className, style, ...rest }: OwnerProps) {
  const missing = !name?.trim();
  return (
    <span data-missing={missing || undefined} {...rest} {...sx([s.root, missing && s.missing, xstyle], className, style)}>
      <span aria-hidden {...stylex.props(s.mark, missing && s.markMissing)}>
        {missing ? '?' : initials(name!)}
      </span>
      <span {...stylex.props(s.name)}>{missing ? missingLabel : name}</span>
      {!missing && role && <span {...stylex.props(s.role)}>· {role}</span>}
    </span>
  );
}

export interface OwnerListProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** Owners as people. Empty renders the no-owner state. */
  people: readonly { id?: string; name: string; role?: string }[];
  /** Show each owner's role after the name. Turn off in narrow table cells. */
  roles?: boolean;
}

/** Every owner of a subject, or "no owner yet" when there is none. Keys by person id when given. */
export function OwnerList({ people, roles = true, xstyle, className, style, ...rest }: OwnerListProps) {
  if (people.length === 0) return <Owner {...rest} xstyle={xstyle} className={className} style={style} />;
  return (
    <span {...rest} {...sx([s.list, xstyle], className, style)}>
      {people.map((p, i) => (
        <Owner key={p.id ?? i} name={p.name} role={roles ? p.role : undefined} />
      ))}
    </span>
  );
}
