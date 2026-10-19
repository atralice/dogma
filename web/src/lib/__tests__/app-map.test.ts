import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { join, resolve } from 'path';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { loadMap, type VirtualFS } from '@appmap/core';
import { arcPoints, CARD_H, flowLayout, LABEL_H, type Box } from '@appmap/ui/app-map';
import { buildAppMapView, plainAppMapView } from '../app-map';

// The app map page: positions from the main doors, one shape whatever the selection, and flows as lines.
// It runs on AppMap's own map, the real one, so a change to the map that breaks the layout shows here.

const disk: VirtualFS = {
  readFile: async (p) => (existsSync(p) ? readFileSync(p, 'utf-8') : null),
  exists: async (p) => existsSync(p),
  readDir: async (p) => (existsSync(p) ? readdirSync(p) : []),
};
const realMap = () => loadMap(disk, join(resolve(__dirname, '../../../..'), '.map'));

const overlap = (a: Box, b: Box) => {
  const rect = (x: Box) => (x.shape === 'dot' ? [x.x - 8, x.y - 8, x.x + 8, x.y + 8] : [x.x, x.y, x.x + x.w, x.y + x.h + LABEL_H]);
  const [a0, a1, a2, a3] = rect(a), [b0, b1, b2, b3] = rect(b);
  return a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3;
};

test('app map view - every place has a position, and no two of them overlap', async () => {
  const view = buildAppMapView(await realMap());
  const placed = view.nodes.filter((n) => n.box);
  assert.ok(placed.length > 35, `AppMap has many places, got ${placed.length}`);
  for (const n of view.nodes) {
    if (n.kind === 'state') assert.equal(n.box, undefined, `${n.id}: a state is in its closed stack`);
    else if (n.kind !== 'action') assert.ok(n.box, `${n.id} has a position`);
  }
  for (let i = 0; i < placed.length; i++)
    for (let j = i + 1; j < placed.length; j++) assert.ok(!overlap(placed[i].box!, placed[j].box!), `${placed[i].id} and ${placed[j].id} overlap`);
  for (const n of placed) assert.ok(n.box!.x >= 0 && n.box!.x <= view.width && n.box!.y >= 0 && n.box!.y <= view.height, `${n.id} is inside the map`);
});

test('app map view - the start is in the first column, and each place sits by its walk from it', async () => {
  const view = buildAppMapView(await realMap());
  assert.equal(view.start, 'sign-in');
  const x = (id: string) => view.nodes.find((n) => n.id === id)!.box!.x;
  const first = Math.min(...view.nodes.filter((n) => n.box?.shape === 'card').map((n) => n.box!.x));
  assert.equal(x('sign-in'), first, 'the start is in the first column');
  assert.ok(x('repositories') > x('sign-in'), 'a main door that the start leads to sits after it');
  assert.ok(x('map') > x('sign-in'), 'a place sits by how it connects to the doors: the session check leads from Sign in to the Map');
  // Tickets is reached by menu arcs only: it sits one column after the nearest place whose menu leads to it.
  const cols = [...new Set(view.nodes.filter((n) => n.box?.shape === 'card').map((n) => n.box!.x))].sort((p, q) => p - q);
  const col = (id: string) => cols.indexOf(x(id));
  const into = view.arcs.filter((a) => a.to === 'tickets' && a.from && view.nodes.find((n) => n.id === a.from)?.box?.shape === 'card');
  assert.ok(into.length > 0 && into.every((a) => a.menu), 'only menu arcs lead to Tickets');
  assert.equal(col('tickets'), Math.min(...into.map((a) => col(a.from!))) + 1, 'a place that only a menu reaches sits one column after the nearest place with that menu');
  // An action that only a door goes through is the dot of that door, not a place.
  assert.equal(view.nodes.find((n) => n.id === 'open-repo')!.box, undefined);
  assert.equal(view.nodes.find((n) => n.id === 'answer-on-branch')!.box?.shape, 'dot');
  assert.equal(view.bands[0].surface, 'mission-control', 'the band of the start comes first');
});

