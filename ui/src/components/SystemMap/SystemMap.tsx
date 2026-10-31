import * as stylex from '@stylexjs/stylex';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { shared, text } from '../../lib/styles.js';
import { sx, type StyleProps } from '../../lib/sx.js';
import { colors, fonts, radius, space } from '../../tokens/tokens.stylex.js';
import { BOX_W, systemArcPoints as arcPoints, layoutSystem, neighboursOf, reachOf, type SystemArcKind, type SystemData, type SystemNodeKind } from './systemLayout.js';

// The System page (D-68): what the apps of a repo run on. The apps on the left, the modules they use in the columns
// after them, the data sources and services on the right. A box that the pointer is on, or that is picked, lights its
// lines; its panel says what it reaches through the modules it uses. Modules show by title only (D-69).

const PAD = 48;
const HEAD = 40;

const KIND_LABEL: Record<SystemNodeKind, string> = { app: 'App', module: 'Module', data: 'Data', service: 'Service' };
const VERB: Record<SystemArcKind, string> = { uses: 'uses', reads: 'reads', writes: 'writes', 'reads-writes': 'reads and writes', calls: 'calls' };

const s = stylex.create({
  root: { position: 'relative', display: 'flex', minHeight: 0, backgroundColor: colors.canvas, color: colors.ink, fontFamily: fonts.sans },
  height: (h: number | string) => ({ height: h }),
  main: { flex: '1 1 0', minWidth: 0, display: 'flex', flexDirection: 'column' },
  bar: { display: 'flex', alignItems: 'center', gap: space.s4, flexWrap: 'wrap', paddingBlock: space.s3, paddingInline: space.s6, borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: colors.line },
  repo: { fontFamily: fonts.mono, fontSize: 12.5, color: colors.inkMuted },
  hint: { fontSize: 12.5, color: colors.inkFaint },
  legend: { display: 'flex', alignItems: 'center', gap: space.s3, marginLeft: 'auto', fontSize: 12, color: colors.inkFaint },
  swatch: { display: 'inline-block', width: 22, height: 0, borderTopWidth: 1.5, borderTopStyle: 'solid', borderTopColor: colors.lineStrong, verticalAlign: 'middle', marginRight: 6 },
  swatchDashed: { borderTopStyle: 'dashed' },
  scroll: { flex: '1 1 0', minHeight: 0, overflow: 'auto' },
  stage: (w: number, h: number) => ({ position: 'relative', width: w, height: h, marginLeft: 'auto', marginRight: 'auto' }),
  // The room of the panel, on the right of the page.
  stageRoom: { paddingRight: 320, minWidth: 'fit-content' },
  colTitle: (x: number, w: number) => ({ position: 'absolute', left: x, top: 48, width: w, fontFamily: fonts.mono, fontSize: 10.5, lineHeight: '14px', fontWeight: 500, letterSpacing: '0.08em', color: colors.inkFaint }),
  svg: { position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' },
  arc: { fill: 'none', stroke: colors.lineStrong, strokeWidth: 1.25, transition: 'opacity 120ms, stroke 120ms' },
  arcCalls: { strokeDasharray: '5 4' },
  arcLit: { stroke: colors.accent, strokeWidth: 1.75 },
  arcDim: { opacity: 0.12 },
  head: { fill: colors.lineStrong, transition: 'opacity 120ms' },
  headLit: { fill: colors.accent },
  verb: { fontFamily: fonts.mono, fontSize: 10.5, fill: colors.inkMuted, paintOrder: 'stroke', stroke: colors.canvas, strokeWidth: 4 },
  box: {
    position: 'absolute',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center',
    gap: 2,
    paddingInline: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: colors.line,
    backgroundColor: colors.panel,
    color: colors.ink,
    font: 'inherit',
    textAlign: 'left',
    cursor: 'pointer',
    transition: 'opacity 120ms, border-color 120ms',
    ':hover': { borderColor: colors.controlBorder },
  },
  at: (x: number, y: number, w: number, h: number) => ({ left: x, top: y, width: w, height: h }),
  app: { backgroundColor: colors.raised, borderColor: colors.lineStrong },
  data: { borderColor: colors.controlBorder },
  service: { borderStyle: 'dashed', borderColor: colors.controlBorder },
  boxDim: { opacity: 0.35 },
  boxPicked: { borderColor: colors.accent, backgroundColor: colors.accentWash },
  title: { fontSize: 13, lineHeight: '17px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  titleApp: { fontWeight: 600 },
  kind: { fontFamily: fonts.mono, fontSize: 10.5, lineHeight: '14px', letterSpacing: '0.06em', color: colors.inkFaint, textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
  // It floats over the right of the page, as the panel of the map does: opening it moves no box.
  panel: { position: 'absolute', top: 0, right: 0, bottom: 0, zIndex: 2, width: 320, boxShadow: '-12px 0 32px rgba(0,0,0,0.12)', display: 'flex', flexDirection: 'column', gap: space.s4, padding: space.s6, overflow: 'auto', borderLeftWidth: 1, borderLeftStyle: 'solid', borderLeftColor: colors.line, backgroundColor: colors.panel },
  panelHead: { display: 'flex', alignItems: 'flex-start', gap: space.s2 },
  close: { marginLeft: 'auto', paddingInline: 8, height: 28, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'solid', borderColor: colors.controlBorder, backgroundColor: 'transparent', color: colors.ink, font: 'inherit', cursor: 'pointer' },
  what: { fontSize: 13, lineHeight: '19px', color: colors.inkMuted, whiteSpace: 'pre-line' },
  section: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontFamily: fonts.mono, fontSize: 10.5, lineHeight: '14px', fontWeight: 500, letterSpacing: '0.08em', color: colors.inkFaint },
  links: { display: 'flex', flexDirection: 'column', margin: 0, padding: 0, listStyle: 'none', borderTopWidth: 1, borderTopStyle: 'solid', borderTopColor: colors.line },
  link: { display: 'flex', alignItems: 'baseline', gap: space.s2, width: '100%', paddingBlock: 7, paddingInline: 0, borderWidth: 0, borderBottomWidth: 1, borderBottomStyle: 'solid', borderBottomColor: colors.line, backgroundColor: 'transparent', color: colors.ink, font: 'inherit', fontSize: 13, textAlign: 'left', cursor: 'pointer', ':hover': { color: colors.accent } },
  linkVerb: { fontFamily: fonts.mono, fontSize: 11, color: colors.inkFaint, minWidth: 64 },
  empty: { padding: space.s8, color: colors.inkMuted, fontSize: 14, lineHeight: '21px', maxWidth: 560 },
});

export interface SystemMapProps extends StyleProps {
  /** `systemMap(map)` from @appmap/core. */
  system: SystemData;
  /** The repo, as `owner/name`: the page says whose system it is. */
  repo?: string;
  height?: number | string;
}

export function SystemMap({ system, repo, height, xstyle, className, style }: SystemMapProps) {
  // The columns spread to the width of the window, between a narrow and a wide gap: the page fits when it can.
  const scroller = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(1200);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRoom(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const columnCount = useMemo(() => layoutSystem(system).cols.length, [system]);
  // The room of the panel stays free on the right, so opening it covers no box and moves none.
  const gap = Math.max(56, Math.min(160, (room - 320 - PAD * 2 - columnCount * BOX_W) / Math.max(1, columnCount - 1)));
  const layout = useMemo(() => layoutSystem(system, gap), [system, gap]);
  const byId = useMemo(() => new Map(system.nodes.map((n) => [n.id, n])), [system]);
  const [picked, setPicked] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const hot = hover ?? picked;
  // Lit boxes: the box, its neighbours, and the data and services it reaches.
  const chain = useMemo(() => (hot ? new Set([...neighboursOf(system, hot), ...reachOf(system, hot)]) : null), [system, hot]);
  const kindOf = useMemo(() => new Map(system.nodes.map((n) => [n.id, n.kind])), [system]);
  const node = picked ? byId.get(picked) : undefined;

  if (!system.nodes.some((n) => n.kind !== 'app')) {
    return (
      <section aria-label="System" {...sx([s.root, height !== undefined && s.height(height), xstyle], className, style)}>
        <p {...stylex.props(s.empty)}>This map has no modules and no data sources yet. An agent adds them to .map/modules/ and .map/sources/ when it reads the code.</p>
      </section>
    );
  }

  const last = layout.cols.length - 1;
  const width = layout.width + PAD * 2;
  const stageH = layout.height + PAD * 2 + HEAD;
  const box = (id: string) => {
    const b = layout.boxes.get(id)!;
    return { ...b, x: b.x + PAD, y: b.y + PAD + HEAD };
  };
  // Lit: the lines of the box the pointer is on (or that is picked). The lines between two modules show only so: the
  // code has many, and all of them at once hide the rest.
  const lit = (a: { from: string; to: string }) => !!hot && (a.from === hot || a.to === hot);
  const shown = (a: { from: string; to: string }) => lit(a) || kindOf.get(a.from) !== 'module' || kindOf.get(a.to) !== 'module';
  const out = node ? system.arcs.filter((a) => a.from === node.id) : [];
  const into = node ? system.arcs.filter((a) => a.to === node.id) : [];
  const linkRow = (id: string, verb: string) => (
    <li key={`${verb}:${id}`}>
      <button type="button" onClick={() => setPicked(id)} {...stylex.props(s.link, shared.focusRing)}>
        <span {...stylex.props(s.linkVerb)}>{verb}</span>
        {byId.get(id)?.title ?? id}
      </button>
    </li>
  );

  return (
    <section aria-label="System" {...sx([s.root, height !== undefined && s.height(height), xstyle], className, style)}>
      <div {...stylex.props(s.main)}>
        <div {...stylex.props(s.bar)}>
          {repo && <span {...stylex.props(s.repo)}>{repo}</span>}
          <span {...stylex.props(s.hint)}>Point at a box to light what it uses and what uses it. Click it for the lists.</span>
          <span {...stylex.props(s.legend)}>
            <span>
              <span {...stylex.props(s.swatch)} />
              uses, reads, writes
            </span>
            <span>
              <span {...stylex.props(s.swatch, s.swatchDashed)} />
              calls a third party
            </span>
          </span>
        </div>
        <div ref={scroller} {...stylex.props(s.scroll)} onClick={(e) => e.target === e.currentTarget && setPicked(null)}>
          <div {...stylex.props(s.stageRoom)}>
            <div {...stylex.props(s.stage(width, stageH))}>
              <span {...stylex.props(s.colTitle(PAD, BOX_W))}>APPS</span>
              {/* The first column of modules is what the apps use; the next ones, what those modules use. */}
              {layout.cols.slice(1, last).map((x, i) => (
                <span key={x} {...stylex.props(s.colTitle(PAD + x, BOX_W))}>
                  {i === 0 ? 'MODULES THE APPS USE' : i === 1 ? 'MODULES THOSE USE' : 'AND THOSE USE'}
                </span>
              ))}
              <span {...stylex.props(s.colTitle(PAD + layout.cols[last], BOX_W))}>DATA AND SERVICES</span>
              <svg aria-hidden width={width} height={stageH} {...stylex.props(s.svg)}>
                {/* Lit lines last, so they draw over the rest. */}
                {system.arcs
                  .filter(shown)
                  .sort((p, q) => Number(lit(p)) - Number(lit(q)))
                  .map((a) => {
                    // Through the gaps of the columns it skips; each piece a curve that leaves and arrives level.
                    const pts = arcPoints(layout, a.from, a.to).map((pt) => ({ x: pt.x + PAD, y: pt.y + PAD + HEAD }));
                    pts[pts.length - 1].x -= 6;
                    const [x2, y2] = [pts[pts.length - 1].x, pts[pts.length - 1].y];
                    const d = pts.slice(1).reduce((acc, pt, i) => {
                      const prev = pts[i];
                      const dx = Math.max(16, (pt.x - prev.x) / 2);
                      return `${acc} C${prev.x + dx} ${prev.y} ${pt.x - dx} ${pt.y} ${pt.x} ${pt.y}`;
                    }, `M${pts[0].x} ${pts[0].y}`);
                    const on = lit(a);
                    const dim = !!chain && !on;
                    return (
                      <g key={`${a.from}>${a.to}`} data-arc={`${a.from}>${a.to}`}>
                        <path d={d} {...stylex.props(s.arc, a.kind === 'calls' && s.arcCalls, on && s.arcLit, dim && s.arcDim)} />
                        <path d={`M${x2} ${y2 - 4} L${x2 + 6} ${y2} L${x2} ${y2 + 4} Z`} {...stylex.props(s.head, on && s.headLit, dim && s.arcDim)} />
                        {on && a.kind !== 'uses' && (
                          <text x={x2 - 8} y={y2 - 6} textAnchor="end" {...stylex.props(s.verb)}>
                            {VERB[a.kind]}
                          </text>
                        )}
                      </g>
                    );
                  })}
              </svg>
              {system.nodes.map((n) => {
                const b = box(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    data-system-node={n.id}
                    aria-pressed={picked === n.id}
                    title={n.what}
                    onClick={() => setPicked(picked === n.id ? null : n.id)}
                    onMouseEnter={() => setHover(n.id)}
                    onMouseLeave={() => setHover(null)}
                    {...stylex.props(s.box, s.at(b.x, b.y, b.w, b.h), n.kind === 'app' && s.app, n.kind === 'data' && s.data, n.kind === 'service' && s.service, !!chain && !chain.has(n.id) && s.boxDim, picked === n.id && s.boxPicked, shared.focusRing)}
                  >
                    {n.kind !== 'module' && <span {...stylex.props(s.kind)}>{n.kind === 'app' ? 'App' : `${KIND_LABEL[n.kind]} · ${n.owner === 'third-party' ? 'third party' : 'ours'}`}</span>}
                    <span {...stylex.props(s.title, n.kind === 'app' && s.titleApp)}>{n.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {node && (
        <aside aria-label={node.title} {...stylex.props(s.panel)}>
          <div {...stylex.props(s.panelHead)}>
            <div>
              <div {...stylex.props(s.label)}>{node.kind === 'module' ? 'MODULE' : node.kind === 'app' ? 'APP' : `${KIND_LABEL[node.kind].toUpperCase()} · ${node.owner === 'third-party' ? 'THIRD PARTY' : 'OURS'}`}</div>
              <div {...stylex.props(text.title)}>{node.title}</div>
            </div>
            <button type="button" aria-label="Close" onClick={() => setPicked(null)} {...stylex.props(s.close, shared.focusRing)}>
              ✕
            </button>
          </div>
          {node.what && <p {...stylex.props(s.what)} style={{ margin: 0 }}>{node.what}</p>}
          {out.length > 0 && (
            <div {...stylex.props(s.section)}>
              <div {...stylex.props(s.label)}>{node.kind === 'app' ? 'RUNS ON' : 'USES'}</div>
              <ul {...stylex.props(s.links)}>{out.map((a) => linkRow(a.to, VERB[a.kind]))}</ul>
            </div>
          )}
          {node.kind !== 'data' && node.kind !== 'service' && reachOf(system, node.id).length > 0 && (
            <div {...stylex.props(s.section)}>
              <div {...stylex.props(s.label)}>REACHES, THROUGH THE MODULES IT USES</div>
              <ul {...stylex.props(s.links)}>{reachOf(system, node.id).map((id) => linkRow(id, byId.get(id)?.kind === 'service' ? 'calls' : 'data'))}</ul>
            </div>
          )}
          {into.length > 0 && (
            <div {...stylex.props(s.section)}>
              <div {...stylex.props(s.label)}>USED BY</div>
              <ul {...stylex.props(s.links)}>{into.map((a) => linkRow(a.from, `${VERB[a.kind]} it`))}</ul>
            </div>
          )}
          {!out.length && !into.length && <p {...stylex.props(s.what)} style={{ margin: 0 }}>Nothing on the map uses it, and it uses nothing.</p>}
        </aside>
      )}
    </section>
  );
}
