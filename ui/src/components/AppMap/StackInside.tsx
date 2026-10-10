import * as stylex from '@stylexjs/stylex';
import { useEffect } from 'react';
import { shared } from '../../lib/styles.js';
import { colors, radius, shadows, space } from '../../tokens/tokens.stylex.js';
import { MapCanvas } from '../Map/Map.js';
import { Text } from '../Text/Text.js';
import { AppMapNode } from './AppMapNode.js';
import { arcPoints } from './geometry.js';
import { ArcLabel, MapArcs, arcWidth, pointAlong, type MapArc } from './MapArcs.js';
import { ActionDot } from './MapPieces.js';
import { CARD_H, CARD_W, LABEL_H, ROW, type AppMapView, type Box } from './model.js';

// The inside of a stack, on top of the map: the screen, its states, and the actions between them (sheet 2). A person
// looks at it and picks the state the card stands for on the map. The map keeps its shape under it.

const s = stylex.create({
  backdrop: { position: 'absolute', inset: 0, zIndex: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: space.s6, backgroundColor: 'rgb(0 0 0 / 0.35)' },
  panel: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: space.s3,
    maxWidth: '100%',
    maxHeight: '100%',
    overflow: 'auto',
    padding: space.s4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.inkFaint,
    backgroundColor: colors.canvas,
    boxShadow: shadows.overlay,
  },
  head: { display: 'flex', alignItems: 'baseline', gap: space.s3, paddingRight: 32 },
  close: {
    position: 'absolute',
    right: 10,
    top: 10,
    width: 26,
    height: 26,
    padding: 0,
    borderRadius: radius.full,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.lineStrong,
    backgroundColor: { default: colors.panel, ':hover': colors.raised },
    color: colors.ink,
    fontSize: 16,
    lineHeight: '22px',
    cursor: 'pointer',
  },
  exits: { position: 'absolute', display: 'flex', flexDirection: 'column', gap: 2, width: 200 },
  at: (left: number, top: number) => ({ left, top }),
});

const PAD = 24;

export interface StackInsideProps {
  view: AppMapView;
  /** The stacked screen. */
  screen: string;
  /** The state the card stands for now. */
  face: string;
  onPick: (state: string) => void;
  onClose: () => void;
}

/** The inside of a stack: pick a state, and the card on the map shows it with its arcs. */
export function StackInside({ view, screen, face, onPick, onClose }: StackInsideProps) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const byId = new Map(view.nodes.map((n) => [n.id, n]));
  const n = byId.get(screen)!;
  const members = new Set([screen, ...n.states]);
  // The actions between the screen and its states: they lead into a state and come from the stack.
  const dots = [...new Set(view.arcs.filter((a) => a.from && members.has(a.from) && byId.get(a.to)?.kind === 'action').map((a) => a.to))].filter((d) =>
    view.arcs.some((a) => a.from === d && members.has(a.to)),
  );
  const boxes = new Map<string, Box>();
  boxes.set(screen, { x: PAD, y: PAD, w: CARD_W, h: CARD_H, shape: 'card' });
  dots.forEach((d, i) => boxes.set(d, { x: PAD + CARD_W + 170, y: PAD + CARD_H / 2 + i * 40, w: 0, h: 0, shape: 'dot' }));
  const sx = PAD + CARD_W + (dots.length ? 170 + 90 : 140);
  n.states.forEach((id, i) => boxes.set(id, { x: sx, y: PAD + i * ROW, w: CARD_W, h: CARD_H, shape: 'card' }));
  const inner = view.arcs.filter((a) => a.from && boxes.has(a.from) && boxes.has(a.to) && a.from !== a.to);
  const exits = (id: string) => view.arcs.filter((a) => a.from === id && a.name && !boxes.has(a.to)).map((a) => ({ name: a.name!, to: byId.get(a.to)?.title ?? a.to }));
  const lines: MapArc[] = inner.map((a) => ({
    id: a.id,
    points: arcPoints(boxes.get(a.from!)!, boxes.get(a.to)!),
    width: arcWidth(a.weight),
    tone: a.error ? 'crit' : 'ink',
    dash: a.error ? 'dashed' : a.kind === 'side-effect' ? 'dotted' : 'solid',
    arrow: byId.get(a.to)?.kind !== 'action',
  }));
  const rows = Math.max(1, n.states.length);
  const width = sx + CARD_W + 220 + PAD;
  const height = PAD * 2 + Math.max((rows - 1) * ROW + CARD_H + LABEL_H + 8, CARD_H + LABEL_H + 20 * exits(screen).length + 12);
  const card = (id: string) => {
    const m = byId.get(id)!;
    const b = boxes.get(id)!;
    const isState = id !== screen;
    return (
      <AppMapNode
        key={id}
        kind={isState ? 'state' : 'screen'}
        title={m.title}
        meta={isState ? (m.error ? 'state · error' : 'state · no address') : m.address}
        error={m.error}
        wireframe={byId.get(screen)?.wireframe}
        x={b.x}
        y={b.y}
        width={CARD_W}
        selected={face === id}
        label={`${isState ? 'State' : 'Screen'} ${m.title}${face === id ? ', on the map' : ''}`}
        onSelect={() => onPick(id)}
      />
    );
  };
  return (
    <div {...stylex.props(s.backdrop)} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section role="dialog" aria-label={`Inside ${n.title}`} {...stylex.props(s.panel)}>
        <div {...stylex.props(s.head)}>
          <Text variant="label" as="span">
            {n.title} · {n.states.length + 1} states
          </Text>
          <Text variant="small" tone="muted" as="span">
            Pick the state the map shows: its card takes its arcs.
          </Text>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} {...stylex.props(s.close, shared.focusRing)}>
          ×
        </button>
        <MapCanvas width={width} height={height}>
          <MapArcs width={width} height={height} arcs={lines} />
          {inner
            .filter((a) => a.name)
            .map((a) => {
              const at = pointAlong(arcPoints(boxes.get(a.from!)!, boxes.get(a.to)!), 0.4);
              return <ArcLabel key={a.id} name={a.name} control={a.control} x={at.x} y={at.y} error={a.error} label={a.name!} />;
            })}
          {card(screen)}
          {n.states.map(card)}
          {dots.map((d) => (
            <ActionDot key={d} x={boxes.get(d)!.x} y={boxes.get(d)!.y} label={`Action ${byId.get(d)?.title ?? d}`} />
          ))}
          {[screen, ...n.states].map((id) => {
            const out = exits(id);
            const b = boxes.get(id)!;
            if (!out.length) return null;
            return (
              <div key={`exits:${id}`} {...stylex.props(s.exits, id === screen ? s.at(b.x, b.y + CARD_H + LABEL_H + 4) : s.at(b.x + CARD_W + 24, b.y + 8))}>
                {out.map((x) => (
                  <Text key={x.name + x.to} variant="small" tone="muted" as="span">
                    {x.name} → {x.to}
                  </Text>
                ))}
              </div>
            );
          })}
        </MapCanvas>
      </section>
    </div>
  );
}