test('app map view - the same map gives the same layout, as plain JSON', async () => {
  const a = buildAppMapView(await realMap());
  const b = buildAppMapView(await realMap());
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  // Plain data only: no Map, Set or function, which JSON would drop.
  const plain = (v: unknown): boolean => v === null || typeof v !== 'object' ? typeof v !== 'function' : (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) && Object.values(v).every(plain);
  assert.ok(plain(a));
});

test('app map view - a flow is a line of its steps, in order', async () => {
  const view = buildAppMapView(await realMap());
  const line = flowLayout(view, 'understand')!;
  const xs = ['map', 'flow-page', 'feature'].map((id) => line.boxes[id].x);
  assert.deepEqual(xs, [...xs].sort((p, q) => p - q));
  assert.equal(new Set(['map', 'flow-page', 'feature'].map((id) => line.boxes[id].y)).size, 1, 'one line');
  assert.equal(flowLayout(view, 'nope'), null);
  const onboarding = view.flows.find((f) => f.id === 'onboarding')!;
  assert.equal(onboarding.segments[1].arcs, null, 'a step with no way to the next one shows the gap');
});

test('arc points - forward from side to side, back clear of the names under the cards, and two arcs between the same places apart', () => {
  const a: Box = { x: 0, y: 0, w: 100, h: 60, shape: 'card' };
  const b: Box = { x: 300, y: 200, w: 100, h: 60, shape: 'card' };
  assert.deepEqual(arcPoints(a, b), [{ x: 100, y: 30 }, { x: 300, y: 230 }]);
  const back = arcPoints(b, a);
  assert.deepEqual([back[0].x, back[back.length - 1].x], [300, 100], 'back to another row goes side to side');
  const level = arcPoints({ ...b, y: 0 }, a);
  assert.equal(level.length, 3);
  assert.ok(level[1].y < 0, 'back in one row bows over both');
  const dot: Box = { x: 200, y: 30, w: 0, h: 0, shape: 'dot' };
  assert.deepEqual(arcPoints(a, dot), [{ x: 100, y: 30 }, { x: 200, y: 30 }], 'a line ends at the centre of a dot');
  assert.notDeepEqual(arcPoints(a, b, 1), arcPoints(a, b, -1));
  const below: Box = { x: 0, y: 400, w: 100, h: 60, shape: 'card' };
  const down = arcPoints(a, below);
  assert.equal(down.length, 3);
  assert.ok(down[1].x > 100, 'a line in one column bows out to the side, past the cards between');
  assert.equal(CARD_H, 87);
});

test('lantern - a node lights its arcs and the places they reach, through action dots; an arc lights its two places', async () => {
  const { drawnArcs, drawnWith, lanternLight, DEFAULT_MAP_LAYERS: DEFAULT_LAYERS, arcLanes } = await import('@appmap/ui/app-map');
  const view = buildAppMapView(await realMap());
  const arcs = drawnArcs(view, DEFAULT_LAYERS);
  assert.ok(arcs.every((a) => !a.menu), 'a menu arc is never drawn as an arc: the map draws a menu line');
  const decisions = lanternLight(view, arcs, { kind: 'node', id: 'decisions' });
  assert.ok(decisions.nodes.has('answer-on-branch') && decisions.nodes.has('github-pull-request'));
  assert.ok(decisions.nodes.has('decisions'), 'a state in the closed stack is drawn by its screen');
  const noErrors = drawnArcs(view, { ...DEFAULT_LAYERS, errors: false });
  assert.ok(!noErrors.some((a) => a.error), 'with the error layer off, no error arc is drawn');
  const arc = arcs.find((a) => a.from === 'repositories')!;
  assert.deepEqual([...lanternLight(view, arcs, { kind: 'arc', id: arc.id }).nodes].sort(), ['map', 'repositories']);
  // Two arcs between the same two places (two controls that lead there) get two lanes, so both lines show.
  const groups = new Map<string, string[]>();
  for (const a of arcs) {
    const key = `${drawnWith(view, new Set(), a.from!)}>${drawnWith(view, new Set(), a.to)}`;
    groups.set(key, [...(groups.get(key) ?? []), a.id]);
  }
  const pairs = [...groups.values()].filter((ids) => ids.length > 1);
  assert.ok(pairs.length > 0, 'AppMap has places joined by two arcs');
  const lanes = arcLanes(view, arcs);
  for (const ids of pairs) assert.equal(new Set(ids.map((id) => lanes.get(id))).size, ids.length, `${ids.join(', ')} get a lane each`);
});

