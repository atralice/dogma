import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap, Decision } from '@appmap/core';
import { ownMap } from './fake-github';
import { buildOverseerView, decisionsBy } from '../overseer';
import { buildWhatChanged, stakeholderNeedsYou, type NeedsYou } from '../dashboard';
import { canOversee, signedInPerson } from '../signed-in-person';

const decision = (uid: string, id: string, extra: Partial<Decision>): { file: string; data: Decision } => ({
  file: `decisions/${uid}.yaml`,
  data: {
    uid,
    id,
    title: `Title ${id}`,
    question: { type: 'noul', instructions: 'Yes or no?' } as any,
    scope: 'module:core',
    ...extra,
  },
});

/** AppMap's own map, with Agos as the stakeholder: she keeps Core library and has decisions of her own. */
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
      always_ask: [{ id: 'emails', text: 'The change sends an email to a client.', by: 'agos', at: '2026-10-06' }],
    },
    decisions: [
      ...map.decisions,
      decision('a1', 'D-90', { scope: 'module:core', answer: { value: 'yes', by: 'agos', at: '2026-10-05', why: 'Keep it simple.' } }),
      decision('a2', 'D-91', { scope: 'global', answer: { value: 'no', by: 'agos', at: '2026-10-06' } }),
      decision('a3', 'D-92', { scope: 'global', supersedes: 'a2', answer: { value: 'yes', by: 'antonio', at: '2026-10-07' } }),
      decision('a4', 'D-93', { scope: 'feature:sign-in', refused: [{ value: 'yes', why: 'Too soon.', by: 'agos', at: '2026-10-04' }] }),
    ],
  } as AppMap;
}

test('overseer - her decisions: every decision she made, with when and scope, and nothing she did not decide', async () => {
  const map = await agosMap();
  const mine = decisionsBy(map, 'agos');
  assert.deepEqual(
    mine.map((d) => [d.id, d.kind, d.choice, d.at, d.scopeTitle]),
    [
      ['D-91', 'answer', 'No', '2026-10-06', 'Whole app'],
      ['D-90', 'answer', 'Yes', '2026-10-05', 'Core library'],
      ['D-93', 'refusal', 'Yes', '2026-10-04', 'Sign In'],
    ],
  );
  assert.equal(mine.find((d) => d.id === 'D-91')?.replacedBy, 'D-92');
  assert.equal(mine.find((d) => d.id === 'D-90')?.why, 'Keep it simple.');
  // Antonio's answers are not hers.
  assert.ok(!mine.some((d) => d.id === 'D-92' || d.id === 'D-1'));
  assert.deepEqual(decisionsBy(map, undefined), []);
});

test('overseer - every module and part shows who controls it and whether it is critical', async () => {
  const map = await agosMap();
  const view = buildOverseerView(map);
  assert.deepEqual(view.stakeholder, { id: 'agos', name: 'Agos' });
  assert.equal(view.modules.length, map.modules.length);
  assert.equal(view.surfaces.length, map.surfaces.length);
  assert.equal(view.surfaces.flatMap((s) => s.features).length, map.features.length);

  const core = view.modules.find((z) => z.subject === 'module:core')!;
  assert.deepEqual([core.title, core.critical, core.controller, core.hers, core.marked], ['Core library', true, 'Agos', true, 'Marked critical by Agos on 2026-10-05']);
  const ci = view.modules.find((z) => z.subject === 'module:ci')!;
  assert.deepEqual([ci.critical, ci.decides, ci.controller, ci.hers], [true, 'off-limits', 'Nobody: off limits to agents', false]);
  const docs = view.modules.find((z) => z.subject === 'module:docs')!;
  assert.deepEqual([docs.critical, docs.controller, docs.hers], [false, 'Antonio Tralice', false]);
  // A part in a module she keeps is hers too.
  const pack = view.surfaces.flatMap((s) => s.features).find((f) => f.subject === 'feature:map-pack')!;
  assert.deepEqual([pack.critical, pack.controller, pack.marked], [true, 'Agos', 'Critical through Core library, marked by Agos on 2026-10-05']);
});

test('overseer - her always-ask items show next to the three defaults', async () => {
  const view = buildOverseerView(await agosMap());
  assert.deepEqual(view.alwaysAsk.map((i) => [i.id, i.isDefault]), [['contradicts-decision', true], ['money', true], ['user-data', true], ['emails', false]]);
  assert.equal(view.alwaysAsk[3].added, 'by Agos on 2026-10-06');
});

test('overseer - no code, diffs or file paths anywhere in the view', async () => {
  const map = await agosMap();
  const text = JSON.stringify(buildOverseerView(map));
  for (const z of map.modules) for (const p of z.data.paths ?? []) assert.ok(!text.includes(p), `module path ${p}`);
  for (const f of map.features) for (const e of [f.data.entry ?? []].flat()) assert.ok(!text.includes(e), `entry ${e}`);
  assert.doesNotMatch(text, /\.map\/|\.ya?ml|\.tsx?\b|`/);
});

test('overseer - Needs you for her leaves out pull request reviews and hand-offs to an agent', () => {
  const n = { count: 5, branches: [], main: [{}, {}] as any, reviews: [{}] as any, handoffs: [{}] as any, controlRequests: [{}] as any } as NeedsYou;
  const plain = stakeholderNeedsYou(n);
  assert.deepEqual([plain.count, plain.reviews.length, plain.handoffs.length, plain.controlRequests.length, plain.main.length], [2, 0, 0, 0, 2]);
});

test('overseer - the stakeholder and the developer can open it; an agent or a stranger cannot', async () => {
  const map = await agosMap();
  const people = map.config.people!;
  assert.ok(canOversee(map, people.find((p) => p.id === 'agos')));
  assert.ok(canOversee(map, signedInPerson(map, { login: 'ATRALICE' })));
  assert.equal(canOversee(map, people.find((p) => p.id === 'claude')), false);
  assert.equal(canOversee(map, signedInPerson(map, { login: 'someone-else' })), false);
});

test('overseer - What changed names who approved each change, and the parts it touched', async () => {
  const map = await ownMap();
  const view = buildWhatChanged(map, [{ kind: 'pr', ref: '5', at: '2026-10-05T09:00:00Z', author: 'atralice', proof: true, summary: true, subjects: ['feature:sign-in', 'module:web'], approvers: ['atralice', 'someone'] }], {}, 'atralice/appmap', new Date('2026-10-01'), true);
  const [item] = view.groups[0].items;
  assert.deepEqual([item.approvedBy, item.parts], [['Antonio Tralice', 'someone'], ['Sign In']]);
});
