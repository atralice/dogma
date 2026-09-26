import * as stylex from '@stylexjs/stylex';
import { colors } from '../tokens/tokens.stylex.js';

export type SegmentTone = 'neutral' | 'accent' | 'pending' | 'confirmed' | 'crit' | 'faint' | 'empty';

/** Fills for bar segments and legend swatches (Readout, PackBudget). */
export const segment = stylex.create({
  neutral: { backgroundColor: colors.lineStrong },
  accent: { backgroundColor: colors.accent },
  pending: { backgroundColor: colors.pending },
  confirmed: { backgroundColor: colors.confirmed },
  crit: { backgroundColor: colors.crit },
  faint: { backgroundColor: colors.inkFaint },
  empty: { backgroundColor: colors.pulse0 },
});