test('open stacks and the technical layer', async () => {
  const v = await import('@appmap/ui/app-map');
  const view = buildAppMapView(await realMap());
  const box = (id: string) => view.nodes.find((n) => n.id === id)!.box!;
  const stack = v.openStack(view, 'sign-in', box('sign-in'));
  assert.equal(Object.keys(stack.boxes).length, 4);
  assert.ok(Object.values(stack.boxes).every((s) => s.x > box('sign-in').x), 'the states sit to the right of the screen');
  const side = v.techSideOf(view, ['tickets', 'pick-tickets']);
  assert.ok(side.modules.includes('web-tickets'));
  const layout = v.techLayout(view, side, box);
  const client = layout.items.find((i) => i.key === 'module:web-tickets')!;
  assert.ok(client.y < box('tickets').y, 'a module that builds a screen sits in the client lane, above');
  const xs = layout.items.filter((i) => i.y === client.y).map((i) => i.x).sort((p, q) => p - q);
  assert.ok(xs.every((x, i) => i === 0 || x - xs[i - 1] >= v.TECH_W), 'the boxes of a lane do not overlap');
});

test('zones - a zone frame holds the places of its zone and no other, and two frames do not overlap', async () => {
  const view = buildAppMapView(await realMap());
  assert.ok(view.zones.length >= 5, `AppMap's Mission Control has zones, got ${view.zones.length}`);
  const inside = (b: Box, z: { x: number; y: number; w: number; h: number }) => b.x >= z.x && b.x + b.w <= z.x + z.w && b.y >= z.y && b.y + b.h + LABEL_H <= z.y + z.h;
  const meets = (b: Box, z: { x: number; y: number; w: number; h: number }) => b.x < z.x + z.w && z.x < b.x + b.w && b.y < z.y + z.h && z.y < b.y + b.h + LABEL_H;
  for (const z of view.zones) {
    for (const n of view.nodes.filter((x) => x.box?.shape === 'card')) {
      if (n.zone === z.id) assert.ok(inside(n.box!, z), `${n.id} is inside the frame of ${z.id}`);
      else assert.ok(!meets(n.box!, z), `${n.id} is not in zone ${z.id}, and stays out of its frame`);
    }
  }
  for (let i = 0; i < view.zones.length; i++)
    for (let j = i + 1; j < view.zones.length; j++) {
      const [a, b] = [view.zones[i], view.zones[j]];
      assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${a.id} and ${b.id} overlap`);
    }
});

test('app map view - the layout entry of the design system is not a client module, so the Map page can call it on the server', () => {
  // Next.js turns every export of a 'use client' module into a reference that throws when a server calls it.
  const entry = readFileSync(require.resolve('@appmap/ui/app-map'), 'utf-8');
  assert.doesNotMatch(entry.slice(0, 40), /use client/);
  for (const chunk of entry.matchAll(/from "\.\/([^"]+)"/g)) {
    const shared = readFileSync(join(require.resolve('@appmap/ui/app-map'), '..', chunk[1]), 'utf-8');
    assert.doesNotMatch(shared.slice(0, 40), /use client/, `${chunk[1]} is shared with the components`);
    assert.doesNotMatch(shared, /from "react/, `${chunk[1]} imports React`);
  }
});

test('app map view - the map for an invited person has no code: no files, modules or technical layer (D-172-1)', async () => {
  const view = buildAppMapView(await realMap());
  const plain = plainAppMapView(view);
  assert.ok(Object.values(view.details).some((d) => d.entry.length > 0), 'the full map has files');
  assert.ok(Object.values(plain.details).every((d) => d.entry.length === 0 && d.modules.length === 0));
  assert.deepEqual(plain.tech, {});
  assert.deepEqual(plain.nodes, view.nodes, 'the places stay where they are');
  assert.equal(plain.details.map.feature?.id, view.details.map.feature?.id, 'and keep their feature');
});
