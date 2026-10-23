import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { stop } from '../../lib/stop.js';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius } from '../../tokens/tokens.stylex.js';

// The smaller pieces of the app map: the action dot (sheet 4), the frames of a surface, a zone or an open group
// (sheets 2 and 8), the pointer (sheet 6), and the tiles of the map far out.

const s = stylex.create({
  // Sizes in em: the map passes the size of the name, so a tile reads the same at any zoom.
  tile: {
    position: 'absolute',
    display: 'inline-flex',
    alignItems: 'baseline',
    gap: '0.6em',
    boxSizing: 'border-box',
    paddingBlock: '0.45em',
    paddingInline: '0.8em',
    borderRadius: '0.55em',
    borderWidth: '0.09em',
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.raised,
    color: colors.ink,
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    pointerEvents: 'auto',
    cursor: 'pointer',
    transitionProperty: 'opacity, border-color',
    transitionDuration: '160ms',
  },
  tileFlow: { position: 'relative', flexShrink: 0 },
  tileZone: { fontFamily: fonts.mono, fontWeight: 500, letterSpacing: '0.06em', textTransform: 'uppercase' },
  tilePlace: { fontFamily: fonts.sans, fontWeight: 500, backgroundColor: colors.panel, borderColor: colors.lineStrong },
  tileError: { borderColor: colors.crit },
  tileCount: { borderRadius: '1em', paddingBlock: '0.15em', paddingInline: '0.6em', fontFamily: fonts.mono, color: colors.inkMuted, backgroundColor: colors.canvas, transform: 'translate(-50%, -50%)', cursor: 'default' },
  tileSelected: { borderColor: colors.accent, boxShadow: `0 0 0 0.25em ${colors.accentWash}` },
  tileNumber: { color: colors.inkFaint, fontVariantNumeric: 'tabular-nums' },
  tileSize: (size: number, maxWidth: number) => ({ fontSize: size, lineHeight: 1.25, maxWidth }),
  dot: {
    position: 'absolute',
    transform: 'translate(-50%, -50%)',
    boxSizing: 'border-box',
    width: 15,
    height: 15,
    padding: 0,
    borderRadius: radius.full,
    borderWidth: 2.2,
    borderStyle: 'solid',
    borderColor: colors.ink,
    backgroundColor: colors.canvas,
    cursor: 'pointer',
    transitionProperty: 'opacity',
    transitionDuration: '160ms',
  },
  at: (left: number, top: number) => ({ left, top }),
  dotSelected: { borderColor: colors.accent, boxShadow: `0 0 0 4px ${colors.accentWash}` },
  dotClock: { borderStyle: 'dashed' },
  dark: { opacity: 0.25 },
  frame: {
    position: 'absolute',
    boxSizing: 'border-box',
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    pointerEvents: 'none',
  },
  size: (left: number, top: number, width: number, height: number) => ({ left, top, width, height }),
  surface: { backgroundColor: colors.canvas, borderColor: colors.inkFaint, borderRadius: 14 },
  zone: { backgroundColor: colors.raised, borderColor: colors.line },
  group: { borderStyle: 'dashed', borderColor: colors.inkFaint, backgroundColor: colors.canvas },
  frameSelected: { borderColor: colors.accent, boxShadow: `0 0 0 4px ${colors.accentWash}` },
  frameLabel: {
    position: 'absolute',
    left: 14,
    top: -9,
    paddingInline: 6,
    backgroundColor: colors.canvas,
    whiteSpace: 'nowrap',
  },
  frameLabelInside: { top: 10, backgroundColor: 'transparent' },
  frameLabelSelected: { color: colors.accent },
  frameLive: { pointerEvents: 'auto', cursor: 'grab' },
  closeAt: (left: number, top: number) => ({ left, top, right: 'auto' }),
  frameNote: { position: 'absolute', left: 16, right: 16, top: 38, color: colors.inkMuted },
  // Over the lines of the map: an arc that bows over a frame must not cover its close button.
  frameClose: {
    position: 'absolute',
    zIndex: 4,
    right: 8,
    top: -11,
    width: 22,
    height: 22,
    padding: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: { default: colors.panel, ':hover': colors.raised },
    color: colors.ink,
    fontSize: 15,
    lineHeight: '19px',
    cursor: 'pointer',
  },
  frameLabelSize: (size: number) => ({ fontSize: size, lineHeight: `${Math.round(size * 1.3)}px`, top: size * 0.8 }),
  // A surface far out: its name stands to the left of the band, where it covers no place.
  frameLabelLeft: { left: 'auto', right: 'calc(100% + 0.8em)', top: 0, paddingInline: 0, textAlign: 'right' },
  frameButton: { pointerEvents: 'auto', cursor: 'pointer', borderWidth: 0, padding: 0, textAlign: 'left' },
  pointer: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
    paddingInline: 7,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    color: colors.inkMuted,
    fontFamily: fonts.mono,
    fontSize: 10.5,
    lineHeight: '16px',
  },
  pointerBare: { borderWidth: 0, paddingInline: 0, backgroundColor: 'transparent' },
  pointerDot: { width: 7, height: 7, borderRadius: radius.full, backgroundColor: colors.accent },
});

export interface ActionDotProps extends StyleProps {
  /** The centre of the dot, on the line of its arc. */
  x: number;
  y: number;
  lit?: boolean;
  selected?: boolean;
  /** A clock door leads to it: no person starts it. */
  clock?: boolean;
  /** Plain words: "Action Log in". */
  label: string;
  onSelect?: () => void;
  /** Double-click opens the action in place: a box that says what it does. */
  onOpen?: () => void;
}

