import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';

// The smaller pieces of the app map: the action dot (sheet 4), the technical boxes (sheets 1 and 7), the frames of a
// surface, a zone or an open group (sheets 2 and 8), the lanes of the technical layer, and the pointer (sheet 6).

const s = stylex.create({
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
  box: {
    position: 'absolute',
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    boxSizing: 'border-box',
    paddingBlock: 6,
    paddingInline: 10,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: colors.panel,
    fontFamily: fonts.mono,
    textAlign: 'left',
    cursor: 'pointer',
    transitionProperty: 'opacity',
    transitionDuration: '160ms',
  },
  place: (left: number, top: number, width: number) => ({ left, top, width }),
  boxSelected: { borderColor: colors.accent, boxShadow: `0 0 0 3px ${colors.accentWash}` },
  boxHead: { display: 'flex', alignItems: 'center', gap: space.s2, minWidth: 0 },
  tag: {
    flexShrink: 0,
    paddingInline: 4,
    borderRadius: radius.xs,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.inkMuted,
    color: colors.inkMuted,
    fontSize: 9.5,
    lineHeight: '13px',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
  },
  boxTitle: { fontSize: 12.5, lineHeight: '17px', color: colors.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  boxWhat: { fontSize: 11, lineHeight: '14px', color: colors.inkMuted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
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
  lane: { borderWidth: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.lineStrong, borderRadius: 0 },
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
  /** Double-click opens the group: the modules it runs through and the data they touch. */
  onOpen?: () => void;
  /** The id the map moves when a person drags the dot. */
  drag?: string;
}

/** An action, closed: one dot on its arc. A branch that the server decides leaves from here. */
export function ActionDot({ x, y, lit = true, selected, clock, label, onSelect, onOpen, drag, xstyle, className, style }: ActionDotProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={selected ?? false}
      data-kind="action"
      data-drag={drag}
      data-lit={lit ? 'true' : 'false'}
      onClick={e => {
        e.stopPropagation();
        onSelect?.();
      }}
      onDoubleClick={e => {
        e.stopPropagation();
        onOpen?.();
      }}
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

export type TechBoxTag = 'module' | 'ours' | 'third-party';

export interface TechBoxProps extends StyleProps {
  tag: TechBoxTag;
  title: ReactNode;
  what?: ReactNode;
  x: number;
  y: number;
  width?: number;
  lit?: boolean;
  selected?: boolean;
  label: string;
  onSelect?: () => void;
}

const TAG_TEXT: Record<TechBoxTag, string> = { module: 'module', ours: 'ours', 'third-party': 'third party' };

/** A module, a data source or a third-party service: a small tagged box that shows only in the technical layer. */
export function TechBox({ tag, title, what, x, y, width = 196, lit = true, selected, label, onSelect, xstyle, className, style }: TechBoxProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected ?? false}
      data-kind={tag === 'module' ? 'module' : 'source'}
      data-lit={lit ? 'true' : 'false'}
      onClick={e => {
        e.stopPropagation();
        onSelect?.();
      }}
      {...sx([s.box, s.place(x, y, width), selected && s.boxSelected, !lit && s.dark, shared.focusRing, xstyle], className, style)}
    >
      <span {...stylex.props(s.boxHead)}>
        <span {...stylex.props(s.tag)}>{TAG_TEXT[tag]}</span>
        <span {...stylex.props(s.boxTitle)}>{title}</span>
      </span>
      {what && <span {...stylex.props(s.boxWhat)}>{what}</span>}
    </button>
  );
}

/** surface: a product a person enters. zone: an area of the map. group: an open stack or action, dashed. lane: a band of the technical layer. */
export type MapFrameVariant = 'surface' | 'zone' | 'group' | 'lane';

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
  /** An open group: a double-click on the frame closes it, and so does its close button. */
  onClose?: () => void;
  /** The id the map moves when a person drags the frame. */
  drag?: string;
  /** Draw no close button: the map draws it over its lines (`FrameClose`). A double-click still closes. */
  hideClose?: boolean;
}

/** An outline with a name. A zone is an area, not a group: it does not close. */
export function MapFrame({ variant, label, x, y, width, height, selected, lit = true, onSelect, labelSize, note, onClose, drag, hideClose, xstyle, className, style }: MapFrameProps) {
  const inside = variant === 'surface' || variant === 'zone' || variant === 'lane';
  const labelStyles = [text.label, s.frameLabel, inside && s.frameLabelInside, selected && s.frameLabelSelected, labelSize !== undefined && s.frameLabelSize(labelSize), labelSize !== undefined && variant === 'surface' && s.frameLabelLeft];
  return (
    <div
      data-frame={variant}
      data-selected={selected || undefined}
      data-drag={drag}
      onDoubleClick={
        onClose &&
        (e => {
          e.stopPropagation();
          onClose();
        })
      }
      {...sx([s.frame, s.size(x, y, width, height), variant === 'surface' && s.surface, variant === 'zone' && s.zone, variant === 'group' && s.group, variant === 'lane' && s.lane, (!!onClose || !!drag) && s.frameLive, selected && s.frameSelected, !lit && s.dark, xstyle], className, style)}
    >
      {note && <span {...stylex.props(text.small, s.frameNote)}>{note}</span>}
      {onClose && !hideClose && (
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={e => {
            e.stopPropagation();
            onClose();
          }}
          {...stylex.props(s.frameClose, shared.focusRing)}
        >
          ×
        </button>
      )}
      {onSelect ? (
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            onSelect();
          }}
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

/** The close button of an open group, at the top right of its frame, drawn over the lines of the map. */
export function FrameClose({ x, y, label = 'Close', onClose }: { x: number; y: number; label?: string; onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={e => {
        e.stopPropagation();
        onClose();
      }}
      {...stylex.props(s.frameClose, s.closeAt(x, y), shared.focusRing)}
    >
      ×
    </button>
  );
}
