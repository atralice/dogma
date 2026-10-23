import { layoutAppMap, type AppMapInput } from '../layout.js';
import { stayActions, type AppMapGraphArc, type AppMapGraphNode } from '../model.js';

const node = (id: string, extra: Partial<AppMapGraphNode> = {}): AppMapGraphNode => ({
  id, kind: 'screen', title: id, states: [], roles: [], error: false, main: false, surface: 'web', ...extra,
});
let n = 0;
const arc = (from: string, to: string, extra: Partial<AppMapGraphArc> = {}): AppMapGraphArc => ({
  id: `${from}>${n++}`, from, to, name: 'Go', control: 'link', weight: 2, kind: 'move', error: false, lock: [], inputs: [], menu: false, ...extra,
});
const map = (nodes: AppMapGraphNode[], arcs: AppMapGraphArc[]): AppMapInput => ({
  nodes, arcs, mainDoors: [nodes[0].id], surfaceDoors: { web: nodes[0].id }, start: nodes[0].id,
  surfaces: [{ id: 'web', title: 'Web' }], zones: [], flows: [], roles: [], details: {},
});
const x = (view: ReturnType<typeof layoutAppMap>, id: string) => view.nodes.find((p) => p.id === id)!.box!.x;

describe('layoutAppMap', () => {
  it('gives a place its shortest walk from the start, also when a menu arc found it first from far away', () => {
    // a → b → c → d plain; a menu → m; m → n plain; d menu → n. n is two steps from a (a, m, n), not four.
    const view = layoutAppMap(
      map(
        ['a', 'b', 'c', 'd', 'm', 'n'].map((id, i) => node(id, { main: i === 0 })),
        [arc('a', 'b'), arc('b', 'c'), arc('c', 'd'), arc('a', 'm', { menu: true }), arc('m', 'n'), arc('d', 'n', { menu: true })],
      ),
    );
    expect(x(view, 'n')).toBe(x(view, 'c'));
    expect(x(view, 'm')).toBe(x(view, 'b'));
  });

  it('places an action that only another action leads to, between its places', () => {
    // a → x (action) → y (action) → b.
    const view = layoutAppMap(
      map([node('a', { main: true }), node('x', { kind: 'action' }), node('y', { kind: 'action' }), node('b')], [arc('a', 'x'), arc('x', 'y'), arc('y', 'b')]),
    );
    const y = view.nodes.find((p) => p.id === 'y')!.box;
    expect(y).toBeDefined();
    expect(y!.x).toBeGreaterThan(x(view, 'a'));
    expect(y!.x).toBeLessThan(x(view, 'b'));
  });

  it('places an action that leads to nothing that is placed', () => {
    const view = layoutAppMap(map([node('a', { main: true }), node('x', { kind: 'action' }), node('y', { kind: 'action' })], [arc('a', 'x'), arc('x', 'y')]));
    const y = view.nodes.find((p) => p.id === 'y')!.box;
    expect(y && Number.isFinite(y.x) && Number.isFinite(y.y)).toBe(true);
  });

  it('draws no dot for an action that leaves the person where they are: the tray of its place holds it', () => {
    // a → s (action, no arc out); a → p (action, a side effect only) → e; a → m (action) → b.
    const nodes = [node('a', { main: true }), node('s', { kind: 'action' }), node('p', { kind: 'action' }), node('e', { kind: 'message' }), node('m', { kind: 'action' }), node('b')];
    const arcs = [arc('a', 's'), arc('a', 'p'), arc('p', 'e', { kind: 'side-effect' }), arc('a', 'm'), arc('m', 'b')];
    expect([...stayActions(nodes, arcs)]).toEqual(['s']);
    const view = layoutAppMap(map(nodes, arcs));
    expect(view.nodes.find((p) => p.id === 's')!.box).toBeUndefined();
    // A side effect keeps the dot, so its dotted line shows what the action causes (D-63).
    expect(view.nodes.find((p) => p.id === 'p')!.box).toBeDefined();
    expect(view.nodes.find((p) => p.id === 'm')!.box).toBeDefined();
  });

  it('keeps the dot of an action that a door goes through, also with no move out', () => {
    const nodes = [node('a', { main: true }), node('job', { kind: 'action' })];
    const arcs = [arc('a', 'job'), { ...arc('a', 'job'), from: null, kind: 'door' as const }];
    expect(stayActions(nodes, arcs).size).toBe(0);
  });
});
