import { render } from '@testing-library/react';
import { AppMap } from '../AppMap.js';
import { layoutAppMap } from '../layout.js';
import { CARD_W, COL, DEFAULT_MAP_LAYERS, PAD, checkWays, doorChecks, drawnArcs, flowLayout, flowStepAt, lanternLight, lastFlowStep, openAction, openStack, walkLayout, walkWays, type AppMapGraphArc, type AppMapGraphNode } from '../model.js';

const node = (id: string, extra: Partial<AppMapGraphNode> = {}): AppMapGraphNode => ({
  id, kind: 'screen', title: id, states: [], roles: [], error: false, main: false, entry: [], modules: [], surface: 'web', ...extra,
});
const arc = (from: string, to: string): AppMapGraphArc => ({ id: `${from}>0`, from, to, name: 'Go', control: 'cta', weight: 10, kind: 'move', error: false, lock: [], inputs: [], menu: false });

describe('AppMap in a flow', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  });
  afterAll(() => vi.unstubAllGlobals());

  it('draws a state that is a step at its own place on the line, not in the stack of its screen', () => {
    const view = layoutAppMap({
      nodes: [node('home', { main: true }), node('signup', { states: ['signup.sent'] }), node('signup.sent', { kind: 'state', screen: 'signup' })],
      arcs: [arc('home', 'signup.sent')],
      mainDoors: ['home'],
      surfaceDoors: { web: 'home' },
      start: 'home',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [{ id: 'f', title: 'F', steps: ['home', 'signup.sent'], segments: [{ from: 'home', to: 'signup.sent', arcs: ['home>0'] }] }],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const { container } = render(<AppMap view={view} initialView="flow:f" height={400} />);
    const d = container.querySelector('[data-arc="home>0"] path')!.getAttribute('d')!;
    // The second step starts one card and one gap to the right of the first.
    expect(d.split(' ').slice(-2)[0]).toBe(String(PAD + CARD_W + 180));
  });

  it('centres a flow line, draws a place once, and leaves room for the name before an action dot', () => {
    const view = layoutAppMap({
      nodes: [node('a', { main: true }), node('go', { kind: 'action', surface: undefined }), node('b'), node('c')],
      arcs: [arc('a', 'go'), { ...arc('go', 'b'), name: undefined, control: undefined, weight: null }, arc('b', 'c'), { ...arc('c', 'b'), id: 'c>1' }],
      mainDoors: ['a'],
      surfaceDoors: { web: 'a' },
      start: 'a',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [{ id: 'f', title: 'F', steps: ['a', 'b', 'c', 'b'], segments: [{ from: 'a', to: 'b', arcs: ['a>0', 'go>0'] }, { from: 'b', to: 'c', arcs: ['b>0'] }, { from: 'c', to: 'b', arcs: ['c>1'] }] }],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const line = flowLayout(view, 'f')!;
    // b shows one time, at its first step; the line is as wide as its places, with the same margin on each side.
    expect(line.boxes.b.x).toBeLessThan(line.boxes.c.x);
    expect(line.width - (line.boxes.c.x + CARD_W)).toBe(line.boxes.a.x);
    // The dot sits past the room for the name of the arc into it.
    expect(line.boxes.go.x - (line.boxes.a.x + CARD_W)).toBeGreaterThanOrEqual(200);
  });

  it('opens a stack as a column one column to the right, so each arc from the dot keeps to its row', () => {
    const view = layoutAppMap({
      nodes: [node('s', { main: true, states: ['s.one', 's.two'] }), node('s.one', { kind: 'state', screen: 's' }), node('s.two', { kind: 'state', screen: 's' })],
      arcs: [],
      mainDoors: ['s'],
      surfaceDoors: { web: 's' },
      start: 's',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const box = view.nodes.find(n => n.id === 's')!.box!;
    const { boxes } = openStack(view, 's', box);
    expect(boxes['s.one']).toMatchObject({ x: box.x + COL, y: box.y });
    expect(boxes['s.two'].x).toBe(box.x + COL);
    expect(boxes['s.two'].y).toBeGreaterThan(boxes['s.one'].y);
  });

  it('opens an action as a box in the place of its dot, that says when nothing is mapped inside', () => {
    const view = layoutAppMap({
      nodes: [node('a', { main: true }), node('go', { kind: 'action', surface: undefined }), node('b')],
      arcs: [arc('a', 'go'), { ...arc('go', 'b'), name: undefined, control: undefined, weight: null }],
      mainDoors: ['a'],
      surfaceDoors: { web: 'a' },
      start: 'a',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const dot = view.nodes.find(n => n.id === 'go')!.box!;
    const g = openAction(view, 'go', dot);
    expect(g.box.shape).toBe('card');
    expect(g.box.x).toBeLessThanOrEqual(dot.x);
    expect(g.box.y + g.box.h / 2).toBe(dot.y);
    expect(g.frame.note).toMatch(/Nothing is mapped/);
  });

  it('lights the arcs in and out of a place; a stack card adds the arcs of the state it stands for to its own', () => {
    const view = layoutAppMap({
      nodes: [node('a', { main: true }), node('s', { states: ['s.err'] }), node('s.err', { kind: 'state', screen: 's', error: true }), node('b'), node('c')],
      arcs: [arc('a', 's'), arc('s', 'b'), { ...arc('s.err', 'c'), id: 's.err>0' }],
      mainDoors: ['a'],
      surfaceDoors: { web: 'a' },
      start: 'a',
      surfaces: [{ id: 'web', title: 'Web' }],
      zones: [],
      flows: [],
      roles: [],
      modules: [],
      sources: [],
      details: {},
      tech: {},
    });
    const arcs = drawnArcs(view, DEFAULT_MAP_LAYERS);
    expect(arcs.map(a => a.id).sort()).toEqual(['a>0', 's>0']);
    const light = lanternLight(view, arcs, { kind: 'node', id: 's' });
    expect([...light.nodes].sort()).toEqual(['a', 'b', 's']);
    const onError = drawnArcs(view, DEFAULT_MAP_LAYERS, new Set(), { s: 's.err' });
    // The screen's own arcs stay, so the card stays joined to the map; the state adds its own.
    expect(onError.map(a => a.id).sort()).toEqual(['a>0', 's.err>0', 's>0']);
  });
});

describe('walkWays', () => {
  it('fans out through an action to its outcomes, keeps the way of the flow first, and leaves out side effects and menus', () => {
    const a = (id: string, from: string, to: string, more: Partial<AppMapGraphArc> = {}): AppMapGraphArc => ({ ...arc(from, to), id, ...more });
    const view = {
      nodes: [node('sign-up'), node('create', { kind: 'action', surface: undefined }), node('check'), node('in-use'), node('mail'), node('home'), node('billing')],
      arcs: [
        a('1', 'sign-up', 'create'),
        a('2', 'create', 'in-use', { error: true }),
        a('3', 'create', 'check'),
        a('4', 'create', 'mail', { kind: 'side-effect' }),
        a('5', 'sign-up', 'home', { menu: true }),
        a('6', 'sign-up', 'billing', { lock: ['owner'] }),
      ],
    } as unknown as Parameters<typeof walkWays>[0];
    const flow = { id: 'f', title: 'F', steps: ['sign-up', 'check', 'mail'], segments: [{ from: 'sign-up', to: 'check', arcs: ['1', '3'] }, { from: 'check', to: 'mail', arcs: null }] };
    const ways = walkWays(view, flow, 'sign-up', 'member');
    expect(ways.map(w => [w.to, w.arcs.join(','), w.flow, w.locked])).toEqual([
      ['check', '1,3', true, false],
      ['billing', '6', false, true],
      ['in-use', '1,2', false, false],
    ]);
    // No arc to the next step: the flow goes on as a gap.
    expect(walkWays(view, flow, 'check', 'member')).toMatchObject([{ to: 'mail', flow: true, gap: true, arcs: [] }]);
    expect(walkWays(view, flow, 'mail', 'member')).toEqual([]);
  });
});

describe('a flow that comes back to a place', () => {
  // a → b → a → c, with an action dot on the way from a to c.
  const arcAt = (from: string, i: number, to: string): AppMapGraphArc => ({ ...arc(from, to), id: `${from}>${i}` });
  const view = layoutAppMap({
    nodes: [node('a', { main: true }), node('b'), node('c'), node('go', { kind: 'action' })],
    arcs: [arcAt('a', 0, 'b'), arcAt('b', 0, 'a'), arcAt('a', 1, 'go'), arcAt('go', 0, 'c')],
    mainDoors: ['a'],
    surfaceDoors: { web: 'a' },
    start: 'a',
    surfaces: [{ id: 'web', title: 'Web' }],
    zones: [],
    flows: [
      {
        id: 'f',
        title: 'F',
        steps: ['a', 'b', 'a', 'c'],
        segments: [
          { from: 'a', to: 'b', arcs: ['a>0'] },
          { from: 'b', to: 'a', arcs: ['b>0'] },
          { from: 'a', to: 'c', arcs: ['a>1', 'go>0'] },
        ],
      },
    ],
    roles: [],
    modules: [],
    sources: [],
    details: {},
    tech: {},
  });
  const flow = view.flows[0];

  it('tells the visits apart by the step: at the second a, the way of the flow is c, not b again', () => {
    expect(walkWays(view, flow, 'a', '', 0).find((w) => w.flow)?.to).toBe('b');
    expect(walkWays(view, flow, 'a', '', 2).find((w) => w.flow)?.to).toBe('c');
    expect(flowStepAt(flow.steps, 'a', 1)).toBe(2);
    expect(flowStepAt(flow.steps, 'b', 2)).toBe(1);
    expect(flowStepAt(flow.steps, 'x', 2)).toBeUndefined();
    expect(lastFlowStep([{ id: 'a', arcs: [], step: 0 }, { id: 'x', arcs: [] }])).toBe(0);
  });

  it('puts the dot of a later segment in the room before its place, on no card', () => {
    const line = flowLayout(view, 'f')!;
    const dot = line.boxes.go;
    expect(dot.shape).toBe('dot');
    expect(dot.x).toBeLessThan(line.boxes.c.x);
    for (const id of ['a', 'b', 'c']) {
      const b = line.boxes[id];
      expect(dot.x >= b.x && dot.x <= b.x + b.w && dot.y >= b.y && dot.y <= b.y + b.h, `the dot is on ${id}`).toBe(false);
    }
  });

  it('walks a line with no card to a detour row with a size, not Infinity', () => {
    const dots = { boxes: { go: { x: 100, y: 100, w: 0, h: 0, shape: 'dot' as const } }, width: 300, height: 300 };
    const out = walkLayout(view, dots, [{ id: 'go', arcs: [], step: 0 }, { id: 'c', arcs: ['go>0'] }]);
    expect(Number.isFinite(out.boxes.c.y) && Number.isFinite(out.height)).toBe(true);
  });
});

describe('the check of a door', () => {
  it('finds the action a door names, and offers its outcomes after the door opens', () => {
    const a = (id: string, from: string | null, to: string, more: Partial<AppMapGraphArc> = {}): AppMapGraphArc => ({ ...arc(from ?? 'x', to), id, from, ...more });
    const view = {
      nodes: [node('billing', { roles: ['owner'] }), node('check', { kind: 'action', surface: undefined }), node('log-in'), node('no-access', { error: true })],
      arcs: [
        a('d', null, 'billing', { kind: 'door', via: 'check', lock: ['owner'] }),
        a('1', 'check', 'billing'),
        a('2', 'check', 'log-in', { name: 'No session' }),
        a('3', 'check', 'no-access', { error: true, name: undefined }),
      ],
    } as unknown as Parameters<typeof checkWays>[0];
    expect([...doorChecks(view)]).toEqual([['billing', 'check']]);
    expect(checkWays(view, 'billing', 'check', 'member').map(w => [w.to, w.name, w.flow, w.error, w.locked])).toEqual([
      ['billing', 'The door opens', true, false, true],
      ['log-in', 'No session', false, false, false],
      ['no-access', 'no-access', false, true, false],
    ]);
  });
});
