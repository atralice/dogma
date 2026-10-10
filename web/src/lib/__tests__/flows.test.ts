import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { featureScopes, flowsOf, loadMap, validate, type AppMap, type VirtualFS } from '@appmap/core';
import { buildFlowView, buildRoleView } from '../flows';
import { buildFeatureView } from '../glance';

const file = <T,>(data: T) => ({ file: 'x.yaml', data });

/** Two surfaces, a critical module, a role on one feature, and a flow that crosses both surfaces. */
const map: AppMap = {
  config: {
    schema_version: 5,
    name: 'bloc',
    people: [{ id: 'antonio', name: 'Antonio' }],
    audiences: [{ id: 'member', title: 'Gym members' }, { id: 'coach', title: 'Coaches' }],
  },
  surfaces: [
    file({ id: 'web', title: 'Web app', what: 'Web.' }),
    file({ id: 'email', title: 'Email', what: 'Email.' }),
  ],
  features: [
    file({ id: 'invite', surface: 'email', title: 'Invite email', what: 'An invite link.', modules: ['auth'], audiences: ['member'] }),
    file({ id: 'signup', surface: 'web', title: 'Sign up', what: 'Make an account.', modules: ['auth', 'db'], audiences: ['member'] }),
    file({ id: 'pay', surface: 'web', title: 'First payment', what: 'Pay the fee.', modules: ['billing'], audiences: ['member'] }),
    file({ id: 'gone', surface: 'web', title: 'Gone', what: 'Removed.', deprecated: true }),
  ],
  modules: [
    file({ id: 'auth', title: 'Auth', paths: ['src/auth/**'] }),
    file({ id: 'db', title: 'Database', paths: ['prisma/**'] }),
    file({ id: 'billing', title: 'Billing', paths: ['src/billing/**'] }),
  ],
  decisions: [],
  control: { developer: 'antonio', critical: [{ subject: 'module:billing', decides: 'developer', by: 'antonio', at: '2026-10-04' }] },
  tools: {},
  raw: [],
  errors: [],
  flows: [
    file({ id: 'onboarding', title: 'Onboarding', what: 'A new member joins.', reach: 'Open the invite email.', owners: ['antonio'],
      steps: [{ feature: 'invite' }, { feature: 'gone' }, { feature: 'signup' }, { feature: 'pay', optional: true }] }),
    file({ id: 'old', title: 'Old', what: 'x', steps: [{ feature: 'signup' }], deprecated: true }),
  ],
};

test('flows - a flow page lists its present features in step order, the surfaces and modules it crosses, and its risk', () => {
  const v = buildFlowView(map, 'onboarding')!;
  assert.deepEqual(v.steps.map((s) => [s.step, s.id, s.optional]), [[1, 'invite', false], [2, 'signup', false], [3, 'pay', true]]);
  assert.deepEqual(v.surfaces.map((s) => s.id), ['email', 'web']);
  assert.deepEqual(v.modules.map((z) => z.id), ['auth', 'db', 'billing']);
  assert.deepEqual(v.roles, [{ id: 'member', title: 'Gym members' }]);
  assert.equal(v.risk, '1 of 3 features are critical.');
  assert.deepEqual(v.owners, [{ id: 'antonio', name: 'Antonio' }]);
  assert.equal(buildFlowView(map, 'old'), null, 'a deprecated flow is hidden');
  assert.deepEqual(flowsOf(map).map((f) => f.id), ['onboarding']);
});

test('flows - a feature listed twice in a flow is one step, at its first place', () => {
  const twice = { ...map, flows: [file({ id: 'loop', title: 'Loop', what: 'x', steps: [{ feature: 'invite' }, { feature: 'signup' }, { feature: 'invite', optional: true }] })] };
  assert.deepEqual(buildFlowView(twice, 'loop')!.steps.map((s) => [s.step, s.id, s.optional]), [[1, 'invite', false], [2, 'signup', false]]);
  assert.deepEqual(buildFeatureView(twice, 'invite')!.groupings.flows, [{ id: 'loop', title: 'Loop', step: 1, steps: 2, optional: false }]);
});

test('flows - a role page lists the features its users see, and the flows they are in', () => {
  const v = buildRoleView(map, 'member')!;
  assert.deepEqual(v.features.map((f) => f.id), ['pay', 'invite', 'signup']);
  assert.deepEqual(v.flows, [{ id: 'onboarding', title: 'Onboarding' }]);
  assert.equal(v.risk, '1 of 3 features are critical.');
  assert.equal(buildRoleView(map, 'coach')!.risk, 'No features yet.');
  assert.equal(buildRoleView(map, 'nobody'), null);
});

test('flows - a feature page links to its flows (with the step) and roles', () => {
  const v = buildFeatureView(map, 'signup')!;
  assert.deepEqual(v.groupings.flows, [{ id: 'onboarding', title: 'Onboarding', step: 2, steps: 3, optional: false }]);
  assert.deepEqual(v.groupings.roles, [{ id: 'member', title: 'Gym members' }]);
  assert.deepEqual(buildFeatureView({ ...map, flows: [] }, 'signup')!.groupings.flows, [], 'a map with no flows');
  assert.deepEqual([...featureScopes(map, map.features[1].data)], ['feature:signup', 'surface:web', 'module:auth', 'module:db', 'flow:onboarding', 'role:member']);
});

test('flows - core loads .map/flows/*.yaml with the map; a flow file that does not parse is a load error', async () => {
  const files: Record<string, string> = {
    '.map/appmap.yaml': 'schema_version: 5\nname: bloc\n',
    '.map/surfaces/web.yaml': 'id: web\ntitle: Web\nwhat: Web.\nreach: Open it.\n',
    '.map/features/signup.yaml': 'id: signup\nsurface: web\ntitle: Sign up\nwhat: Make an account.\nreach: Open it.\nentry: [src]\n',
    '.map/flows/a.yaml': 'id: a\ntitle: A\nwhat: x\nsteps:\n  - feature: signup\n  - nope\n',
    '.map/flows/notes.txt': 'not yaml',
  };
  const fs: VirtualFS = {
    readFile: async (p) => files[p] ?? null,
    exists: async (p) => p in files,
    readDir: async (d) => Object.keys(files).filter((p) => p.startsWith(`${d}/`)).map((p) => p.slice(d.length + 1)),
  };
  const loaded = await loadMap(fs, '.map');
  assert.deepEqual(loaded.flows.map((f) => f.file), ['flows/a.yaml']);
  assert.deepEqual(buildFlowView(loaded, 'a')!.steps.map((s) => s.id), ['signup'], 'a malformed step is skipped in the views');
  assert.ok(validate(loaded).errors.some((e) => e.includes('flows/a.yaml [steps[1]]: expected { feature: <id> }')));

  files['.map/flows/broken.yaml'] = 'id: [';
  const broken = await loadMap(fs, '.map');
  assert.ok(broken.errors.some((e) => e.file === 'flows/broken.yaml' && e.fatal));
});
