import * as stylex from '@stylexjs/stylex';
import { useState, type HTMLAttributes, type ReactNode } from 'react';
import { stop } from '../../lib/stop.js';
import { shared } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { DoorIcon, type DoorIconProps } from './DoorIcon.js';

// The places of the app map (docs/design/APP_MAP.md, sheet 1). Kind is shape, never colour alone: a screen is a card
// with a wireframe, an error has an orange frame and the word, a message is an envelope, a third-party page has a
// dashed frame, a CLI is a terminal card. The layout places a node by its top-left corner; the label sits under the card.

/** Height of a card for a given width: the cards keep one shape. */
export const cardHeight = (width: number) => Math.round(width * 0.62);

export type AppMapNodeKind = 'screen' | 'state' | 'message' | 'third-party' | 'cli';
/** What the wireframe in a screen card suggests. It is a hint, not the values of the screen. */
export type Wireframe = 'page' | 'form' | 'list' | 'app';

const s = stylex.create({
  root: {
    position: 'absolute',
    display: 'flex',
    flexDirection: 'column',
    gap: space.s1,
    opacity: 1,
    transitionProperty: 'opacity',
    transitionDuration: '160ms',
  },
  place: (left: number, top: number, width: number) => ({ left, top, width }),
  dark: { opacity: { default: 0.32, ':hover': 0.6 } },
  cardWrap: { position: 'relative' },
  cardWidth: (w: number) => ({ width: w }),
  card: {
    position: 'relative',
    display: 'block',
    boxSizing: 'border-box',
    width: '100%',
    padding: 0,
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: colors.ink,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
    cursor: 'pointer',
    overflow: 'hidden',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: 2,
    outlineColor: colors.focusRing,
    outlineOffset: 3,
  },
  height: (h: number) => ({ height: h }),
  pictureSize: (w: number) => ({ width: w, maxWidth: '100%', cursor: 'default' }),
  error: { borderColor: colors.crit },
  thirdParty: { borderStyle: 'dashed' },
  cli: { backgroundColor: colors.terminal, borderColor: colors.terminal },
  message: { borderRadius: 10 },
  selected: { boxShadow: `0 0 0 5px ${colors.accentWash}`, borderColor: colors.accent },
  deck: {
    position: 'absolute',
    boxSizing: 'border-box',
    borderWidth: 2,
    borderStyle: 'solid',
    borderColor: colors.ink,
    borderRadius: radius.md,
    backgroundColor: colors.panel,
  },
  deckAt: (offset: number, h: number) => ({ left: offset, top: offset, width: '100%', height: h }),
  svg: { display: 'block', width: '100%', height: '100%' },
  // A screenshot fills the card from its top, as the screen starts.
  shot: { display: 'block', width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' },
  door: { position: 'absolute', left: -11, top: -11, zIndex: 1 },
  count: {
    position: 'absolute',
    right: -9,
    top: -9,
    zIndex: 1,
    minWidth: 18,
    height: 18,
    boxSizing: 'border-box',
    paddingInline: 4,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.inkMuted,
    backgroundColor: colors.raised,
    color: colors.ink,
    fontFamily: fonts.mono,
    fontSize: 11,
    lineHeight: '15px',
    fontWeight: 600,
    textAlign: 'center',
  },
  // The details icon takes the corner; the count of states moves beside it.
  countBeside: { right: 16 },
  details: {
    position: 'absolute',
    right: -10,
    top: -10,
    zIndex: 2,
    width: 20,
    height: 20,
    padding: 0,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.inkMuted,
    backgroundColor: colors.panel,
    color: colors.ink,
    fontFamily: 'Georgia, serif',
    fontStyle: 'italic',
    fontWeight: 700,
    fontSize: 12,
    lineHeight: '16px',
    cursor: 'pointer',
  },
  copy: {
    position: 'absolute',
    right: -8,
    top: -8,
    zIndex: 1,
    width: 16,
    height: 16,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderStyle: 'solid',
    borderColor: colors.inkMuted,
    backgroundColor: colors.panel,
    color: colors.inkMuted,
    fontSize: 9,
    lineHeight: '13px',
    textAlign: 'center',
  },
  labelRow: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: space.s2, minWidth: 0 },
  title: {
    fontFamily: fonts.sans,
    fontSize: 13,
    lineHeight: '17px',
    fontWeight: 500,
    color: colors.ink,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  meta: { fontFamily: fonts.mono, fontSize: 11, lineHeight: '14px', color: colors.inkFaint, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  metaError: { color: colors.crit },
  // Wireframe strokes and fills.
  bar: { fill: colors.ink },
  line: { fill: 'none', stroke: colors.lineStrong, strokeWidth: 1 },
  field: { fill: colors.panel, stroke: colors.lineStrong, strokeWidth: 0.8 },
  fieldError: { fill: colors.critWash, stroke: colors.crit, strokeWidth: 0.8 },
  accent: { fill: colors.accent },
  sidebar: { fill: colors.raised },
  rule: { fill: colors.inkMuted },
  flap: { fill: 'none', stroke: colors.inkMuted, strokeWidth: 1 },
  term: { fill: colors.terminalInk },
});

function ScreenWireframe({ wireframe, error }: { wireframe: Wireframe; error?: boolean }) {
  const p = (x: stylex.StyleXStyles) => stylex.props(x);
  const field = error ? s.fieldError : s.field;
  if (wireframe === 'app') {
    return (
      <>
        <rect x={0} y={0} width={20} height={62} {...p(s.sidebar)} />
        {[10, 15, 20].map(y => <rect key={y} x={5} y={y} width={9} height={1.6} rx={0.8} {...p(s.rule)} />)}
        <rect x={5} y={5} width={5} height={1.6} rx={0.8} {...p(s.bar)} />
        <rect x={28} y={9} width={30} height={3.4} rx={1.7} {...p(s.bar)} />
        <rect x={28} y={16} width={18} height={4.4} rx={1.4} {...p(error ? s.fieldError : s.accent)} />
        <rect x={28} y={25} width={60} height={5} rx={1} {...p(s.field)} />
        <rect x={28} y={34} width={60} height={5} rx={1} {...p(s.field)} />
        <rect x={28} y={43} width={60} height={5} rx={1} {...p(s.field)} />
      </>
    );
  }
  if (wireframe === 'form') {
    return (
      <>
        <rect x={33} y={11} width={34} height={3.4} rx={1.7} {...p(s.bar)} />
        <rect x={24} y={19} width={52} height={5.4} rx={1} {...p(s.field)} />
        <rect x={24} y={27} width={52} height={5.4} rx={1} {...p(field)} />
        <rect x={34} y={37} width={32} height={5.4} rx={1.6} {...p(s.accent)} />
        <rect x={38} y={46} width={24} height={1.4} rx={0.7} {...p(s.rule)} />
      </>
    );
  }
  if (wireframe === 'list') {
    return (
      <>
        <rect x={10} y={9} width={32} height={3.4} rx={1.7} {...p(s.bar)} />
        <rect x={74} y={8} width={16} height={5} rx={1.4} {...p(s.accent)} />
        {[19, 28, 37, 46].map(y => <rect key={y} x={10} y={y} width={80} height={6} rx={1} {...p(s.field)} />)}
      </>
    );
  }
  return (
    <>
      <rect x={31} y={14} width={38} height={3.6} rx={1.8} {...p(s.bar)} />
      <rect x={22} y={21} width={56} height={1.2} {...p(s.rule)} />
      {error ? <rect x={24} y={27} width={52} height={5} rx={1} {...p(s.fieldError)} /> : <rect x={34} y={27} width={32} height={6} rx={1.8} {...p(s.accent)} />}
      <rect x={38} y={38} width={24} height={1.4} rx={0.7} {...p(s.rule)} />
    </>
  );
}

/** The wireframe of a screen made for a phone: tall, with a title, rows and the tab bar at the bottom. */
function PhoneWireframe({ wireframe, error }: { wireframe: Wireframe; error?: boolean }) {
  const p = (x: stylex.StyleXStyles) => stylex.props(x);
  if (wireframe === 'form') {
    return (
      <>
        <rect x={9} y={30} width={28} height={3.4} rx={1.7} {...p(s.bar)} />
        <rect x={6} y={40} width={34} height={6} rx={1} {...p(s.field)} />
        <rect x={6} y={50} width={34} height={6} rx={1} {...p(error ? s.fieldError : s.field)} />
        <rect x={6} y={62} width={34} height={6} rx={1.8} {...p(s.accent)} />
      </>
    );
  }
  return (
    <>
      <rect x={5} y={9} width={20} height={4} rx={2} {...p(s.bar)} />
      <rect x={5} y={18} width={36} height={14} rx={2} {...p(error ? s.fieldError : s.accent)} />
      {[38, 47, 56, 65].map(y => <rect key={y} x={5} y={y} width={36} height={6} rx={1} {...p(s.field)} />)}
      <rect x={13} y={88} width={20} height={5} rx={2.5} {...p(s.sidebar)} />
    </>
  );
}

function Envelope() {
  return (
    <>
      <path d="M0 0 L50 24 L100 0" {...stylex.props(s.flap)} />
      <rect x={34} y={44} width={32} height={2} rx={1} {...stylex.props(s.bar)} />
      <rect x={28} y={47.5} width={44} height={0.9} {...stylex.props(s.rule)} />
      <rect x={36} y={50} width={28} height={4.4} rx={1.4} {...stylex.props(s.accent)} />
    </>
  );
}

function Terminal() {
  return (
    <>
      {[[10, 34], [15, 26], [20, 52], [25, 40]].map(([y, w]) => (
        <rect key={y} x={10} y={y} width={w} height={1.8} rx={0.9} {...stylex.props(s.term)} />
      ))}
    </>
  );
}

export interface AppMapNodeProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'onSelect' | 'className' | 'style'>, StyleProps {
  /** A state draws as a screen; it has no door and no address. */
  kind: AppMapNodeKind;
  title: ReactNode;
  /** The address, or "no address", "outside the app", "third party". */
  meta?: ReactNode;
  error?: boolean;
  wireframe?: Wireframe;
  /** The address of a screenshot of the place. The card shows it instead of the wireframe. */
  picture?: string;
  x: number;
  y: number;
  /** Width of the card. Default 128. */
  width?: number;
  /** Width and height of the card when it is not wide, for a screen made for a phone (D-71). The name under it keeps `width`. */
  card?: { w: number; h: number };
  /** Lit or dark: the lantern lights the selection and its one hop. */
  lit?: boolean;
  selected?: boolean;
  /** The door of the node. A state has none. */
  door?: Pick<DoorIconProps, 'locked' | 'main' | 'singleUse' | 'clock'> | null;
  /** A closed stack: how many states the screen has. The deck shows behind it. */
  stack?: number;
  /** A copy of a node in no zone, drawn again at the edge of a zone. */
  copy?: boolean;
  /** Under the card, on the line of the name: the pointer. */
  pointer?: ReactNode;
  /** Plain words for screen readers: "Screen Billing, locked". */
  label: string;
  onSelect?: () => void;
  /** Double-click: open the stack, or the details of a screen with no states. */
  onOpen?: () => void;
  /** The details icon of a selected node. */
  onDetails?: () => void;
}

/** One place on the app map: the card, its door, its stack, and its name and address under it. */
export function AppMapNode({
  kind,
  title,
  meta,
  error,
  wireframe = 'page',
  picture,
  x,
  y,
  width = 128,
  card,
  lit = true,
  selected,
  door,
  stack,
  copy,
  pointer,
  label,
  onSelect,
  onOpen,
  onDetails,
  xstyle,
  className,
  style,
  ...rest
}: AppMapNodeProps) {
  const h = card?.h ?? cardHeight(width);
  const deck = stack && stack > 1 ? Math.min(stack - 1, 2) : 0;
  const open = stop(onOpen);
  // A screenshot that does not load gives the card its wireframe back.
  const [broken, setBroken] = useState<string>();
  return (
    <div
      {...rest}
      data-kind={kind}
      data-lit={lit ? 'true' : 'false'}
      data-selected={selected || undefined}
      data-error={error || undefined}
      {...sx([s.root, s.place(x, y, width), !lit && s.dark, xstyle], className, style)}
    >
      <div {...stylex.props(s.cardWrap, s.height(h + deck * 5), card && s.cardWidth(card.w))}>
        {[...Array(deck)].map((_, i) => (
          <span key={i} aria-hidden {...stylex.props(s.deck, s.deckAt((deck - i) * 5, h))} />
        ))}
        <button
          type="button"
          aria-label={label}
          aria-pressed={selected ?? false}
          onClick={stop(onSelect)}
          onDoubleClick={open}
          onKeyDown={e => e.key === 'Enter' && e.shiftKey && open(e)}
          {...stylex.props(
            s.card,
            s.height(h),
            error && s.error,
            kind === 'third-party' && s.thirdParty,
            kind === 'cli' && s.cli,
            kind === 'message' && s.message,
            selected && s.selected,
          )}
        >
          {picture && picture !== broken ? (
            <img src={picture} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(picture)} {...stylex.props(s.shot)} />
          ) : (
            card && card.h > card.w ? (
              <svg viewBox="0 0 46 100" preserveAspectRatio="none" aria-hidden {...stylex.props(s.svg)}>
                <PhoneWireframe wireframe={wireframe} error={error} />
              </svg>
            ) : (
              <svg viewBox="0 0 100 62" preserveAspectRatio="none" aria-hidden {...stylex.props(s.svg)}>
                {kind === 'message' ? <Envelope /> : kind === 'cli' ? <Terminal /> : <ScreenWireframe wireframe={kind === 'third-party' ? 'form' : wireframe} error={error} />}
              </svg>
            )
          )}
        </button>
        {door && (
          <span {...stylex.props(s.door)}>
            <DoorIcon {...door} />
          </span>
        )}
        {stack && stack > 1 ? (
          <span aria-label={`${stack} states`} {...stylex.props(s.count, selected && onDetails && s.countBeside)}>{stack}</span>
        ) : copy && !(selected && onDetails) ? (
          <span aria-label="a copy" title="The same node, drawn again" {...stylex.props(s.copy)}>⧉</span>
        ) : null}
        {selected && onDetails && (
          <button
            type="button"
            aria-label="Details"
            onClick={stop(onDetails)}
            {...stylex.props(s.details, shared.focusRing)}
          >
            i
          </button>
        )}
      </div>
      <span {...stylex.props(s.labelRow)}>
        <span {...stylex.props(s.title)}>
          {kind === 'message' ? '✉ ' : ''}
          {title}
        </span>
        {pointer}
      </span>
      {(meta || error) && <span {...stylex.props(s.meta, error && s.metaError)}>{error && !meta ? 'error' : meta}</span>}
    </div>
  );
}

/** A place drawn large, as its card shows it: what the details show when the place has no screenshot yet. */
export function PlacePicture({ kind, wireframe = 'page', error, width = 480 }: { kind: AppMapNodeKind; wireframe?: Wireframe; error?: boolean; width?: number }) {
  return (
    <div
      aria-hidden
      {...stylex.props(s.card, s.height(cardHeight(width)), s.pictureSize(width), error && s.error, kind === 'third-party' && s.thirdParty, kind === 'cli' && s.cli, kind === 'message' && s.message)}
    >
      <svg viewBox="0 0 100 62" preserveAspectRatio="none" {...stylex.props(s.svg)}>
        {kind === 'message' ? <Envelope /> : kind === 'cli' ? <Terminal /> : <ScreenWireframe wireframe={kind === 'third-party' ? 'form' : wireframe} error={error} />}
      </svg>
    </div>
  );
}
