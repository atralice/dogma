import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { formatInt } from '../../lib/format.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { segment } from '../../lib/tones.js';
import { colors, fonts, space } from '../../tokens/tokens.stylex.js';
import { CodeBlock } from '../CodeBlock/CodeBlock.js';

export type PackSegmentTone = 'accent' | 'confirmed' | 'pending' | 'faint' | 'crit';

export interface PackSegment {
  label: string;
  tokens: number;
  tone?: PackSegmentTone;
}

export interface PackBudgetProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  /** Shown as a command line, e.g. `map pack feature:map-pack`. Omit to hide. */
  command?: string;
  budget: number;
  /** In pack order: feature+surface, decisions, modules+paths, owners+crit. */
  segments: readonly PackSegment[];
}

const DEFAULT_TONES: PackSegmentTone[] = ['accent', 'confirmed', 'pending', 'faint'];

const s = stylex.create({
  bar: { display: 'flex', gap: 2, height: 8, marginTop: 10, marginBottom: space.s2 },
  seg: { flexBasis: 0, borderRadius: 1 },
  grow: (grow: number) => ({ flexGrow: grow }),
  legend: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    rowGap: space.s1,
    columnGap: space.s4,
    margin: 0,
    padding: 0,
    listStyle: 'none',
    fontFamily: fonts.mono,
    fontSize: 11.5,
    color: colors.inkMuted,
  },
  item: { display: 'flex', alignItems: 'center', gap: 6 },
  swatch: { width: 8, height: 8, flexShrink: 0, borderRadius: 1 },
  count: { marginLeft: 'auto', fontWeight: 400, color: colors.ink },
  total: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: space.s3,
    fontFamily: fonts.mono,
    fontSize: 12,
    color: colors.inkMuted,
  },
  share: { color: colors.inkFaint },
  over: { color: colors.crit },
});

/** What an agent pack spends its token budget on, against the budget. */
export function PackBudget({ command, budget, segments, xstyle, className, style, ...rest }: PackBudgetProps) {
  const used = segments.reduce((sum, seg) => sum + seg.tokens, 0);
  const over = used > budget;
  const remaining = Math.max(0, budget - used);
  const share = budget > 0 ? Math.round((used / budget) * 100) : 0;
  const tone = (seg: PackSegment, i: number) => seg.tone ?? DEFAULT_TONES[i % DEFAULT_TONES.length];

  return (
    <div data-over={over || undefined} {...rest} {...sx([xstyle], className, style)}>
      {command && <CodeBlock>{command}</CodeBlock>}
      <div aria-hidden {...stylex.props(s.bar)}>
        {segments.map((seg, i) => (
          <span key={seg.label} {...stylex.props(s.seg, segment[tone(seg, i)], s.grow(seg.tokens))} />
        ))}
        {remaining > 0 && <span {...stylex.props(s.seg, segment.empty, s.grow(remaining))} />}
      </div>
      <ul {...stylex.props(s.legend)}>
        {segments.map((seg, i) => (
          <li key={seg.label} {...stylex.props(s.item)}>
            <i aria-hidden {...stylex.props(s.swatch, segment[tone(seg, i)])} />
            {seg.label}
            <b {...stylex.props(s.count)}>{formatInt(seg.tokens)}</b>
          </li>
        ))}
      </ul>
      <div {...stylex.props(s.total)}>
        <span {...stylex.props(over && s.over)}>
          {formatInt(used)} / {formatInt(budget)} tok
        </span>
        <span {...stylex.props(over ? s.over : s.share)}>
          {over ? `${formatInt(used - budget)} over budget` : `${share}% of budget`}
        </span>
      </div>
    </div>
  );
}
