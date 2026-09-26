import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes, ReactNode } from 'react';
import { text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { segment } from '../../lib/tones.js';
import { colors, space } from '../../tokens/tokens.stylex.js';

export type ReadoutSegmentTone = 'neutral' | 'accent' | 'pending' | 'confirmed' | 'crit';

export interface ReadoutSegment {
  /** Relative size; segments share the bar by `flex-grow`. */
  value: number;
  tone?: ReadoutSegmentTone;
  /** For assistive tech, e.g. `3 building`. */
  label?: string;
}

export interface ReadoutProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'style'>, StyleProps {
  label: ReactNode;
  value: ReactNode;
  /** Unit or denominator set small beside the value: `/ 15`, `tok`. */
  unit?: ReactNode;
  description?: ReactNode;
  /** Composition bar under the value. */
  segments?: readonly ReadoutSegment[];
  /** Paint the value `crit` — only when the number itself is the problem. */
  tone?: 'default' | 'crit';
}

const s = stylex.create({
  strip: {
    display: 'grid',
    gridAutoFlow: 'column',
    gridAutoColumns: 'minmax(0, 1fr)',
    borderBlockWidth: 1,
    borderBlockStyle: 'solid',
    borderBlockColor: colors.line,
  },
  readout: {
    paddingBlock: space.s4,
    paddingRight: space.s4,
    paddingLeft: { default: space.s4, ':first-child': 0 },
    borderLeftWidth: { default: 1, ':first-child': 0 },
    borderLeftStyle: 'solid',
    borderLeftColor: colors.line,
  },
  value: { display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 },
  crit: { color: colors.crit },
  unit: { fontSize: 12.5, letterSpacing: 0, color: colors.inkFaint },
  bar: { display: 'flex', gap: 2, height: 4, marginTop: 10 },
  seg: { flexBasis: 0, borderRadius: 1 },
  grow: (grow: number) => ({ flexGrow: grow }),
  desc: { marginTop: 6, color: colors.inkMuted },
});

/** A labelled number. Lay several out in a `ReadoutStrip`, never in cards. */
export function Readout({ label, value, unit, description, segments, tone = 'default', xstyle, className, style, ...rest }: ReadoutProps) {
  const described = segments?.some((seg) => seg.label);
  return (
    <div {...rest} {...sx([s.readout, xstyle], className, style)}>
      <span {...stylex.props(text.label)}>{label}</span>
      <div {...stylex.props(text.numeral, s.value, tone === 'crit' && s.crit)}>
        {value}
        {unit && <small {...stylex.props(s.unit)}>{unit}</small>}
      </div>
      {segments && segments.length > 0 && (
        <div
          {...stylex.props(s.bar)}
          {...(described
            ? { role: 'img', 'aria-label': segments.map((seg) => seg.label).filter(Boolean).join(', ') }
            : { 'aria-hidden': true })}
        >
          {segments.map((seg, i) => (
            <span key={i} {...stylex.props(s.seg, segment[seg.tone ?? 'neutral'], s.grow(seg.value))} />
          ))}
        </div>
      )}
      {description && <div {...stylex.props(text.small, s.desc)}>{description}</div>}
    </div>
  );
}

/** Hairline-divided row of readouts: the summary strip at the top of a view. */
export function ReadoutStrip({ xstyle, className, style, ...rest }: Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> & StyleProps) {
  return <section {...rest} {...sx([s.strip, xstyle], className, style)} />;
}
