import { layoutAppMap, type AppMapInput } from '../layout.js';
import { overCards } from '../geometry.js';
import { controlName, screenWays, stayActions, type AppMapGraphArc, type AppMapGraphNode } from '../model.js';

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

  it('puts an action that can only fail in the tray of its place, and of each place that starts it (D-67)', () => {
    // a and b are two editors with an error state each. u is started on both, and comes back only to their errors.
    const nodes = [
      node('a', { main: true, states: ['a.err'] }), node('a.err', { kind: 'state', screen: 'a', error: true }),
      node('b', { states: ['b.err'] }), node('b.err', { kind: 'state', screen: 'b', error: true }),
      node('u', { kind: 'action' }),
    ];
    const arcs = [arc('a', 'b'), arc('a', 'u'), arc('b', 'u'), arc('u', 'a.err', { error: true }), arc('u', 'b.err', { error: true })];
    expect([...stayActions(nodes, arcs)]).toEqual(['u']);
    expect(layoutAppMap(map(nodes, arcs)).nodes.find((p) => p.id === 'u')!.box).toBeUndefined();
  });

  it('draws a copy of a place in another surface near the place that leads to it, in bands that do not overlap', () => {
    const nodes = [node('login', { main: true, surface: 'auth' }), node('home', { surface: 'app' }), node('page', { surface: 'app' })];
    const arcs = [arc('login', 'home'), arc('home', 'page'), arc('page', 'login')];
    const view = layoutAppMap({
      ...map(nodes, arcs),
      mainDoors: ['login', 'home'],
      surfaceDoors: { auth: 'login', app: 'home' },
      surfaces: [{ id: 'auth', title: 'Sign in' }, { id: 'app', title: 'App' }],
    });
    // Each arc between the surfaces lands on a copy in its own surface.
    const toHome = view.copyOf[arcs[0].id], toLogin = view.copyOf[arcs[2].id];
    expect(view.copies.find((c) => c.key === toHome)?.id).toBe('home');
    expect(view.copies.find((c) => c.key === toLogin)?.id).toBe('login');
    expect(view.copyOf[arcs[1].id]).toBeUndefined();
    // The copy is in the band of the place that leads to it, and the two bands sit side by side.
    const [auth, app] = ['auth', 'app'].map((s) => view.bands.find((b) => b.surface === s)!);
    const inBand = (bx: { x: number; y: number }, b: typeof auth) => bx.x >= b.x && bx.x <= b.x + b.width && bx.y >= b.y && bx.y <= b.y + b.height;
    expect(inBand(view.copies.find((c) => c.key === toHome)!.box, auth)).toBe(true);
    const apart = app.x > auth.x + auth.width || app.y > auth.y + auth.height;
    expect(apart).toBe(true);
  });

  it('draws a copy of an error page that many screens share next to each screen', () => {
    const nodes = [node('a', { main: true }), node('b'), node('err', { error: true }), node('x', { kind: 'action' }), node('y', { kind: 'action' })];
    const arcs = [arc('a', 'b'), arc('a', 'x'), arc('x', 'b'), arc('x', 'err', { error: true }), arc('b', 'y'), arc('y', 'a'), arc('y', 'err', { error: true })];
    const view = layoutAppMap(map(nodes, arcs));
    const keys = new Set([view.copyOf[arcs[3].id], view.copyOf[arcs[6].id]]);
    expect(keys.size).toBe(2);
    expect([...keys].every((k) => view.copies.some((c) => c.key === k && c.id === 'err'))).toBe(true);
  });

  it('copies an action that two surfaces start, so no arc goes from one surface to the other', () => {
    // A trainer page and an admin page both start pay, which leads to a screen in a third surface.
    const nodes = [
      node('t', { main: true, surface: 'trainer' }), node('a', { surface: 'admin' }), node('coach', { surface: 'athlete' }),
      node('pay', { kind: 'action' }), node('done', { surface: 'trainer' }), node('admin-done', { surface: 'admin' }),
    ];
    const arcs = [arc('t', 'a'), arc('t', 'pay'), arc('a', 'pay'), arc('pay', 'done'), arc('pay', 'coach', { kind: 'side-effect' })];
    const view = layoutAppMap({
      ...map(nodes, arcs),
      mainDoors: ['t', 'a'],
      surfaceDoors: { trainer: 't', admin: 'a', athlete: 'coach' },
      surfaces: [{ id: 'trainer', title: 'Trainer' }, { id: 'admin', title: 'Admin' }, { id: 'athlete', title: 'Athlete' }],
    });
    const bandOf = (b: { x: number; y: number }) => view.bands.find((x) => b.x >= x.x - 1 && b.x <= x.x + x.width + 1 && b.y >= x.y - 1 && b.y <= x.y + x.height + 1)?.surface;
    const boxOf = (id: string) => view.nodes.find((n) => n.id === id)?.box ?? view.copies.find((c) => c.key === id)?.box;
    // Every drawn arc has its two ends in one surface.
    for (const a of view.arcs.filter((x) => x.from)) {
      const [p, q] = [boxOf(a.from!), boxOf(view.copyOf[a.id] ?? a.to)];
      if (p && q) expect(bandOf(q)).toBe(bandOf(p));
    }
    expect(view.copies.some((c) => c.id === 'pay' && c.box.shape === 'dot')).toBe(true);
  });

  it('bends a line that would cross a card around it, also a line that already bends back', () => {
    const card = { x: 100, y: 0, w: 140, h: 87, shape: 'card' as const };
    // The bend stands clear of the card and of the name under it.
    const clear = (p: { y: number }) => p.y < card.y || p.y > card.y + card.h + 36;
    const level = overCards([{ x: 0, y: 40 }, { x: 400, y: 40 }], [card]);
    expect(level).toHaveLength(3);
    expect(clear(level[1])).toBe(true);
    const back = overCards([{ x: 400, y: 60 }, { x: 170, y: 50 }, { x: 0, y: 70 }], [card]);
    expect(clear(back[1])).toBe(true);
    // A line that crosses nothing keeps its points.
    expect(overCards([{ x: 0, y: 300 }, { x: 400, y: 300 }], [card])).toHaveLength(2);
  });
});


