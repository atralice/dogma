import * as stylex from '@stylexjs/stylex';
import type { StyleProps } from '../../lib/sx.js';
import { sx } from '../../lib/sx.js';
import { colors } from '../../tokens/tokens.stylex.js';

const s = stylex.create({
  root: { display: 'block', flexShrink: 0, overflow: 'visible' },
  ring: { fill: colors.panel, stroke: colors.inkMuted, strokeWidth: 1.5 },
  ringMain: { fill: colors.accent, stroke: colors.accent },
  dashed: { strokeDasharray: '3 2.4' },
  ringDashedMain: { fill: colors.accent, stroke: colors.accent },
  outer: { fill: 'none', stroke: colors.accent, strokeWidth: 1.5, strokeDasharray: '3 2.4' },
  arch: { fill: 'none', stroke: colors.ink, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
  archFilled: { fill: colors.ink, stroke: colors.ink },
  archMain: { stroke: colors.onAccent },
  archMainFilled: { fill: colors.onAccent, stroke: colors.onAccent },
  keyhole: { fill: colors.panel },
  keyholeMain: { fill: colors.accent },
  clock: { fill: 'none', stroke: colors.ink, strokeWidth: 1.6, strokeLinecap: 'round' },
});

export interface DoorIconProps extends StyleProps {
  /** Roles on the node: only those roles go in. A filled arch with a keyhole. */
  locked?: boolean;
  /** An entry the product wants: the accent colour. */
  main?: boolean;
  /** A link that works once: a dashed ring. It goes with any of the others. */
  singleUse?: boolean;
  /** A door that time opens, for an action that no person starts. */
  clock?: boolean;
  size?: number;
  /** Read by screen readers. Default: the state of the door in words. */
  label?: string;
}

/** The state of a door in words: "main door, locked, single use". */
export function doorLabel({ locked, main, singleUse, clock }: Pick<DoorIconProps, 'locked' | 'main' | 'singleUse' | 'clock'>): string {
  if (clock) return 'clock door';
  return [main ? 'main door' : 'door', locked ? 'locked' : 'open', singleUse && 'single use'].filter(Boolean).join(', ');
}

/**
 * One icon for the state of a door: the glyph is open (an empty arch) or locked (a filled arch with a keyhole), the
 * accent colour marks a main door, and a dashed ring marks single use. A clock door has a clock.
 */
export function DoorIcon({ locked, main, singleUse, clock, size = 22, label, xstyle, className, style }: DoorIconProps) {
  const a = { main, locked };
  return (
    <svg
      viewBox="-12 -12 24 24"
      width={size}
      height={size}
      role="img"
      aria-label={label ?? doorLabel({ locked, main, singleUse, clock })}
      data-door={clock ? 'clock' : locked ? 'locked' : 'open'}
      data-main={main || undefined}
      data-single-use={singleUse || undefined}
      {...sx([s.root, xstyle], className, style)}
    >
      {singleUse && main && <circle r={11} {...stylex.props(s.outer)} />}
      <circle r={singleUse && main ? 8.6 : 10.2} {...stylex.props(s.ring, main && s.ringMain, singleUse && !main && s.dashed)} />
      {clock ? (
        <g {...stylex.props(s.clock)}>
          <circle r={5.2} />
          <path d="M0 -3 V0 L2.2 1.6" />
        </g>
      ) : (
        <>
          <path
            d="M-4.4 5 V-0.6 A4.4 4.4 0 0 1 4.4 -0.6 V5 Z"
            {...stylex.props(s.arch, a.main && s.archMain, a.locked && (a.main ? s.archMainFilled : s.archFilled))}
          />
          {a.locked && <path d="M0 -0.6 a1.2 1.2 0 1 1 -0.01 0 Z M-0.55 0.2 h1.1 l0.35 2.8 h-1.8 Z" {...stylex.props(s.keyhole, a.main && s.keyholeMain)} />}
          {!a.locked && <path d="M-5.6 5 H5.6" {...stylex.props(s.arch, a.main && s.archMain)} />}
        </>
      )}
    </svg>
  );
}
