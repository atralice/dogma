import * as stylex from '@stylexjs/stylex';
import type { HTMLAttributes } from 'react';
import { MODES, type Mode } from '../../lib/schema.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius } from '../../tokens/tokens.stylex.js';

export interface ModeSwitchProps<M extends string = Mode>
  extends Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'className' | 'style'>,
    StyleProps {
  value: M;
  onChange: (mode: M) => void;
  /** Defaults to AppMap's three modes, always in this order: eng, product, dashboard. */
  modes?: readonly M[];
  /** Dot colour per mode, shown only while that mode is pressed. Unlisted modes use `accent`. */
  tones?: Partial<Record<M, ModeTone>>;
}

export type ModeTone = 'accent' | 'confirmed' | 'pending';

const DEFAULT_TONES: Partial<Record<Mode, ModeTone>> = {
  eng: 'confirmed',
  product: 'accent',
  dashboard: 'pending',
};

const s = stylex.create({
  group: {
    display: 'inline-flex',
    gap: 2,
    padding: 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.canvas,
  },
  button: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 24,
    paddingInline: 10,
    borderWidth: 0,
    // Inner corner of a radius-sm (4px) group with 2px padding.
    borderRadius: radius.xs,
    backgroundColor: 'transparent',
    cursor: 'pointer',
    fontFamily: fonts.mono,
    fontSize: 12,
    fontWeight: 500,
    lineHeight: 1,
    color: { default: colors.inkMuted, ':hover': colors.ink },
    transitionProperty: 'background-color, color',
    transitionDuration: '120ms',
  },
  pressed: {
    backgroundColor: colors.raised,
    color: colors.ink,
    boxShadow: `inset 0 0 0 1px ${colors.lineStrong}`,
  },
  dot: {
    flexShrink: 0,
    width: 6,
    height: 6,
    borderRadius: '50%',
    backgroundColor: colors.inkFaint,
    transitionProperty: 'background-color',
    transitionDuration: '120ms',
  },
});

const dotTone = stylex.create({
  accent: { backgroundColor: colors.accent },
  confirmed: { backgroundColor: colors.confirmed },
  pending: { backgroundColor: colors.pending },
});

/** Segmented switch between AppMap's modes. */
export function ModeSwitch<M extends string = Mode>({
  value,
  onChange,
  modes = MODES as unknown as readonly M[],
  tones = DEFAULT_TONES as Partial<Record<M, ModeTone>>,
  xstyle,
  className,
  style,
  'aria-label': ariaLabel = 'Mode',
  ...rest
}: ModeSwitchProps<M>) {
  return (
    <div role="group" aria-label={ariaLabel} {...rest} {...sx([s.group, xstyle], className, style)}>
      {modes.map((mode) => {
        const pressed = mode === value;
        const tone: ModeTone = tones[mode] ?? 'accent';
        return (
          <button
            key={mode}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(mode)}
            {...stylex.props(s.button, pressed && s.pressed, shared.focusRing)}
          >
            <span aria-hidden {...stylex.props(s.dot, pressed && dotTone[tone])} />
            {mode}
          </button>
        );
      })}
    </div>
  );
}
