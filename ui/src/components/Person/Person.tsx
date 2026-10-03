import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

/** A person from `appmap.yaml` `people[]`, as the map stores them. */
export interface PersonData {
  id?: string;
  name: string;
  /** Plain role, e.g. "Developer" or "Head of Payments". */
  role?: string;
  /** A coding agent: it can propose decisions, never make them. */
  agent?: boolean;
}

export type AvatarSize = 'sm' | 'md' | 'lg';

/** `Antonio Tralice` → `AT`, `Claude` → `CL`, `maria-rossi` → `MR`. Counts characters, not UTF-16 units. */
export function nameInitials(name: string): string {
  const parts = name.trim().split(/[\s\-_.]+/).filter(Boolean).map((p) => Array.from(p));
  if (parts.length === 0) return '?';
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2).join('');
  return letters.toUpperCase();
}

const s = stylex.create({
  mark: {
    display: 'inline-grid',
    placeItems: 'center',
    boxSizing: 'border-box',
    flexShrink: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.raised,
    fontFamily: fonts.mono,
    fontWeight: 500,
    lineHeight: 1,
    letterSpacing: 0,
    color: colors.ink,
    userSelect: 'none',
  },
  // An agent is a square, never a circle: shape says "can propose, cannot decide" before colour does.
  agent: { borderRadius: radius.xs, borderStyle: 'dashed', borderColor: colors.controlBorder, color: colors.inkMuted },
  sm: { width: 18, height: 18, fontSize: 8 },
  md: { width: 24, height: 24, fontSize: 10 },
  lg: { width: 36, height: 36, fontSize: 13 },
  // Overlap inside an AvatarStack, sized so the 2px ring never covers the previous avatar's letters.
  stacked: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.panel },
  overlap_sm: { marginInlineStart: -2 },
  overlap_md: { marginInlineStart: -3 },
  overlap_lg: { marginInlineStart: -6 },
  first: { marginInlineStart: 0 },
  person: { display: 'inline-flex', alignItems: 'center', gap: space.s2, minWidth: 0 },
  names: { display: 'inline-flex', alignItems: 'baseline', gap: 6, minWidth: 0, flexWrap: 'wrap' },
  name: { color: colors.ink, whiteSpace: 'nowrap' },
  // A long role wraps instead of running past a narrow panel.
  role: { minWidth: 0, color: colors.inkMuted },
  agentWord: { fontFamily: fonts.mono, fontSize: 10.5, letterSpacing: '0.06em', textTransform: 'uppercase', color: colors.inkFaint },
  stack: { display: 'inline-flex', alignItems: 'center' },
  more: { color: colors.inkMuted, backgroundColor: colors.panel },
  list: { display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', rowGap: 4, columnGap: space.s3, minWidth: 0 },
  // No owner is a normal state, not an error: a dashed mark in faint ink, never `crit`.
  noOwnerMark: { borderStyle: 'dashed', backgroundColor: 'transparent', color: colors.inkFaint },
  noOwnerText: { color: colors.inkMuted, whiteSpace: 'nowrap' },
});

export interface AvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  name: string;
  agent?: boolean;
  size?: AvatarSize;
}

/** Initials in a circle for a person, a dashed square for an agent. Decorative: pair it with the name. */
export function Avatar({ name, agent, size = 'md', xstyle, className, style, ...rest }: AvatarProps) {
  return (
    <span
      aria-hidden
      data-agent={agent || undefined}
      title={name}
      {...rest}
      {...sx([s.mark, s[size], agent && s.agent, xstyle], className, style)}
    >
      {nameInitials(name)}
    </span>
  );
}

export interface PersonProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  person: PersonData;
  /** Show the role after the name. */
  showRole?: boolean;
  size?: AvatarSize;
}

/** A person by name, with their avatar, optional role and an AGENT word for coding agents. */
export function Person({ person, showRole, size = 'sm', xstyle, className, style, ...rest }: PersonProps) {
  return (
    <span data-agent={person.agent || undefined} {...rest} {...sx([s.person, xstyle], className, style)}>
      <Avatar name={person.name} agent={person.agent} size={size} />
      <span {...stylex.props(s.names)}>
        <span {...stylex.props(size === 'lg' ? text.heading : text.body, s.name)}>{person.name}</span>
        {person.agent && <span {...stylex.props(s.agentWord)}>agent</span>}
        {showRole && person.role && <span {...stylex.props(text.small, s.role)}>{person.role}</span>}
      </span>
    </span>
  );
}

export interface AvatarStackProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  people: readonly PersonData[];
  /** Avatars shown before the rest collapse into `+N`. */
  max?: number;
  size?: AvatarSize;
}

/** Overlapping avatars for a list of owners; names go to screen readers and the tooltip. */
export function AvatarStack({ people, max = 4, size = 'md', xstyle, className, style, ...rest }: AvatarStackProps) {
  const shown = people.slice(0, max);
  const hidden = people.length - shown.length;
  const names = people.map((p) => p.name).join(', ');
  return (
    <span role="img" aria-label={names} title={names} {...rest} {...sx([s.stack, xstyle], className, style)}>
      {shown.map((p, i) => (
        <Avatar key={p.id ?? p.name} name={p.name} agent={p.agent} size={size} xstyle={[s.stacked, s[`overlap_${size}`], i === 0 && s.first]} />
      ))}
      {hidden > 0 && (
        <span aria-hidden {...stylex.props(s.mark, s[size], s.stacked, s[`overlap_${size}`], s.more)}>
          +{hidden}
        </span>
      )}
    </span>
  );
}

export interface OwnerListProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'className' | 'style'>, StyleProps {
  /** The owners, as people. Empty renders the no-owner state. */
  people: readonly PersonData[];
  /** Show each owner's role after the name. */
  showRoles?: boolean;
  size?: AvatarSize;
  /** Text for the no-owner state. */
  missingLabel?: string;
}

/** Every owner of a subject by name, or "no owner yet" when there is none. Keyed by person id when given. */
export function OwnerList({ people, showRoles, size = 'sm', missingLabel = 'no owner yet', xstyle, className, style, ...rest }: OwnerListProps) {
  if (people.length === 0) {
    return (
      <span data-missing {...rest} {...sx([s.person, xstyle], className, style)}>
        <span aria-hidden {...stylex.props(s.mark, s[size], s.noOwnerMark)}>
          ?
        </span>
        <span {...stylex.props(text.body, s.noOwnerText)}>{missingLabel}</span>
      </span>
    );
  }
  return (
    <span {...rest} {...sx([s.list, xstyle], className, style)}>
      {people.map((p, i) => (
        <Person key={p.id ?? i} person={p} showRole={showRoles} size={size} />
      ))}
    </span>
  );
}