/** An action, closed: one dot on its arc. A branch that the server decides leaves from here. */
export function ActionDot({ x, y, lit = true, selected, clock, label, onSelect, onOpen, xstyle, className, style }: ActionDotProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={selected ?? false}
      data-kind="action"
      data-lit={lit ? 'true' : 'false'}
      onClick={stop(onSelect)}
      onDoubleClick={stop(onOpen)}
      onKeyDown={e => {
        if (e.key === 'Enter' && e.shiftKey) {
          e.stopPropagation();
          onOpen?.();
        }
      }}
      {...sx([s.dot, s.at(x, y), clock && s.dotClock, selected && s.dotSelected, !lit && s.dark, shared.focusRing, xstyle], className, style)}
    />
  );
}

/** surface: a product a person enters. zone: an area of the map. group: an open stack or action, dashed. */
export type MapFrameVariant = 'surface' | 'zone' | 'group';

export interface MapFrameProps extends StyleProps {
  variant: MapFrameVariant;
  label: ReactNode;
  x: number;
  y: number;
  width: number;
  height: number;
  selected?: boolean;
  lit?: boolean;
  /** Makes the label a button: select the surface or the zone. */
  onSelect?: () => void;
  /** The size of the name, in px of the map: far out, the map passes a larger one so the name stays readable. */
  labelSize?: number;
  /** A line inside the frame, such as what an empty group says. */
  note?: ReactNode;
  /** An open group: a double-click on the frame closes it. The map draws its close button over its lines (`FrameClose`). */
  onClose?: () => void;
}

/** An outline with a name. A zone is an area, not a group: it does not close. */
export function MapFrame({ variant, label, x, y, width, height, selected, lit = true, onSelect, labelSize, note, onClose, xstyle, className, style }: MapFrameProps) {
  const inside = variant === 'surface' || variant === 'zone';
  const labelStyles = [text.label, s.frameLabel, inside && s.frameLabelInside, selected && s.frameLabelSelected, labelSize !== undefined && s.frameLabelSize(labelSize), labelSize !== undefined && variant === 'surface' && s.frameLabelLeft];
  return (
    <div
      data-frame={variant}
      data-selected={selected || undefined}
      onDoubleClick={onClose && stop(onClose)}
      {...sx([s.frame, s.size(x, y, width, height), variant === 'surface' && s.surface, variant === 'zone' && s.zone, variant === 'group' && s.group, !!onClose && s.frameLive, selected && s.frameSelected, !lit && s.dark, xstyle], className, style)}
    >
      {note && <span {...stylex.props(text.small, s.frameNote)}>{note}</span>}
      {onSelect ? (
        <button
          type="button"
          onClick={stop(onSelect)}
          {...stylex.props(...labelStyles, s.frameButton, shared.focusRing)}
        >
          {label}
        </button>
      ) : (
        <span {...stylex.props(...labelStyles)}>{label}</span>
      )}
    </div>
  );
}

/** Where the person is: a small dot with the role, under the screen on the line of its name. */
export function MapPointer({ role }: { role: ReactNode }) {
  // A map with no roles: the pointer is the dot alone.
  return (
    <span data-pointer {...stylex.props(s.pointer, !role && s.pointerBare)}>
      <span aria-hidden {...stylex.props(s.pointerDot)} />
      {role}
    </span>
  );
}

export interface MapTileProps {
  /** zone: an area of the map, with how many places it holds. place: a place in no zone. count: the ways a line holds. */
  variant: 'zone' | 'place' | 'count';
  label: string;
  /** How many places the zone holds, or how many ways the line does. */
  count?: number;
  /** For a count: the centre. With none, the tile flows in its row. */
  x?: number;
  y?: number;
  /** The size of the name, in px of the map. */
  size: number;
  /** The widest the tile may be, in px of the map: a longer name ends with an ellipsis. */
  maxWidth?: number;
  lit?: boolean;
  selected?: boolean;
  error?: boolean;
  onSelect?: () => void;
  'data-node'?: string;
}

/** Far out, a zone or a place is a tile with its name: the map passes a size, so the name reads at any zoom. */
export function MapTile({ variant, label, count, x, y, size, maxWidth = 10000, lit = true, selected, error, onSelect, 'data-node': dataNode }: MapTileProps) {
  const look = [s.tile, x === undefined ? s.tileFlow : s.at(x, y ?? 0), s.tileSize(size, maxWidth), variant === 'zone' && s.tileZone, variant === 'place' && s.tilePlace, variant === 'count' && s.tileCount, error && s.tileError, selected && s.tileSelected, !lit && s.dark];
  if (variant === 'count') return <span data-tile="count" title={label} {...stylex.props(...look)}>{count}</span>;
  return (
    <button type="button" data-tile={variant} data-node={dataNode} data-lit={lit} aria-pressed={selected} title={label} onClick={onSelect && stop(onSelect)} {...stylex.props(...look, shared.focusRing)}>
      {label}
      {count !== undefined && <span {...stylex.props(s.tileNumber)}>{count}</span>}
    </button>
  );
}

/** The close button of an open group, at the top right of its frame, drawn over the lines of the map. */
export function FrameClose({ x, y, label = 'Close', onClose }: { x: number; y: number; label?: string; onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={stop(onClose)}
      {...stylex.props(s.frameClose, s.closeAt(x, y), shared.focusRing)}
    >
      ×
    </button>
  );
}
