import { render } from '@testing-library/react';
import { AppMap } from '../AppMap.js';
import { layoutAppMap } from '../layout.js';
import { CARD_W, COL, DEFAULT_MAP_LAYERS, PAD, drawnArcs, flowLayout, lanternLight, menuGroups, openAction, openStack, pullBoxes, type AppMapGraphArc, type AppMapGraphNode } from '../model.js';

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

  it('pulls far places into the nearest free rows of the next column, clear of the places that stay', () => {
    const card = (x: number, y: number) => ({ x, y, w: CARD_W, h: 87, shape: 'card' as const });
    const boxes: Record<string, ReturnType<typeof card>> = { sel: card(0, 0), near: card(COL, 0), far1: card(0, 2000), far2: card(COL, 2000) };
    const out = pullBoxes(boxes.sel, ['near', 'far1', 'far2'], id => boxes[id]);
    expect(out.near).toBeUndefined();
    expect(out.far1.x).toBe(COL);
    expect(out.far2.x).toBe(COL);
    // Not on the place that stays, and not on each other.
    for (const b of [out.far1, out.far2]) expect(Math.abs(b.y - boxes.near.y)).toBeGreaterThan(87);
    expect(Math.abs(out.far1.y - out.far2.y)).toBeGreaterThan(87);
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

describe('menuGroups', () => {
  it('finds one menu per set of screens that lead to its places, and leaves a lone menu arc an arc', () => {
    const nav = ['home', 'projects', 'settings'];
    const arcs = [
      ...nav.flatMap((from) => nav.filter((to) => to !== from).map((to) => ({ from, to }))),
      // Help is in the menu, and has no menu of its own.
      ...nav.map((from) => ({ from, to: 'help' })),
      // Two tabs of one page.
      { from: 'feature', to: 'feature-tests' },
      { from: 'feature-tests', to: 'feature' },
      { from: 'home', to: 'overseer' },
    ];
    expect(menuGroups(arcs)).toEqual([['projects', 'settings', 'home', 'help'], ['feature-tests', 'feature']]);
    // A menu marked on some of its arcs only: still one menu.
    const sparse = [
      { from: 'projects', to: 'settings' },
      { from: 'projects', to: 'help' },
      { from: 'settings', to: 'projects' },
      { from: 'new-project', to: 'projects' },
    ];
    expect(menuGroups(sparse)).toEqual([['settings', 'help', 'projects']]);
  });
});