describe('screenWays', () => {
  it('lists each control of a screen with the action between and its outcomes, the menu apart, and the ways in', () => {
    const nodes = [
      node('login'), node('home', { states: ['home.empty'] }), node('home.empty', { kind: 'state', screen: 'home' }),
      node('save', { kind: 'action' }), node('err', { error: true }), node('panel', { roles: ['coach'] }), node('help'),
    ];
    const arcs = [
      arc('login', 'home', { name: 'Log in' }),
      arc('home', 'save', { name: 'Guardar' }), arc('save', 'home.empty', { name: undefined }), arc('save', 'err', { error: true, name: undefined }),
      arc('save', 'panel', { kind: 'side-effect', name: undefined }),
      arc('home', 'help', { name: 'Ayuda', menu: true }),
      arc('home', 'panel', { name: 'Panel', lock: ['coach'] }),
    ];
    const view = layoutAppMap(map(nodes, arcs));
    const { ways, menu, into } = screenWays(view, 'home', 'athlete');
    expect(ways.map((w) => w.name)).toEqual(['Guardar', 'Panel']);
    const save = ways[0];
    expect(save.action?.id).toBe('save');
    expect(save.outcomes.map((o) => [o.to, o.error, o.stays])).toEqual([['home.empty', false, true], ['err', true, false]]);
    expect(save.changes).toEqual(['panel']);
    expect(ways[1]).toMatchObject({ to: 'panel', locked: true });
    expect(menu.map((w) => w.name)).toEqual(['Ayuda']);
    expect(into).toEqual([{ from: 'login', name: 'Log in' }]);
    // A state has the controls of its screen too.
    expect(screenWays(view, 'home.empty', '').ways.map((w) => w.name)).toEqual(['Guardar', 'Panel']);
  });
});

describe('controlName', () => {
  it('splits what the screen shows from the note that tells two like controls apart', () => {
    expect(controlName('Sem N (encabezado de la semana)')).toEqual({ text: 'Sem N', note: 'encabezado de la semana' });
    expect(controlName('‹ (volver)')).toEqual({ text: '‹', note: 'volver' });
    expect(controlName('Entrenar')).toEqual({ text: 'Entrenar' });
    expect(controlName('(nombre del atleta)')).toEqual({ text: '(nombre del atleta)' });
  });
});
