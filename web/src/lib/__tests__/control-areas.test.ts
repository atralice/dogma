import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap } from '@appmap/core';
import { ownMap } from './fake-github';
import { buildControlAreas } from '../control-areas';
import { buildWhatChanged, stakeholderNeedsYou, type NeedsYou } from '../dashboard';

/** AppMap's own map, with Agos as the stakeholder: she keeps Core library, and CI is off limits. */
async function agosMap(): Promise<AppMap> {
  const map = await ownMap();
  return {
    ...map,
    config: { ...map.config, people: [...(map.config.people ?? []), { id: 'agos', name: 'Agos', role: 'Stakeholder' }] },
    control: {
      ...map.control,
      stakeholder: 'agos',
      critical: [
        ...(map.control.critical ?? []).filter((m) => m.subject !== 'module:core'),
        { subject: 'module:core', decides: 'stakeholder', by: 'agos', at: '2026-10-05' },
        { subject: 'module:ci', decides: 'off-limits', by: 'antonio', at: '2026-10-05' },
      ],
    },
  } as AppMap;
}

test('control areas - every module and present part shows who controls it and whether it is critical', async () => {
  const map = await agosMap();
  const areas = buildControlAreas(map);
  assert.equal(areas.modules.length, map.modules.length);
  assert.equal(areas.surfaces.length, map.surfaces.filter((s) => !s.data.deprecated).length);
  assert.equal(areas.surfaces.flatMap((s) => s.features).length, map.features.filter((f) => !f.data.deprecated).length, 'deprecated parts are hidden');

  const core = areas.modules.find((z) => z.subject === 'module:core')!;
  assert.deepEqual([core.title, core.critical, core.controller, core.hers, core.own, core.marked], ['Core library', true, 'Agos', true, 'stakeholder', 'Marked critical by Agos on 2026-10-05']);
  const ci = areas.modules.find((z) => z.subject === 'module:ci')!;
  assert.deepEqual([ci.critical, ci.decides, ci.controller, ci.hers], [true, 'off-limits', 'Nobody: off limits to agents', false]);
  const docs = areas.modules.find((z) => z.subject === 'module:docs')!;
  assert.deepEqual([docs.critical, docs.controller, docs.hers, docs.own], [false, 'Antonio Tralice', false, null]);
  // A part in a module she keeps is hers too, through the module: it has no mark of its own.
  const check = areas.surfaces.flatMap((s) => s.features).find((f) => f.subject === 'feature:map-check')!;
  assert.deepEqual([check.critical, check.controller, check.own, check.marked], [true, 'Agos', null, 'Critical through Core library, marked by Agos on 2026-10-05']);
});

test('control areas - no code, diffs or file paths anywhere (spec 7, AC 2)', async () => {
  const map = await agosMap();
  const text = JSON.stringify(buildControlAreas(map));
  for (const z of map.modules) for (const p of z.data.paths ?? []) assert.ok(!text.includes(p), `module path ${p}`);
  for (const f of map.features) for (const e of [f.data.entry ?? []].flat()) assert.ok(!text.includes(e), `entry ${e}`);
  assert.doesNotMatch(text, /\.map\/|\.ya?ml|\.tsx?\b|`/);
});

test('home - Needs you for the stakeholder leaves out pull request reviews and hand-offs to an agent', () => {
  const n = { count: 5, branches: [], main: [{}, {}] as any, reviews: [{}] as any, handoffs: [{}] as any, controlRequests: [{}] as any, notes: ['GitHub'] } as NeedsYou;
  const plain = stakeholderNeedsYou(n);
  assert.deepEqual([plain.count, plain.reviews.length, plain.handoffs.length, plain.controlRequests.length, plain.notes.length, plain.main.length], [2, 0, 0, 0, 0, 2]);
});

test('home - What changed names who approved each change, and the parts it touched', async () => {
  const map = await ownMap();
  const view = buildWhatChanged(map, [{ kind: 'pr', ref: '5', at: '2026-10-05T09:00:00Z', author: 'atralice', proof: true, summary: true, subjects: ['feature:sign-in', 'module:web'], approvers: ['atralice', 'someone'] }], {}, 'atralice/appmap', new Date('2026-10-01'), true);
  const [item] = view.groups[0].items;
  assert.deepEqual([item.approvedBy, item.parts], [['Antonio Tralice', 'someone'], ['Sign In']]);
});
