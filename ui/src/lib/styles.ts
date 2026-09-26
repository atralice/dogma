import * as stylex from '@stylexjs/stylex';
import { colors, fonts } from '../tokens/tokens.stylex.js';

/** Shared, reusable styles. Components compose these with their own `stylex.create` sets. */
export const shared = stylex.create({
  /** Solid 2px ring with a 2px gap on keyboard focus, ≥3:1 on every surface. */
  focusRing: {
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: 2,
    outlineColor: colors.focusRing,
    outlineOffset: 2,
  },
  /** Same ring drawn inside the element, for rows and cells where an outer ring would be clipped. */
  focusRingInset: {
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: 2,
    outlineColor: colors.focusRing,
    outlineOffset: -2,
  },
  /** Hidden visually, still read by screen readers. */
  visuallyHidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    margin: -1,
    padding: 0,
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    whiteSpace: 'nowrap',
    borderWidth: 0,
  },
});

/** The system's text styles (tokens.json `type.groups`). */
export const text = stylex.create({
  display: { fontFamily: fonts.sans, fontSize: 40, lineHeight: '44px', fontWeight: 600, letterSpacing: '-0.025em' },
  title: { fontFamily: fonts.sans, fontSize: 20, lineHeight: '28px', fontWeight: 600, letterSpacing: '-0.01em' },
  heading: { fontFamily: fonts.sans, fontSize: 14, lineHeight: '20px', fontWeight: 600 },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: '21px', fontWeight: 400 },
  small: { fontFamily: fonts.sans, fontSize: 12.5, lineHeight: '18px', fontWeight: 400 },
  numeral: {
    fontFamily: fonts.mono,
    fontSize: 28,
    lineHeight: '32px',
    fontWeight: 400,
    letterSpacing: '-0.03em',
    fontVariantNumeric: 'tabular-nums',
  },
  data: { fontFamily: fonts.mono, fontSize: 12.5, lineHeight: '18px', fontWeight: 400, fontVariantNumeric: 'tabular-nums' },
  label: {
    fontFamily: fonts.mono,
    fontSize: 10.5,
    lineHeight: '14px',
    fontWeight: 500,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: colors.inkFaint,
  },
  code: { fontFamily: fonts.mono, fontSize: 13, lineHeight: '20px', fontWeight: 400 },
});
