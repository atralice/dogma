import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { execFileSync, spawnSync } from 'child_process';
import { agentsBlock, DECISION_RULE, workflowLines, DEFAULT_PROMPTS, fillPrompt, loadMap, promptsOf, checkAllPrompt, checkPrompt, requirementGroups, setupPrompt, compareDecisionIds, formatDecisions, parseDecisionId, gateLines, ASK_STEPS, IMPORTANT_TICKET_TEXT, PROPOSAL_STEPS, decisionLine as formatDecisionLine, formatCheck, formatIndex, formatPack, upsertAgentsBlock, AGENTS_END, AGENTS_START, PROOF_END, PROOF_START, SUMMARY_START, SUMMARY_END, USAGE_START, USAGE_END } from '@appmap/core';
import type { FeaturePack, Pack } from '@appmap/core';
import { validate, pack, check, proof, writeAgentsBlock, hookDecision, decisions, doctor, decisionPrompt, load, prompts, startStep } from '../cli-adapter.js';
import { VERSION } from '../version.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliDir = join(__dirname, '..', '..');
const cliPath = join(cliDir, 'dist', 'index.js');
const workspaceRoot = join(cliDir, '..');

type Files = Record<string, string>;

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
/** A decision file: a yes/no question in module:billing; `over` replaces top-level keys (YAML text per key). */
const dec = (n: number, over: Record<string, string> = {}) => {
  const keys: Record<string, string> = {
    uid: uid(n),
    id: `D-${n}`,
    title: `Rule ${n}`,
    question: `{ type: noul, instructions: Is rule ${n} on? }`,
    scope: 'module:billing',
    ...over,
  };
  return { [`.map/decisions/${uid(n)}.yaml`]: Object.entries(keys).map(([k, v]) => `${k}: ${v}`).join('\n') + '\n' };
};


/** A repo in a temp dir. Keys are repo-relative paths; `.map/` files are YAML text. */
function repo(files: Files): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-test-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** A valid map: one stakeholder-kept module, a custom always-ask item, a decision, and a tool catalog. */
const VALID: Files = {
  '.map/appmap.yaml': `schema_version: 5
name: bloc
github: atralice/gb
people:
  - { id: antonio, name: Antonio, role: Developer }
  - { id: agos, name: Agos, role: Owner }
  - { id: claude, name: Claude, role: Coding agent, agent: true }
apps:
  - { id: web, title: Web app }
  - { id: admin, title: Admin app }
audiences:
  - { id: trainer, title: Trainers }
  - { id: athlete, title: Athletes }
`,
  '.map/surfaces/trainer.yaml': `id: trainer
title: Trainer
what: The app for trainers.
reach: Sign in as a trainer.
appears_in: [web]
audiences: [trainer]
`,
  '.map/features/payments.yaml': `id: payments
surface: trainer
title: Membership payments
what: Trainers see who paid the gym fee.
reach: Trainer app, then Payments.
entry: [src/app/trainer/payments]
modules: [billing]
tests: [e2e/payments.spec.ts]
owners: [antonio]
`,
  '.map/features/roster.yaml': `id: roster
surface: trainer
title: Roster
what: Trainers see their athletes.
reach: Trainer app, then Roster.
entry: [src/app/trainer/roster/page.tsx]
audiences: [trainer, athlete]
`,
  '.map/features/old-export.yaml': `id: old-export
surface: trainer
title: Old export
what: A CSV export that is being removed.
deprecated: true
`,
  '.map/nodes/roster.yaml': 'id: roster\nkind: screen\nsurface: trainer\ntitle: Roster\nfeature: roster\n',
  '.map/nodes/payments.yaml': 'id: payments\nkind: screen\nsurface: trainer\ntitle: Payments\nfeature: payments\n',
  '.map/nodes/old-export.yaml': 'id: old-export\nkind: screen\nsurface: trainer\ntitle: Old export\nfeature: old-export\n',
  '.map/modules/billing.yaml': `id: billing
title: Billing library
paths: [src/lib/billing/**]
owners: [agos]
`,
  '.map/modules/admin.yaml': `id: admin
title: Admin tools
paths: [src/admin/**]
owners: [agos]
`,
  [`.map/decisions/${U1}.yaml`]: `uid: ${U1}
id: D-1
title: Grace period
question:
  type: choice
  instructions: How long does a membership stay active after the due date?
  criteria: { five-days: Five days., none: No grace period. }
scope: module:billing
answer: { value: five-days, by: agos, at: 2026-10-05, recorded_by: antonio, said: { lang: es, text: Cinco días de gracia, siempre. } }
`,
  [`.map/decisions/${U2}.yaml`]: `uid: ${U2}
id: D-2
title: Reps per set
question: { type: noul, instructions: Can each set in a block have its own number of reps? }
scope: global
answer: { value: "yes", by: agos, at: 2026-10-05 }
`,
  '.map/control.yaml': `developer: antonio
stakeholder: agos
critical:
  - { subject: module:billing, decides: stakeholder, by: agos, recorded_by: antonio, at: 2026-10-05 }
  - { subject: module:admin, decides: off-limits, by: agos, recorded_by: antonio, at: 2026-10-05 }
always_ask:
  - id: workout-screen
    text: The change alters what members see on their workout screen.
    by: agos
    recorded_by: antonio
    at: 2026-10-05
`,
  '.map/tools.yaml': `tools:
  - id: test-db
    name: Test database
    kind: database
    reaches: The local test database
    mode: read
    who: agents
    how: Run psql "$DATABASE_URL" after you load .env.test
    env: [DATABASE_URL]
    status: granted
    granted_by: antonio
    granted_at: 2026-10-05
  - id: preview
    name: Railway preview
    kind: environment
    reaches: A preview of the pull request
    mode: read
    who: agents
    how: Open the preview URL from the pull request
    status: missing
proof:
  tests: pnpm test
  preview: preview
`,
  'src/app/trainer/payments/page.tsx': 'export default 1;\n',
  'src/app/trainer/roster/page.tsx': 'export default 1;\n',
  'src/lib/billing/cycle.ts': 'export const x = 1;\n',
  'src/admin/tools.ts': 'export const y = 1;\n',
  'src/lib/other/helper.ts': 'export const z = 1;\n',
  'e2e/payments.spec.ts': 'test("payments", () => {});\n',
};

/** VALID with some files replaced (a `null` value removes the file). */
function variant(changes: Record<string, string | null>): string {
  const files: Files = { ...VALID };
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete files[k];
    else files[k] = v;
  }
  return repo(files);
}

const has = (list: string[], text: string) => list.some(e => e.includes(text));

test('validate - valid map passes and lists code that is not mapped yet', async () => {
  const result = await validate(repo(VALID));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, ['control.yaml [critical[1]]: "module:admin" is critical but has no e2e tests (list them in the tests of a feature, or of a flow it is a step of)']);
  assert.deepEqual(result.unmapped, ['src/lib/other/helper.ts']);
});

test('validate - real AppMap map (smoke test)', async () => {
  const result = await validate(workspaceRoot);
  assert.deepEqual(result.errors, [], result.errors.join('\n'));
});

test('validate - a v3 map gets a migration message', async () => {
  const result = await validate(repo({ '.map/appmap.yaml': 'schema_version: 3\nname: old\nmodes: [eng]\n' }));
  assert.equal(result.errors.length, 1);
  assert.ok(has(result.errors, 'schema v3 map. Migrate it to v5'));
});

/** The valid map in schema v4 words: areas of the code in zones/, `zones:` on features, `zone:` subjects and scopes. */
function asV4(files: Files): Files {
  return Object.fromEntries(
    Object.entries(files).map(([path, content]) => {
      if (!path.startsWith('.map/')) return [path, content];
      const text = content.replace('schema_version: 5', 'schema_version: 4').replace(/\bmodules: \[/g, 'zones: [').replace(/\bmodule:/g, 'zone:');
      return [path.replace('.map/modules/', '.map/zones/'), text];
    })
  );
}

test('validate - a v4 map loads in v5 words and gets a migration message', async () => {
  const root = repo(asV4(VALID));
  const { map } = await load(root);
  assert.equal(map.config.schema_version, 4);
  assert.deepEqual(map.modules.map(m => m.data.id).sort(), ['admin', 'billing']);
  assert.deepEqual(map.features.find(f => f.data.id === 'payments')?.data.modules, ['billing']);
  assert.ok(map.control.critical?.some(m => m.subject === 'module:billing'), 'zone:billing reads as module:billing');
  assert.ok(map.decisions.some(d => d.data.scope === 'module:billing'), 'a zone: scope reads as module:');
  const result = await validate(root);
  assert.deepEqual(result.errors.filter(e => !e.includes('schema v4 map')), [], 'the only error is the migration');
  assert.ok(has(result.errors, 'schema v4 map. Migrate it to v5'));
  const { result: checked } = await check(root, ['src/lib/billing/cycle.ts']);
  assert.equal(checked.verdict, 'ask', 'control still applies to a v4 map');
});

test('validate - a present feature needs reach and entry; a deprecated one does not', async () => {
  const result = await validate(variant({ '.map/features/roster.yaml': 'id: roster\nsurface: trainer\ntitle: Roster\nwhat: Trainers see athletes.\n' }));
  assert.ok(has(result.errors, 'roster.yaml [reach]: missing'));
  assert.ok(has(result.errors, 'roster.yaml [entry]: missing'));
  assert.ok(!has(result.errors, 'old-export.yaml'));
});

test('validate - drift: missing entry files and module globs that match nothing', async () => {
  const result = await validate(variant({ 'src/app/trainer/roster/page.tsx': null, 'src/admin/tools.ts': null }));
  assert.ok(has(result.errors, 'roster.yaml [entry]: "src/app/trainer/roster/page.tsx" does not exist (drift'));
  assert.ok(has(result.errors, 'admin.yaml [paths]: "src/admin/**" matches no file (drift'));
});

test('validate - drift in a git repo: a deleted entry file fails before the deletion is committed', async () => {
  const root = repo(VALID);
  const git = (...args: string[]) => execFileSync('git', ['-C', root, ...args], { stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'map');
  assert.deepEqual((await validate(root)).errors, []);
  rmSync(join(root, 'src/app/trainer/roster/page.tsx'));
  assert.ok(has((await validate(root)).errors, 'roster.yaml [entry]: "src/app/trainer/roster/page.tsx" does not exist (drift'));
});

test('validate - unknown references', async () => {
  const result = await validate(
    variant({
      '.map/features/roster.yaml': `id: roster
surface: nowhere
title: Roster
what: Trainers see athletes.
reach: Trainer app.
entry: [src/app/trainer/roster/page.tsx]
modules: [missing-module]
owners: ['@antonio']
`,
      [`.map/decisions/${uid(9)}.yaml`]: `uid: ${uid(9)}\nid: D-9\ntitle: Bad\nquestion: { type: noul, instructions: Is it bad? }\nscope: feature:ghost\nanswer: { value: "yes", by: nobody, at: 2026-10-05 }\n`,
    })
  );
  assert.ok(has(result.errors, 'unknown surface "nowhere"'));
  assert.ok(has(result.errors, 'unknown module "missing-module"'));
  assert.ok(has(result.errors, 'unknown person "@antonio"'));
  assert.ok(has(result.errors, '[answer.by]: unknown person "nobody"'));
  assert.ok(has(result.errors, '[scope]: unknown feature "ghost"'));
});

test('validate - v3 fields are warnings with a hint', async () => {
  const result = await validate(
    variant({ '.map/modules/billing.yaml': 'id: billing\nkind: package\ntitle: Billing\npaths: [src/lib/billing/**]\nstatus: building\n' })
  );
  assert.deepEqual(result.errors, []);
  assert.ok(has(result.warnings, 'billing.yaml [kind]: unknown field: modules have no kind'));
  assert.ok(has(result.warnings, 'billing.yaml [status]: unknown field: v4 stores no work status'));
});

test('validate - control records need valid deciders, people and dates; defaults are fixed', async () => {
  const result = await validate(
    variant({
      '.map/control.yaml': `developer: antonio
critical:
  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-05 }
  - { subject: module:billing, decides: maybe, by: agos, at: yesterday }
always_ask:
  - { id: money, text: Money changes., by: agos, at: 2026-10-05 }
  - { id: extra, text: Something., at: 2026-10-05 }
`,
    })
  );
  assert.ok(has(result.errors, 'critical[0].decides]: no stakeholder recorded'));
  assert.ok(has(result.errors, '"module:billing" is marked twice'));
  assert.ok(has(result.errors, 'critical[1].decides]: expected one of'));
  assert.ok(has(result.errors, 'critical[1].at]: missing or not a YYYY-MM-DD date'));
  assert.ok(has(result.errors, '"money" is a built-in item'));
  assert.ok(has(result.errors, 'always_ask[1].by]: missing required field'));
});

test('validate - a critical area with no owner is a warning; elsewhere no owner is normal', async () => {
  const result = await validate(variant({ '.map/modules/billing.yaml': 'id: billing\ntitle: Billing library\npaths: [src/lib/billing/**]\n' }));
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings.filter(w => w.includes('critical[0]')), ['control.yaml [critical[0]]: "module:billing" is critical but has no owner yet']);
});

test('validate - e2e tests: listed files must exist; a critical area with no e2e tests is a warning', async () => {
  const drift = await validate(variant({ 'e2e/payments.spec.ts': null }));
  assert.ok(has(drift.errors, 'payments.yaml [tests]: "e2e/payments.spec.ts" does not exist (drift'));

  const glob = await validate(variant({ '.map/features/payments.yaml': VALID['.map/features/payments.yaml'].replace('e2e/payments.spec.ts', 'e2e/*.spec.ts') }));
  assert.ok(has(glob.errors, 'payments.yaml [tests]: "e2e/*.spec.ts" must be a plain file or directory path'));

  const none = await validate(variant({ '.map/features/payments.yaml': VALID['.map/features/payments.yaml'].replace('tests: [e2e/payments.spec.ts]\n', '') }));
  assert.deepEqual(none.errors, []);
  assert.ok(has(none.warnings, '"module:billing" is critical but has no e2e tests'));
  assert.ok(has(none.warnings, '"module:admin" is critical but has no e2e tests'));
});

test('validate - only the global owner answers global decisions', async () => {
  const result = await validate(
    variant({ [`.map/decisions/${U2}.yaml`]: `uid: ${U2}\nid: D-2\ntitle: Reps\nquestion: { type: noul, instructions: Do reps vary? }\nscope: global\nanswer: { value: "yes", by: antonio, at: 2026-10-05 }\n` })
  );
  assert.ok(has(result.errors, '[answer.by]: only the global owner (agos)'));
});

test('validate - credential-like values fail; variable names pass', async () => {
  const token = 'ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8';
  const result = await validate(
    variant({
      '.map/tools.yaml': `tools:
  - id: db
    name: Database
    kind: database
    reaches: postgres://admin:hunter22@db.example.com/app
    mode: read
    who: agents
    how: Use token ${token}
    env: [DATABASE_URL, database_url]
    status: missing
`,
    })
  );
  assert.ok(has(result.errors, 'tools.yaml [tools[0].reaches]: looks like a URL with a password'));
  assert.ok(has(result.errors, 'tools.yaml [tools[0].how]: looks like a GitHub token'));
  assert.ok(has(result.errors, '"database_url" is not a variable name'));
  assert.ok(!has(result.errors, '"DATABASE_URL"'));
});

test('validate - apps and audiences must be declared in appmap.yaml', async () => {
  const result = await validate(
    variant({ '.map/surfaces/trainer.yaml': 'id: trainer\ntitle: Trainer\nwhat: For trainers.\nreach: Sign in.\nappears_in: [mobile]\naudiences: [Trainer]\n' })
  );
  assert.ok(has(result.errors, 'trainer.yaml [appears_in]: unknown app "mobile" (add it to apps in appmap.yaml)'));
  assert.ok(has(result.errors, 'trainer.yaml [audiences]: unknown audience "Trainer"'));
});

test('validate - flows: a valid flow passes; steps name nodes in order (D-42)', async () => {
  const ok = await validate(variant({ '.map/flows/first-week.yaml': 'id: first-week\ntitle: First week\nwhat: A trainer adds an athlete and gets paid.\nsteps:\n  - node: roster\n  - { node: payments, optional: true }\nowners: [antonio]\n' }));
  assert.deepEqual(ok.errors, []);
  const bad = await validate(
    variant({
      '.map/flows/first-week.yaml': 'id: week-one\ntitle: First week\nsteps:\n  - node: roster\n  - node: nope\n  - roster\n  - { node: old-export, optional: maybe }\n  - node: roster\n  - feature: roster\nowners: [ghost]\ntests: [e2e/x.spec.ts]\n',
      '.map/flows/empty.yaml': 'id: empty\ntitle: Empty\nwhat: Nothing yet.\nsteps: []\n',
    })
  );
  assert.ok(has(bad.errors, 'flows/first-week.yaml: id "week-one" does not match filename "first-week"'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [what]: missing required field'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [steps[1].node]: unknown node "nope"'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [steps[2]]: expected { node: <id> }'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [steps[3].optional]: expected true or false'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [owners[0]]: unknown person "ghost"'));
  assert.ok(has(bad.errors, 'flows/empty.yaml [steps]: missing'));
  assert.ok(has(bad.warnings, 'flows/first-week.yaml [steps[3].node]: the feature of node "old-export" is deprecated'));
  assert.ok(has(bad.warnings, 'flows/first-week.yaml [steps[4].node]: node "roster" is already a step'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [steps[5].feature]: a step names a node of the app map (D-42)'));
  assert.ok(has(bad.errors, 'flows/first-week.yaml [tests]: "e2e/x.spec.ts" does not exist (drift'));
  // A map that does not load reports its own error, not one "unknown feature" per step.
  const broken = await validate(repo({ '.map/appmap.yaml': 'schema_version: 3\nname: old\n', '.map/flows/f.yaml': 'id: f\ntitle: F\nwhat: x\nsteps: [{ feature: a }]\n' }));
  assert.equal(broken.errors.length, 1);
  assert.ok(has(broken.errors, 'schema v3 map'));
  const secret = await validate(variant({ '.map/flows/s.yaml': 'id: s\ntitle: S\nwhat: x\nreach: ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nsteps: [{ node: roster }]\n' }));
  assert.ok(has(secret.errors, 'flows/s.yaml [reach]: looks like'));
  // Core loads flows like the other kinds: a flow file that does not parse is a load error.
  const unparsable = await validate(variant({ '.map/flows/x.yaml': 'id: [' }));
  assert.ok(has(unparsable.errors, 'flows/x.yaml:'));
  const dup = await validate(variant({ '.map/flows/a.yaml': 'id: a\ntitle: A\nwhat: x\nsteps: [{ node: roster }]\n', '.map/flows/b.yaml': 'id: a\ntitle: B\nwhat: x\nsteps: [{ node: roster }]\n' }));
  assert.ok(has(dup.errors, 'flows/b.yaml [id]: duplicate id "a"'));
});

test('validate - flow or internal: with flows, each present feature is a step or internal (D-145-4, D-148-1)', async () => {
  const flow = (steps: string) => ({ '.map/flows/week.yaml': `id: week\ntitle: Week\nwhat: A trainer adds an athlete.\nsteps: [${steps}]\n` });
  // No flow: no check.
  assert.ok(!has((await validate(variant({}))).errors, 'in no flow'));
  // A flow that misses payments: an error on payments only; old-export is deprecated.
  const missing = await validate(variant(flow('{ node: roster }')));
  assert.deepEqual(missing.errors.filter(e => e.includes('in no flow')), ['features/payments.yaml [internal]: the feature is in no flow: make a node of it a step of a flow, or set `internal: true`']);
  // internal: true passes, and must be a boolean.
  const internal = (v: string) => ({ ...flow('{ node: roster }'), '.map/features/payments.yaml': VALID['.map/features/payments.yaml'] + `internal: ${v}\n` });
  assert.ok(!has((await validate(variant(internal('true')))).errors, 'in no flow'));
  assert.ok(!has((await validate(variant(internal('true')))).warnings, 'unknown field'));
  assert.ok(has((await validate(variant(internal('yes')))).errors, 'features/payments.yaml [internal]: must be true or false'));
  // A deprecated flow does not count.
  const old = await validate(variant({ '.map/flows/week.yaml': 'id: week\ntitle: Week\nwhat: x\ndeprecated: true\nsteps: [{ node: roster }]\n' }));
  assert.ok(!has(old.errors, 'in no flow'));
});

const FIRST_WEEK = { '.map/flows/first-week.yaml': 'id: first-week\ntitle: First week\nwhat: A trainer adds an athlete and gets paid.\nreach: Sign in as a trainer.\nsteps:\n  - node: roster\n  - { node: payments, optional: true }\n  - node: old-export\nowners: [antonio]\n' };

test('pack - flows: a feature lists its flows; flow:<id> packs its steps; the index lists flows', async () => {
  const root = variant(FIRST_WEEK);
  const roster = await pack(root, 'roster');
  const rp = roster.result as FeaturePack;
  assert.deepEqual(rp.flows, [{ id: 'first-week', title: 'First week', step: 1, steps: 2, optional: false }], 'a deprecated feature is not a step');
  assert.ok(formatPack(roster.map, rp).includes('Flows: First week (flow:first-week, step 1 of 2)'));
  assert.ok(formatPack(roster.map, (await pack(root, 'payments')).result as FeaturePack).includes('First week (flow:first-week, step 2 of 2, optional)'));

  for (const target of ['flow:first-week', 'first-week']) {
    const { map, result } = await pack(root, target);
    if (result.type !== 'flow') return assert.fail('expected a flow pack');
    assert.deepEqual(result.steps.map(s => [s.feature.id, s.optional, s.critical]), [['roster', false, false], ['payments', true, true]]);
    assert.equal(result.control.decides, 'stakeholder', 'a flow inherits the marks of its steps');
    assert.deepEqual(result.coverage, { tests: ['e2e/payments.spec.ts'], features: 2, covered: 1, flows: [] });
    const text = formatPack(map, result);
    assert.ok(text.startsWith('# First week (flow:first-week)'));
    assert.ok(text.includes('1. roster: Roster. Reach: Trainer app, then Roster.'));
    assert.ok(text.includes('2. payments: Membership payments [optional] [critical]. Reach: Trainer app, then Payments.'));
    assert.ok(text.includes('Owners: Antonio, Developer'));
    assert.ok(text.includes('E2E tests: 1 of 2 features'));
  }
  await assert.rejects(() => pack(root, 'flow:nope'), /Not found: flow:nope/);

  const { map, result } = await pack(root, null);
  if (result.type !== 'index') return assert.fail('expected the index');
  assert.deepEqual(result.flows.map(f => [f.flow.id, f.critical, f.steps]), [['first-week', true, ['roster', 'payments']]]);
  assert.ok(formatIndex(map, result).includes('- first-week: First week [critical]. Steps: roster, payments'));
  assert.ok((await proof(root, ['flow:first-week'])).includes('**Parts:** First week (flow:first-week)'));
});

test('flows - e2e tests: a flow lists tests that must exist; each feature in the flow counts as covered (D-25)', async () => {
  // roster has no tests of its own. The flow's test walks roster and payments.
  const flow = 'id: first-week\ntitle: First week\nwhat: A trainer adds an athlete and gets paid.\nreach: Sign in as a trainer.\nsteps:\n  - node: roster\n  - { node: payments, optional: true }\ntests: [e2e/first-week.spec.ts]\n';
  const missing = await validate(variant({ '.map/flows/first-week.yaml': flow }));
  assert.ok(has(missing.errors, 'flows/first-week.yaml [tests]: "e2e/first-week.spec.ts" does not exist (drift'));
  const glob = await validate(variant({ '.map/flows/first-week.yaml': flow.replace('e2e/first-week.spec.ts', 'e2e/*.spec.ts') }));
  assert.ok(has(glob.errors, 'flows/first-week.yaml [tests]: "e2e/*.spec.ts" must be a plain file or directory path'));

  const root = variant({ '.map/flows/first-week.yaml': flow, 'e2e/first-week.spec.ts': 'test("first week", () => {});\n' });
  const ok = await validate(root);
  assert.deepEqual(ok.errors, []);
  assert.ok(!has(ok.warnings, 'first-week.yaml [tests]'));

  const roster = await pack(root, 'roster');
  assert.deepEqual((roster.result as FeaturePack).coverage, { tests: ['e2e/first-week.spec.ts'], features: 1, covered: 1, flows: [{ id: 'first-week', tests: ['e2e/first-week.spec.ts'] }] });
  assert.ok(formatPack(roster.map, roster.result as FeaturePack).includes('E2E tests: e2e/first-week.spec.ts (flow first-week)'));
  const payments = await pack(root, 'payments');
  assert.deepEqual((payments.result as FeaturePack).coverage.tests, ['e2e/payments.spec.ts', 'e2e/first-week.spec.ts'], 'its own tests and the flow tests');

  const fl = await pack(root, 'flow:first-week');
  if (fl.result.type !== 'flow') return assert.fail('expected a flow pack');
  assert.deepEqual(fl.result.coverage, { tests: ['e2e/payments.spec.ts', 'e2e/first-week.spec.ts'], features: 2, covered: 2, flows: [{ id: 'first-week', tests: ['e2e/first-week.spec.ts'] }] });
  assert.ok(formatPack(fl.map, fl.result).includes('E2E tests: 2 of 2 features; flow tests: e2e/first-week.spec.ts (first-week)'));

  const { map, result } = await pack(root, null);
  if (result.type !== 'index') return assert.fail('expected the index');
  assert.deepEqual(result.coverage, { features: 2, covered: 2, gaps: ['module:admin'] });
  const text = formatIndex(map, result);
  assert.ok(text.includes('- first-week: First week [critical]. Steps: roster, payments. E2E tests: e2e/first-week.spec.ts'));
  assert.ok(text.includes("E2E tests: 2 of 2 features have e2e tests (their own, or a flow's)."));

  // A flow test covers a critical module through its features: module:billing loses its own tests here, the flow keeps it covered.
  const viaFlow = variant({
    '.map/flows/first-week.yaml': flow,
    'e2e/first-week.spec.ts': 'test("first week", () => {});\n',
    '.map/features/payments.yaml': VALID['.map/features/payments.yaml'].replace('tests: [e2e/payments.spec.ts]\n', ''),
  });
  const gaps = await validate(viaFlow);
  assert.ok(!has(gaps.warnings, '"module:billing" is critical but has no e2e tests'));

  // A deprecated flow covers nothing.
  const old = variant({ '.map/flows/first-week.yaml': `${flow}deprecated: true\n`, 'e2e/first-week.spec.ts': 'x\n' });
  assert.deepEqual(((await pack(old, 'roster')).result as FeaturePack).coverage, { tests: [], features: 1, covered: 0, flows: [] });
});

test('check - lists the flows of each file; flows add no marks', async () => {
  const root = variant(FIRST_WEEK);
  const { map, result } = await check(root, ['src/app/trainer/roster/page.tsx', 'src/lib/other/helper.ts']);
  assert.equal(result.verdict, 'go', 'roster is in a critical flow, but a flow gives context only');
  assert.deepEqual(result.files.map(f => f.flows.map(x => x.id)), [['first-week'], []]);
  assert.ok(formatCheck(map, result).includes('- src/app/trainer/roster/page.tsx: feature roster, surface trainer, flow first-week. not critical'));
});

test('decisions - scope flow:<id> and role:<id>: validate checks them, and the packs of their features carry them', async () => {
  const root = variant({
    ...FIRST_WEEK,
    ...dec(3, { scope: 'flow:first-week' }),
    ...dec(4, { scope: 'role:athlete' }),
  });
  assert.deepEqual((await validate(root)).errors, []);
  const roster = (await pack(root, 'roster')).result as Pack;
  assert.deepEqual(roster.decisions.map(d => d.id).sort(), ['D-2', 'D-3', 'D-4'], 'roster is in the flow and athletes see it');
  const payments = (await pack(root, 'payments')).result as Pack;
  assert.deepEqual(payments.decisions.map(d => d.id).sort(), ['D-1', 'D-2', 'D-3'], 'only trainers see payments');
  const flow = (await pack(root, 'flow:first-week')).result as Pack;
  assert.deepEqual(flow.decisions.map(d => d.id).sort(), ['D-2', 'D-3'], 'like a surface pack: its own decisions and those on its features');
  // A flow decision waits for the stakeholder when a step is critical; a role decision waits for the developer.
  const open = await decisions(root, null);
  assert.ok(has(open.current.filter(d => d.id === 'D-3').map(d => formatDecisionLine(open.map, d)), 'waiting for Agos'));
  assert.ok(has(open.current.filter(d => d.id === 'D-4').map(d => formatDecisionLine(open.map, d)), 'waiting for Antonio'));

  const bad = await validate(variant({ ...dec(3, { scope: 'flow:nope' }), ...dec(4, { scope: 'role:Trainer' }), ...dec(5, { scope: 'team:x' }) }));
  assert.ok(has(bad.errors, `${uid(3)}.yaml [scope]: unknown flow "nope"`));
  assert.ok(has(bad.errors, `${uid(4)}.yaml [scope]: unknown role "Trainer" (a role is an audience id`));
  assert.ok(has(bad.errors, `${uid(5)}.yaml [scope]: invalid scope "team:x", expected surface:<id>, feature:<id>, module:<id>, flow:<id> or role:<id>`));
  // Control marks still take surfaces, features and modules only.
  const mark = await validate(variant({ ...FIRST_WEEK, '.map/control.yaml': VALID['.map/control.yaml'].replace('subject: module:admin', 'subject: flow:first-week') }));
  assert.ok(has(mark.errors, 'control.yaml [critical[1]]: invalid subject "flow:first-week"'));
});

test('decisions - a chain keeps history; only its head counts; open questions wait for their assignee', async () => {
  const root = variant({
    ...dec(3, {
      supersedes: U1,
      question: '{ type: choice, instructions: How long does a membership stay active after the due date?, criteria: { seven-days: Seven days., none: No grace period. } }',
      answer: '{ value: seven-days, by: agos, at: 2026-11-01, why: Members asked for more time. }',
    }),
    ...dec(4, { proposed: '{ value: "yes", by: claude, at: 2026-10-06, why: It is faster. }', scope: 'feature:roster' }),
  });
  assert.deepEqual((await validate(root)).errors, []);
  const { current } = await decisions(root, null);
  assert.deepEqual(current.map(d => d.id).sort(), ['D-2', 'D-3', 'D-4']);
  const { chain } = await decisions(root, 'd-1');
  assert.deepEqual(chain?.map(d => d.id), ['D-1', 'D-3']);

  const { map, result } = await pack(root, 'payments');
  const text = formatPack(map, result as FeaturePack);
  assert.ok(text.includes('D-3 Rule 3: Seven days. Why: Members asked for more time. (Agos, 2026-11-01)'));
  assert.ok(!text.includes('Five days'), 'the pack holds only the head of the chain');
  const roster = formatPack(map, (await pack(root, 'roster')).result as FeaturePack);
  assert.ok(roster.includes('## Open questions'));
  assert.ok(roster.includes('D-4 Rule 4: OPEN, waiting for Antonio. Is rule 4 on? Proposed by Claude: Yes.'));
});

test('decisions - answers must fit the question; links must not fork, loop or go back in time; agents never answer', async () => {
  const result = await validate(
    variant({
      ...dec(3, { supersedes: U1, answer: '{ value: "yes", by: agos, at: 2026-10-06 }' }),
      ...dec(4, { supersedes: U1 }),
      ...dec(5, { supersedes: '99999999-9999-4999-8999-999999999999' }),
      ...dec(6, { supersedes: uid(7) }),
      ...dec(7, { supersedes: uid(6) }),
      ...dec(8, { supersedes: uid(3), answer: '{ value: "no", by: agos, at: 2026-01-01 }' }),
      ...dec(10, { answer: '{ value: "yes", by: claude, at: 2026-10-05 }' }),
      ...dec(11, { answer: '{ value: maybe, by: agos, at: 2026-10-05 }' }),
      ...dec(12, { question: '{ type: choice, instructions: Pick one?, criteria: { only: One. } }' }),
    })
  );
  assert.ok(has(result.errors, '[supersedes]: D-1 is already replaced by D-3 (a chain cannot fork)'));
  assert.ok(has(result.errors, '[supersedes]: unknown decision uid'));
  assert.ok(has(result.errors, 'the supersedes links loop'));
  assert.ok(has(result.errors, '[answer.at]: is before the answer it replaces (D-3, 2026-10-06)'));
  assert.ok(has(result.errors, '[answer.by]: claude is an agent'));
  assert.ok(has(result.errors, '[answer.value]: "maybe" is not an answer to this question (expected one of: yes, no)'));
  assert.ok(has(result.errors, '[question.criteria]: a choice needs at least two options'));
});

test('decisions - ids are D-numbers and unique; uids are UUIDs', async () => {
  const result = await validate(
    variant({
      [`.map/decisions/${uid(20)}.yaml`]: `uid: ${uid(20)}\nid: D-1\ntitle: Dup\nquestion: { type: noul, instructions: Dup? }\nscope: global\n`,
      '.map/decisions/not-a-uuid.yaml': 'uid: not-a-uuid\nid: dec-1\ntitle: Bad\nquestion: { type: noul, instructions: Bad? }\nscope: global\n',
    })
  );
  assert.ok(has(result.errors, '[id]: duplicate id "D-1"'));
  assert.ok(has(result.errors, 'not-a-uuid.yaml [uid]: missing, or not a UUID'));
  assert.ok(has(result.errors, 'not-a-uuid.yaml [id]: missing, or not like D-12'));
});

test('decisions - ticket ids D-{ticket}-{n} and raised_in: validate checks the form, duplicates and the URL; lists sort both forms', async () => {
  const issue = (n: number) => `https://github.com/atralice/gb/issues/${n}`;
  const ok = await validate(
    variant({
      ...dec(30, { id: 'D-43-1', raised_in: issue(43) }),
      ...dec(31, { id: 'D-43-2', raised_in: issue(43) }),
      ...dec(32, { id: 'D-ENG-123-1', raised_in: 'https://linear.app/bloc/issue/ENG-123/x' }),
      ...dec(33, { id: 'D-9-1', raised_in: issue(9) }),
    })
  );
  assert.deepEqual(ok.errors, []);
  assert.ok(!ok.warnings.some(w => w.includes('raised_in')));

  const bad = await validate(
    variant({
      ...dec(30, { id: 'D-43-1', raised_in: issue(43) }),
      ...dec(31, { id: 'D-43-1', raised_in: issue(43) }),
      ...dec(32, { id: 'D-44-1' }),
      ...dec(34, { id: 'D-eng-1-1' }),
      ...dec(35, { raised_in: 'issue 12' }),
    })
  );
  assert.ok(has(bad.errors, '[id]: duplicate id "D-43-1"'));
  assert.ok(has(bad.warnings, '[raised_in]: missing: D-44-1 was raised in ticket 44'));
  assert.ok(has(bad.errors, '[id]: missing, or not like D-12, D-43-1 (ticket 43) or D-ENG-123-1'));
  assert.ok(has(bad.errors, '[raised_in]: must be the URL of the ticket that raised the decision'));

  const ids = ['D-ENG-123-1', 'D-43-2', 'D-10', 'D-9-1', 'D-43-1', 'D-2', 'D-ENG-7-1'];
  assert.deepEqual([...ids].sort(compareDecisionIds), ['D-2', 'D-10', 'D-9-1', 'D-43-1', 'D-43-2', 'D-ENG-7-1', 'D-ENG-123-1']);
  assert.deepEqual(parseDecisionId('D-ENG-123-1'), { ticket: 'ENG-123', n: 1 });
  assert.deepEqual(parseDecisionId('D-12'), { ticket: undefined, n: 12 });

  const root = variant({ ...dec(30, { id: 'D-43-1', raised_in: issue(43) }), ...dec(31, { id: 'D-3' }) });
  const { map, current } = await decisions(root, null);
  const text = formatDecisions(map, current);
  assert.ok(text.indexOf('D-3 Rule 31') < text.indexOf('D-43-1 Rule 30'));
  // The CLI on its own names the file of each decision (#147).
  assert.ok(text.includes(`(.map/decisions/${uid(31)}.yaml)`));
  assert.equal((await decisions(root, 'd-43-1')).chain?.[0].id, 'D-43-1');
});

test('decisions - a decision card: each option with gain, cost, when, example and cost to reverse; refused options keep the reason', async () => {
  const choice = `{ type: choice, instructions: Should archived clients show in search?, criteria: { hide: Hide them., show: Show them marked archived. } }`;
  const card = (reverse = 'easy') => `{ gain: A short search., cost: Old history is harder to find., when: Clients rarely come back., example: A coach sees only active clients., reverse: { cost: ${reverse}, why: It is a filter. } }`;
  const proposed = '{ value: hide, by: claude, at: 2026-10-05, why: Most clients do not come back. }';
  const ok = await validate(variant(dec(40, { question: choice, proposed, options: `{ hide: ${card()}, show: ${card('some-work')} }` })));
  assert.deepEqual(ok.errors, []);
  assert.ok(!ok.warnings.some(w => w.includes('[options')));

  const bad = await validate(
    variant({
      ...dec(40, { question: choice, proposed, options: `{ hide: ${card('never')}, maybe: ${card()} }` }),
      ...dec(41, { question: choice, proposed }),
      ...dec(42, { question: choice, answer: '{ value: hide, by: agos, at: 2026-10-06 }', refused: '[{ value: hide, why: No., by: agos, at: 2026-10-06 }, { value: show, by: claude, at: 2026-10-06 }]' }),
    })
  );
  assert.ok(has(bad.errors, '[options.hide.reverse.cost]: expected one of: easy, some-work, hard'));
  const comma = await validate(variant(dec(40, { question: choice, options: `{ hide: { gain: a, cost: b, when: c, example: d, reverse: { cost: easy, why: x, y } }, show: ${card()} }` })));
  assert.ok(has(comma.warnings, '[options.hide.reverse.y]: unknown field (quote text that has a comma)'));
  assert.ok(has(bad.errors, '[options.maybe]: "maybe" is not an option of this question'));
  assert.ok(has(bad.warnings, '[options]: no card for option "show"'));
  assert.ok(has(bad.warnings, '[options]: an agent proposal has no decision card'));
  assert.ok(has(bad.errors, '[refused[0].value]: the answer cannot be a refused option'));
  assert.ok(has(bad.errors, '[refused[1].why]: missing: the reason the person gave'));
  assert.ok(has(bad.errors, '[refused[1].by]: claude is an agent: only a person refuses an option'));

  // A refusal alone keeps the gate failing: the code needs an answer to match. Packs tell agents not to propose it again.
  const refusal = '[{ value: hide, why: Coaches need old history., by: agos, at: 2026-10-06 }]';
  const root = variant(dec(40, { question: choice, proposed, options: `{ hide: ${card()}, show: ${card()} }`, refused: refusal }));
  const { map, current } = await decisions(root, null);
  assert.equal(gateLines(map).length, 1);
  const answered = variant(dec(40, { question: choice, proposed, refused: refusal, answer: '{ value: show, by: agos, at: 2026-10-06 }' }));
  assert.deepEqual(gateLines((await decisions(answered, null)).map), []);
  assert.ok(formatDecisionLine(map, current.find(d => d.id === 'D-40')!).includes('Refused: Hide them. (Agos: Coaches need old history.). Do not propose it again.'));
  // The Phase 1 minimal entry stays valid: no card for a decision a person recorded.
  assert.deepEqual((await validate(variant(dec(43, { answer: '{ value: "yes", by: agos, at: 2026-10-06, why: Confirmed by Agos. }' })))).errors, []);
});

test('decisions - a session prompt for open questions, filtered by assignee', async () => {
  const root = variant({
    ...dec(4, { proposed: '{ value: "yes", by: claude, at: 2026-10-06, why: It is faster. }', scope: 'feature:roster' }),
    ...dec(5, { scope: 'module:billing' }),
  });
  const all = await decisionPrompt(root);
  assert.ok(all.startsWith('Help me decide open AppMap decisions in atralice/gb.'));
  assert.ok(all.includes(`1. D-4 Rule 4 (scope feature:roster; file .map/decisions/${uid(4)}.yaml)`));
  assert.ok(all.includes('Options: "yes" = Yes | "no" = No'));
  assert.ok(all.includes('Suggested by Claude: Yes. Their reason: It is faster.'));
  assert.ok(all.includes('Never answer for me; a skipped question stays open.'));
  // module:billing is kept by the stakeholder (agos); feature:roster is the developer's (antonio).
  const agos = await decisionPrompt(root, 'agos');
  assert.ok(agos.includes('D-5') && !agos.includes('D-4'));
  assert.ok(agos.includes('I am Agos.') && agos.includes('by: agos'));
  assert.equal(await decisionPrompt(repo(VALID), 'agos'), 'No open questions wait for agos.');
});

test('decisions - follow_up links the ticket for the code change, and must be a URL', async () => {
  const root = variant({
    ...dec(3, { answer: '{ value: "yes", by: agos, at: 2026-10-06 }', follow_up: 'https://github.com/atralice/gb/issues/27' }),
    ...dec(4, { follow_up: 'see the ticket' }),
  });
  const result = await validate(root);
  assert.ok(has(result.errors, '[follow_up]: must be the URL of the ticket'));
  const { map, result: p } = await pack(root, 'payments');
  assert.ok(formatPack(map, p as FeaturePack).includes('D-3 Rule 3: Yes (Agos, 2026-10-06) Code change: https://github.com/atralice/gb/issues/27. While that ticket is open, the code may not follow this answer yet.'));
  assert.ok((await decisionPrompt(root)).includes('If an answer needs a code change, do not change the code. Open a ticket'));
});

test('requirements - names only: kinds, fields, credentials and partial values fail; prompts are the exact text; groups put required first', async () => {
  const reqs = (items: string) => ({ '.map/requirements.yaml': `requirements:\n${items}` });
  const good = `  - { id: stripe-key, kind: env, name: STRIPE_SECRET_KEY, description: Charges cards., required: true, environments: [local, preview], secret: true, get: Stripe dashboard test keys, owner: antonio, tool: test-db }
  - { id: sentry, kind: env, name: SENTRY_DSN, description: Sends errors., required: false, environments: [production], secret: false, get: Sentry project settings }
  - { id: node, kind: cli, name: node, description: Runs the app., required: true, version: "22", install: nvm install 22, check: node --version, get: nvm install 22 }
  - { id: db, kind: database, name: Bloc database, description: The app data., required: true, engine: Postgres, version: "16", get: Run pnpm db:seed }
  - { id: docker, kind: service, name: Docker, description: Runs the queue., required: false, get: Install Docker Desktop }
`;
  const ok = await validate(variant(reqs(good)));
  assert.deepEqual(ok.errors, []);
  const { map } = await load(variant(reqs(good)));
  const stripe = map.requirements!.find(r => r.id === 'stripe-key')!;
  assert.equal(checkPrompt(stripe), 'Check if `STRIPE_SECRET_KEY` is set up on this machine. Use `test -n "$STRIPE_SECRET_KEY"`. If it is not set in the shell, look for STRIPE_SECRET_KEY in .env.local, and report only present or missing. Report present, missing, or wrong version. Never print a secret value.');
  assert.equal(setupPrompt(stripe), 'Set up `STRIPE_SECRET_KEY` on this machine. Follow `Stripe dashboard test keys`. For a secret, ask me to paste the value into `.env.local` myself. Do not read it back, print it, or commit it.');
  const all = checkAllPrompt('atralice/gb', map.requirements!);
  assert.ok(all.includes('3. node (cli, required, version 22): Use `node --version`. It needs version 22.'));
  assert.ok(all.includes('No values.'));
  // With no check command, a check only looks: it never follows the setup steps.
  const docker = map.requirements!.find(r => r.id === 'docker')!;
  assert.ok(checkPrompt(docker).includes('No check command is recorded: look for Docker without installing or changing anything.'));
  assert.ok(!checkPrompt(docker).includes(docker.get));
  assert.deepEqual(requirementGroups(map).map(g => [g.kind, g.items.map(r => r.id)]), [['env', ['stripe-key', 'sentry']], ['database', ['db']], ['cli', ['node']], ['service', ['docker']]]);

  const bad = await validate(
    variant(
      reqs(`  - { id: a, kind: env, name: sk_live_abcdefghijklmnop, description: x, required: yes, get: y }
  - { id: b, kind: env, name: API_KEY, description: The key starts with sk_live., required: true, environments: [staging], secret: true, get: Ask }
  - { id: c, kind: cli, name: psql, description: x, required: true, get: brew install postgresql }
  - { id: d, kind: database, name: x, description: x, required: true, get: x, tool: nope }
  - { id: e, kind: env, name: TOKEN, description: x, required: true, environments: [local], secret: true, get: "password: hunter2hunter2" }
`)
    )
  );
  assert.ok(has(bad.errors, 'requirements.yaml [requirements[0].name]: "sk_live_abcdefghijklmnop" is not a variable name'));
  assert.ok(has(bad.errors, 'looks like a Stripe key'));
  assert.ok(has(bad.errors, '[requirements[0].required]: expected true (required) or false (optional)'));
  assert.ok(has(bad.errors, '[requirements[0].secret]: say if the value is a secret'));
  assert.ok(has(bad.errors, '[requirements[1].environments]: "staging" is not one of: local, preview, production'));
  assert.ok(has(bad.errors, '[requirements[1].description]: describes the value of a secret'));
  assert.ok(has(bad.errors, '[requirements[2].install]: missing: the install command'));
  assert.ok(has(bad.errors, '[requirements[2].check]: missing: the command that checks it'));
  assert.ok(has(bad.errors, '[requirements[3].engine]: missing: the engine'));
  assert.ok(has(bad.errors, '[requirements[3].tool]: unknown tool "nope"'));
  assert.ok(has(bad.errors, 'looks like a secret value'));
});

test('requirements - a requirements value that is not a list is an error', async () => {
  const result = await validate(variant({ '.map/requirements.yaml': 'requirements: { id: node }\n' }));
  assert.ok(has(result.errors, 'requirements.yaml: requirements must be a list of items'));
});

test('doctor - checks env names and commands, never values', async () => {
  const root = variant({
    '.map/tools.yaml': `tools:
  - { id: db, name: Test database, kind: database, reaches: The test DB, mode: read, who: agents, how: psql, env: [APPMAP_TEST_DB_URL], requires: [node], status: granted }
  - { id: deploy, name: Deploy, kind: deploy, reaches: Prod, mode: write, who: developer, how: x, requires: [no-such-command-xyz], status: granted }
  - { id: init, name: Worktree setup, kind: setup, reaches: A fresh worktree, mode: write, who: agents, how: bash scripts/init.sh, status: missing }
`,
  });
  process.env.APPMAP_TEST_DB_URL = 'postgres://secret';
  const rows = await doctor(root);
  delete process.env.APPMAP_TEST_DB_URL;
  assert.deepEqual(rows.map(r => [r.tool.id, r.ready]), [['db', true], ['deploy', false], ['init', false]]);
  assert.deepEqual(rows[1].missingCommands, ['no-such-command-xyz']);
  assert.ok(!JSON.stringify(rows).includes('secret'));
});

test('validate - long sentences get an STE warning', async () => {
  const long = Array.from({ length: 30 }, (_, i) => `word${i}`).join(' ') + '.';
  const result = await validate(variant({ '.map/surfaces/trainer.yaml': `id: trainer\ntitle: Trainer\nwhat: ${long}\nreach: Sign in.\n` }));
  assert.ok(has(result.warnings, 'trainer.yaml [what]: sentence has 30 words (STE limit is 25)'));
});

test('validate - duplicate ids, id/filename mismatch and malformed YAML', async () => {
  const result = await validate(
    variant({
      '.map/modules/billing2.yaml': 'id: billing\ntitle: Copy\npaths: [src/lib/billing/**]\n',
      '.map/features/broken.yaml': 'id: broken\nwhat: [unclosed\n',
    })
  );
  assert.ok(has(result.errors, 'duplicate id "billing"'));
  assert.ok(has(result.errors, 'id "billing" does not match filename "billing2"'));
  assert.ok(has(result.errors, 'features/broken.yaml'));
});

test('pack - a feature inherits control from its module and carries everything an agent needs', async () => {
  const { map, result } = await pack(repo(VALID), 'payments');
  assert.equal(result.type, 'feature');
  const p = result as FeaturePack;
  assert.equal(p.control.critical, true);
  assert.equal(p.control.decides, 'stakeholder');
  assert.deepEqual(p.alwaysAsk.map(a => a.id), ['contradicts-decision', 'money', 'user-data', 'workout-screen']);
  assert.deepEqual(p.decisions.map(d => d.id).sort(), ['D-1', 'D-2']);
  assert.deepEqual(p.proof.preview, { missing: 'Railway preview is missing (not granted yet)' });
  assert.deepEqual(p.proof.screenshots, { missing: 'no screenshot tool in the catalog' });

  const text = formatPack(map, p);
  assert.ok(text.includes('Reach: Trainer app, then Payments.'));
  assert.ok(text.includes('Appears in: Web app'), 'a feature inherits its surface apps');
  assert.ok(text.includes('Seen by: Trainers'));
  assert.ok(text.includes('Critical. Agos (stakeholder) decides. Do not stop: record each call that you make here as a proposal for them. On an important ticket, stop and ask the developer.'));
  assert.ok(text.includes('module:billing: stakeholder, marked by Agos on 2026-10-05, recorded by Antonio'));
  assert.ok(text.includes('The change alters what members see on their workout screen. (added by Agos on 2026-10-05, recorded by Antonio)'));
  assert.ok(text.includes('How: Run psql "$DATABASE_URL"'));
  assert.ok(text.includes('D-1 Grace period: Five days. (Agos, 2026-10-05)'));
  assert.ok(text.includes('D-2 Reps per set: Yes (Agos, 2026-10-05)'));
});

test('pack - a feature with no marks is the developer\'s; no owner is a normal state', async () => {
  const { map, result } = await pack(repo(VALID), 'feature:roster');
  const text = formatPack(map, result as FeaturePack);
  assert.ok(text.includes('Not critical. Antonio (developer) approves from the proof.'));
  assert.ok(text.includes('Owners: no owner yet'));
  assert.ok(text.includes('Seen by: Trainers, Athletes'), 'a feature list overrides the surface list');
});

test('e2e coverage - hidden parts do not count; a mark on a hidden part is not a gap', async () => {
  // Payments loses its tests; a feature on a deprecated surface lists tests in module billing.
  const changes = {
    '.map/features/payments.yaml': VALID['.map/features/payments.yaml'].replace('tests: [e2e/payments.spec.ts]\n', ''),
    '.map/surfaces/legacy.yaml': 'id: legacy\ntitle: Legacy\nwhat: The old app.\ndeprecated: true\n',
    '.map/features/old-pay.yaml': 'id: old-pay\nsurface: legacy\ntitle: Old pay\nwhat: The old payments page.\nreach: Legacy app, then Pay.\nentry: [src/app/trainer/payments]\nmodules: [billing]\ntests: [e2e/payments.spec.ts]\n',
    // The deprecated feature old-export is marked critical too.
    '.map/control.yaml': VALID['.map/control.yaml'].replace(
      '  - { subject: module:admin,',
      '  - { subject: feature:old-export, decides: stakeholder, by: agos, recorded_by: antonio, at: 2026-10-05 }\n  - { subject: module:admin,'
    ),
  };
  const root = variant(changes);
  const result = await validate(root);
  assert.ok(has(result.warnings, '"module:billing" is critical but has no e2e tests'), 'a feature on a deprecated surface does not cover the module');
  assert.ok(!has(result.warnings, '"feature:old-export" is critical but has no e2e tests'), 'a deprecated part is not a gap');

  const { result: idx } = await pack(root, null);
  if (idx.type !== 'index') return assert.fail('expected the index');
  assert.deepEqual(idx.coverage, { features: 2, covered: 0, gaps: ['module:billing', 'module:admin'] });
  const module = await pack(root, 'module:billing');
  assert.deepEqual((module.result as FeaturePack).coverage, { tests: [], features: 1, covered: 0, flows: [] });
});

test('pack - e2e coverage: a feature lists its files; a surface or module counts its features; the index lists critical gaps', async () => {
  const root = repo(VALID);
  const feature = await pack(root, 'payments');
  assert.ok(formatPack(feature.map, feature.result as FeaturePack).includes('E2E tests: e2e/payments.spec.ts'));
  const roster = await pack(root, 'roster');
  assert.ok(formatPack(roster.map, roster.result as FeaturePack).includes('E2E tests: none'));
  const surface = await pack(root, 'surface:trainer');
  assert.deepEqual((surface.result as FeaturePack).coverage, { tests: ['e2e/payments.spec.ts'], features: 2, covered: 1, flows: [] });
  assert.ok(formatPack(surface.map, surface.result as FeaturePack).includes('E2E tests: 1 of 2 features'));
  const module = await pack(root, 'module:admin');
  assert.ok(formatPack(module.map, module.result as FeaturePack).includes('E2E tests: none (no features)'));

  const { map, result } = await pack(root, null);
  if (result.type !== 'index') return assert.fail('expected the index');
  assert.deepEqual(result.coverage, { features: 2, covered: 1, gaps: ['module:admin'] });
  const text = formatIndex(map, result);
  assert.ok(text.includes("E2E tests: 1 of 2 features have e2e tests (their own, or a flow's)."));
  assert.ok(text.includes('Critical, with no e2e tests: module:admin'));
});

test('pack - no target lists present parts and modules; unknown target throws', async () => {
  const { result } = await pack(repo(VALID), null);
  assert.equal(result.type, 'index');
  if (result.type !== 'index') return;
  assert.deepEqual(result.surfaces[0].features.map(f => f.feature.id), ['payments', 'roster']);
  assert.deepEqual(result.modules.map(z => [z.module.id, z.critical]), [['admin', true], ['billing', true]]);
  await assert.rejects(() => pack(repo(VALID), 'nope'), /Not found: nope/);
});

test('check - go, ask and refuse, with exit codes 0, 2 and 3', async () => {
  const root = repo(VALID);
  const go = await check(root, ['src/app/trainer/roster/page.tsx', 'src/lib/other/helper.ts']);
  assert.equal(go.result.verdict, 'go');
  assert.deepEqual(go.result.unmapped, ['src/lib/other/helper.ts']);
  assert.ok(formatCheck(go.map, go.result).includes('- src/lib/other/helper.ts: not mapped yet'));

  assert.equal((await check(root, ['src/lib/billing/cycle.ts'])).result.verdict, 'ask');
  assert.equal((await check(join(root, 'src'), ['admin/tools.ts', 'lib/billing/cycle.ts'])).result.verdict, 'refuse');

  const run = (file: string) => spawnSync('node', [cliPath, 'check', file], { cwd: root, encoding: 'utf8' }).status;
  assert.equal(run('src/app/trainer/roster/page.tsx'), 0);
  assert.equal(run('src/lib/billing/cycle.ts'), 2);
  assert.equal(run('src/admin/tools.ts'), 3);
});

test('hook - tells the agent to record proposals in kept areas, denies off-limits ones, and stays out of the way elsewhere', async () => {
  const root = repo(VALID);
  // ASK does not stop the agent: no permission prompt. It tells the agent to record a proposal, and the developer sees a note.
  const ask = await hookDecision({ tool_input: { file_path: join(root, 'src/lib/billing/cycle.ts') } });
  assert.equal(ask?.hookSpecificOutput.permissionDecision, undefined);
  const context = ask?.hookSpecificOutput.additionalContext ?? '';
  assert.ok(context.includes('src/lib/billing/cycle.ts is in a critical area (module:billing). Agos (stakeholder) decides it.'));
  assert.ok(context.includes(ASK_STEPS));
  assert.ok(ask?.systemMessage?.includes('The agent continues and records its calls there as proposals.'));

  const deny = await hookDecision({ cwd: root, tool_input: { file_path: 'src/admin/new-file.ts' } });
  assert.equal(deny?.hookSpecificOutput.permissionDecision, 'deny');

  assert.equal(await hookDecision({ tool_input: { file_path: join(root, 'src/app/trainer/roster/page.tsx') } }), null);
  assert.equal(await hookDecision({ tool_input: { file_path: join(tmpdir(), 'elsewhere.txt') } }), null);
  assert.equal(await hookDecision({}), null);

  const run = spawnSync('node', [cliPath, 'hook'], {
    cwd: root,
    input: JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(root, 'src/admin/tools.ts') } }),
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  assert.equal(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision, 'deny');
});

/** VALID with decisions on roster: its feature, one of its roles, an open question, an old answer and its successor. */
const ROSTER_DECISIONS: Files = {
  ...VALID,
  ...dec(3, { scope: 'feature:roster', answer: '{ value: "yes", by: agos, at: 2026-10-06 }' }),
  ...dec(4, { scope: 'role:athlete', answer: '{ value: "no", by: agos, at: 2026-10-06 }' }),
  ...dec(5, { scope: 'feature:roster' }),
  ...dec(6, { scope: 'surface:trainer', answer: '{ value: "yes", by: agos, at: 2026-10-06 }' }),
  ...dec(7, { scope: 'surface:trainer', supersedes: uid(6), answer: '{ value: "no", by: agos, at: 2026-10-07 }' }),
  // An open question that replaces D-4: D-4 stays the rule until it has an answer.
  ...dec(8, { scope: 'role:athlete', supersedes: uid(4) }),
  // Feature payments uses module billing, so its decisions apply to billing code too.
  ...dec(9, { scope: 'feature:payments', answer: '{ value: "yes", by: agos, at: 2026-10-06 }' }),
};

test('check - shows the answered decisions for the files, and only the count of the global ones (D-52, D-168-1)', async () => {
  const { map, result } = await check(repo(ROSTER_DECISIONS), ['src/app/trainer/roster/page.tsx']);
  // Its feature, its role and its surface count; the open question, the old answer and the billing decision do not.
  // D-4 counts while D-8, which replaces it, waits for an answer.
  assert.deepEqual(result.decisions.map(d => d.id), ['D-3', 'D-4', 'D-7']);
  assert.equal(result.globalDecisions, 1);
  const text = formatCheck(map, result);
  assert.ok(text.includes('## Decisions for these files\n- D-3 Rule 3: Yes (Agos, 2026-10-06)'));
  assert.ok(text.includes('Also, 1 decision applies to the whole app. Run `map decisions` to read them.'));
  assert.ok(text.includes(DECISION_RULE));

  const none = await check(repo(VALID), ['src/lib/other/helper.ts']);
  assert.ok(formatCheck(none.map, none.result).includes('## Decisions for these files\nno decision for these files\nAlso, 1 decision applies'));
  assert.ok(!formatCheck(none.map, none.result).includes(DECISION_RULE));

  const billing = await check(repo(ROSTER_DECISIONS), ['src/lib/billing/cycle.ts']);
  assert.deepEqual(billing.result.decisions.map(d => d.id), ['D-1', 'D-9']);
});

test('hook - gives the decisions for the file on GO and on ASK, each once per session, and the always-ask list at the first edit (D-52)', async () => {
  const root = repo(ROSTER_DECISIONS);
  const roster = join(root, 'src/app/trainer/roster/page.tsx');
  // With no session, nothing can be remembered: the decisions come on each edit, the always-ask list does not.
  const go = await hookDecision({ tool_input: { file_path: roster } });
  assert.equal(go?.systemMessage, undefined, 'a GO with decisions does not bother the developer');
  const context = go?.hookSpecificOutput.additionalContext ?? '';
  assert.match(context, /^AppMap:\n## Decisions for these files\n- D-3 Rule 3: Yes/);
  assert.ok(context.includes(DECISION_RULE));
  assert.ok(!context.includes('D-5'), 'an open question is not a rule');
  assert.ok(!context.includes('## Always ask'));
  assert.equal(await hookDecision({ tool_input: { file_path: join(root, 'src/lib/other/helper.ts') } }), null);

  const session = `test-${Date.now()}-${Math.random()}`;
  const first = (await hookDecision({ session_id: session, tool_input: { file_path: roster } }))?.hookSpecificOutput.additionalContext ?? '';
  assert.ok(first.includes('- D-3 Rule 3'));
  assert.ok(first.includes('Also, 1 decision applies to the whole app.'));
  assert.ok(first.includes('## Always ask') && first.includes('The change alters what members see on their workout screen.'));
  // The same file again: nothing new, so the hook stays silent.
  assert.equal(await hookDecision({ session_id: session, tool_input: { file_path: roster } }), null);
  // An ASK file brings only its own new decisions.
  const ask = (await hookDecision({ session_id: session, tool_input: { file_path: join(root, 'src/lib/billing/cycle.ts') } }))?.hookSpecificOutput.additionalContext ?? '';
  assert.match(ask, /^AppMap ASK: .*\n## Decisions for these files\n- D-1 Grace period/s);
  assert.ok(!ask.includes('## Always ask') && !ask.includes('D-3 Rule 3'));
});

test('agents block - no pack read first; the check gives the decisions, and a comment points to them (D-51, D-52)', () => {
  const block = agentsBlock('map');
  assert.ok(!block.includes('Run `map pack`'));
  assert.ok(!block.includes('decisions in the pack'));
  assert.ok(block.includes('It shows who decides the files and the answered decisions for them.'));
  assert.ok(block.includes(DECISION_RULE));
  for (const name of ['ticket', 'tickets'] as const) assert.ok(!DEFAULT_PROMPTS[name].includes('Run `map pack <id>`'), name);
});

test('hook - a broken map allows the edit and warns the developer and the agent (D-15)', async () => {
  const root = variant({ '.map/appmap.yaml': 'schema: [unclosed\n' });
  const out = await hookDecision({ tool_input: { file_path: join(root, 'src/lib/billing/cycle.ts') } });
  assert.ok(out);
  assert.equal(out.hookSpecificOutput.permissionDecision, undefined);
  assert.ok(out.systemMessage?.includes('the map does not load (appmap.yaml:'));
  assert.ok(out.hookSpecificOutput.additionalContext?.includes('Critical marks are not checked'));

  const run = spawnSync('node', [cliPath, 'hook'], {
    cwd: root,
    input: JSON.stringify({ tool_name: 'Edit', tool_input: { file_path: join(root, 'README.md') } }),
    encoding: 'utf8',
  });
  assert.equal(run.status, 0);
  const json = JSON.parse(run.stdout);
  assert.ok(json.systemMessage.includes('the map does not load'));
  assert.equal(json.hookSpecificOutput.permissionDecision, undefined);
});

test('proof - template has markers, control, and the reason for each missing proof', async () => {
  const text = await proof(repo(VALID), ['payments'], 'abc1234');
  assert.ok(text.startsWith(SUMMARY_START) && text.endsWith(USAGE_END));
  assert.ok(text.indexOf(SUMMARY_END) < text.indexOf(PROOF_START) && text.indexOf(PROOF_END) < text.indexOf(USAGE_START));
  assert.ok(text.includes('**Parts:** Membership payments (feature:payments)'));
  assert.ok(text.includes('**Modules:** billing'));
  assert.ok(text.includes('**Critical:** yes. Agos (stakeholder) decides.'));
  assert.ok(text.includes('**Preview:** none: Railway preview is missing (not granted yet)'));
  assert.ok(text.includes('**Screenshots:** none: no screenshot tool in the catalog'));
  assert.ok(text.includes('(`pnpm test`)'));
  assert.ok(text.includes('Proof for commit abc1234.'));
});

test('decisions - an open question that supersedes an answered decision fails validate until the decider answers it (D-34)', async () => {
  // The agent proposes; Agos decides module:billing, so D-3 waits for her and the pull request cannot pass.
  const open = variant(dec(3, { supersedes: U1, proposed: '{ value: "yes", by: claude, at: 2026-10-06, why: The task needs it. }' }));
  const result = await validate(open);
  assert.ok(has(result.errors, `decisions/${uid(3)}.yaml [supersedes]: D-3 is an open question that replaces D-1, an answered decision`));
  assert.ok(has(result.errors, 'To accept the change, Agos answers D-3. Otherwise the change is rejected'));
  const text = await proof(open, ['payments'], 'abc1234');
  assert.ok(text.includes('**Contradicted decisions:** D-3 replaces D-1 (Grace period) and is open. Agos accepts it (answers D-3) or rejects the change.'));
  assert.ok(text.indexOf('**Contradicted decisions:**') < text.indexOf('**Not verified:**') && text.includes(PROOF_END));

  // Accepted: the decider answers it.
  assert.deepEqual((await validate(variant(dec(3, { supersedes: U1, answer: '{ value: "yes", by: agos, at: 2026-10-06 }' })))).errors, []);
  // An open question that replaces an open one is not a contradiction: no rule changes.
  assert.deepEqual((await validate(variant({ ...dec(3), ...dec(4, { supersedes: uid(3) }) }))).errors, []);
  // The answer two links back still counts.
  const deep = await validate(variant({ ...dec(3, { supersedes: U1 }), ...dec(4, { supersedes: uid(3) }) }));
  assert.ok(has(deep.errors, 'D-4 is an open question that replaces D-1'));
  assert.equal(deep.errors.length, 1, 'one error per chain, at its head');
});

test('gate - fails while a decision has a proposal and no answer; passes once it is answered or removed', async () => {
  const proposed = `{ value: "yes", by: claude, at: 2026-10-05, why: It is simpler. }`;
  const open = variant(dec(7, { proposed }));
  const { map } = await decisions(open, null);
  const lines = gateLines(map);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes('D-7 Rule 7 is a proposal by Claude with no answer. Agos answers it'));
  const run = (root: string) => spawnSync('node', [cliPath, 'gate'], { cwd: root, encoding: 'utf8' });
  const failed = run(open);
  assert.equal(failed.status, 1);
  assert.ok(failed.stderr.includes('1 problem. The pull request cannot merge until each proposal has an answer and every map file loads.'));
  // A decision file that does not load hides its proposal from the gate, so it fails the gate.
  const broken = variant({ [`.map/decisions/${uid(9)}.yaml`]: 'uid: x\nproposed: [unclosed\n' });
  assert.equal(run(broken).status, 1);
  assert.ok(run(broken).stderr.includes(`decisions/${uid(9)}.yaml: does not load`));

  // Answered with another option: the gate passes. So does an open question with no proposal (validate handles those).
  const answered = variant(dec(7, { proposed, answer: '{ value: "no", by: agos, at: 2026-10-06 }' }));
  assert.equal(run(answered).status, 0);
  assert.ok(run(answered).stdout.includes('✓ No open proposals'));
  assert.equal(run(variant(dec(7))).status, 0);
  // Only the head of a chain counts: a proposal replaced by an answered decision is not open.
  const replaced = variant({ ...dec(7, { proposed }), ...dec(8, { supersedes: uid(7), answer: '{ value: "yes", by: agos, at: 2026-10-06 }' }) });
  assert.equal(run(replaced).status, 0);
});

test('proof - the plain summary and the usage summary sit between fixed markers, with a fixed table header', async () => {
  const template = await proof(repo(VALID), ['payments'], 'abc1234');
  assert.ok(template.includes(`${SUMMARY_START}\n## Plain summary\n`));
  assert.ok(template.includes(`${USAGE_START}\n## Usage\n\n| Session | Start | End | Tokens | Agent time | Step-ins |\n|---|---|---|---|---|---|\n`));
  // The agents block asks for both.
  assert.ok(agentsBlock('map').includes('a plain summary for a person who does not read code (in English), the proof bundle, and a usage summary'));
});

test('proof - a part with e2e tests asks for their step screenshots, one folder per test file (#49)', async () => {
  const root = repo(VALID);
  const withTests = await proof(root, ['payments']);
  assert.ok(withTests.includes('**E2E steps:** <the step screenshots of e2e/payments.spec.ts, attached below; or why there are none>'));
  assert.ok(!(await proof(root, ['roster'])).includes('**E2E steps:**'), 'a part with no e2e tests has no line');
});

test('proof - no contradicted decisions', async () => {
  assert.ok((await proof(repo(VALID), [], 'abc1234')).includes('**Contradicted decisions:** none'));
});

test('proof - with no target, a template for a map-only change', async () => {
  const text = await proof(repo(VALID), [], 'abc1234');
  assert.ok(text.includes('**Parts:** none: a change to the map or the repo setup only'));
  assert.ok(text.includes('**Critical:** no.'));
});

test('ASK - the hook, map check and the agents block give the same steps: record a proposal and continue; only important tickets stop', async () => {
  const root = repo(VALID);
  const { map, result } = await check(root, ['src/lib/billing/cycle.ts']);
  const checkText = formatCheck(map, result);
  const hook = (await hookDecision({ tool_input: { file_path: join(root, 'src/lib/billing/cycle.ts') } }))?.hookSpecificOutput.additionalContext ?? '';
  const block = agentsBlock('map');
  for (const text of [checkText, hook, block]) {
    assert.ok(text.includes(PROPOSAL_STEPS), text);
    // The work prompt of an important ticket says this; the Tickets page writes it.
    assert.ok(text.includes(`"${IMPORTANT_TICKET_TEXT} #<ticket>"`), text);
    assert.ok(!/stop and ask the developer before you change/i.test(text));
  }
  // The file shape an agent needs: a uid file name, an id, the options, and proposed with no answer.
  for (const field of ['.map/decisions/<uid>.yaml', 'criteria', 'proposed: { value, by:', 'Do not add an answer']) assert.ok(PROPOSAL_STEPS.includes(field), field);
  assert.ok(block.includes('- ASK: do not stop.'));
  assert.ok(checkText.startsWith('ASK. The stakeholder decides at least one of these areas. Do not stop.'));
});

test('prompts - templates: names, placeholders and credentials are checked; --write copies the defaults once (D-145-5)', async () => {
  const errors = async (files: Record<string, string>) => (await validate(variant(files))).errors.filter(e => e.startsWith('prompts/'));
  assert.deepEqual(await errors({}), [], 'no files: the defaults');
  assert.deepEqual(await errors({ '.map/prompts/ticket.md': 'Do {{ticket}}.\n{{involved}}\n' }), []);
  assert.deepEqual(await errors({ '.map/prompts/build.md': 'x' }), ['prompts/build.md [name]: unknown template, expected one of: ticket, tickets, involved, after-review, grooming']);
  assert.deepEqual(await errors({ '.map/prompts/ticket.md': 'Do {{repo}} {{nope}}.\n' }), [
    'prompts/ticket.md [{{ticket}}]: missing: AppMap puts data the agent needs here',
    'prompts/ticket.md [{{involved}}]: missing: AppMap puts data the agent needs here',
    'prompts/ticket.md [{{nope}}]: unknown placeholder, expected one of: ticket, involved, repo, number, url, context, workflow',
  ]);
  assert.ok(has(await errors({ '.map/prompts/involved.md': '{{others}} ghp_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' }), 'prompts/involved.md [text]: looks like'));

  const root = variant({ '.map/prompts/ticket.md': 'Mine {{ticket}} {{involved}}\n' });
  assert.deepEqual((await prompts(root, false)).map(p => [p.name, p.own]), [['ticket', true], ['tickets', false], ['involved', false], ['after-review', false], ['grooming', false]]);
  assert.deepEqual((await prompts(root, true)).filter(p => p.written).map(p => p.name), ['tickets', 'involved', 'after-review', 'grooming']);
  assert.equal(readFileSync(join(root, '.map/prompts/ticket.md'), 'utf-8'), 'Mine {{ticket}} {{involved}}\n', 'never overwritten');
  assert.equal(readFileSync(join(root, '.map/prompts/tickets.md'), 'utf-8'), DEFAULT_PROMPTS.tickets);
  assert.deepEqual(await errors({}), []);
  assert.ok((await validate(root)).errors.every(e => !e.startsWith('prompts/')), 'the written defaults pass');
});

test('prompts - a broken template is not used, a failed read is a load error, and values are only own keys', async () => {
  assert.equal(promptsOf({ prompts: { ticket: 'no placeholders' } }).ticket, DEFAULT_PROMPTS.ticket, 'a template with a problem falls back to the default');
  assert.equal(promptsOf({ prompts: { ticket: 'Mine {{ticket}} {{involved}}' } }).ticket, 'Mine {{ticket}} {{involved}}');
  assert.equal(fillPrompt('{{constructor}} {{repo}}', { repo: 'o/r' }), '{{constructor}} o/r');
  const fs = {
    readFile: async (p: string) => { if (p.endsWith('ticket.md')) throw new Error('GitHub 502'); return p.endsWith('appmap.yaml') ? 'schema_version: 5\nname: x\n' : null; },
    exists: async () => true,
    readDir: async (p: string) => (p.endsWith('prompts') ? ['ticket.md'] : []),
  };
  const map = await loadMap(fs, '.map');
  assert.deepEqual(map.errors, [{ file: 'prompts/ticket.md', error: 'GitHub 502', fatal: false }]);
  assert.deepEqual(map.prompts, {});
});

test('workflow - .map/workflow.yaml names a model per step; the prompt lists them; map step marks a step (#107)', async () => {
  const wf = 'steps:\n  - { id: plan, model: claude-opus-5-5 }\n  - { id: build, model: claude-sonnet-5-5 }\n  - { id: review }\n  - { id: after, run: [cleanup, vercel-best-practices], model: claude-haiku-5-5 }\n';
  const ok = await validate(variant({ '.map/workflow.yaml': wf }));
  assert.ok(!ok.errors.some(e => e.startsWith('workflow.yaml')), ok.errors.join('\n'));
  const bad = await validate(variant({ '.map/workflow.yaml': 'steps:\n  - { id: Plan }\n  - { id: build, model: "a b" }\n  - { id: build }\n  - { id: x, run: [1], extra: 2 }\nother: 1\n' }));
  for (const e of ['workflow.yaml [steps[0].id]: expected a short id', 'workflow.yaml [steps[1].model]: expected a model id', 'workflow.yaml [steps[2].id]: duplicate step "build"', 'workflow.yaml [steps[3].run]: expected a list']) assert.ok(has(bad.errors, e), e);
  assert.ok(has(bad.warnings, 'workflow.yaml [steps[3].extra]: unknown field') && has(bad.warnings, 'workflow.yaml [other]: unknown field'));
  assert.ok(has((await validate(variant({ '.map/workflow.yaml': 'steps: []\n' }))).errors, 'workflow.yaml [steps]: missing'));

  const { map } = await load(variant({ '.map/workflow.yaml': wf }));
  const lines = workflowLines(map.workflow);
  assert.ok(lines.startsWith('Workflow (.map/workflow.yaml). Do these steps in order. When a step starts, run `map step <id>`'));
  assert.ok(lines.includes('- plan: model claude-opus-5-5\n- build: model claude-sonnet-5-5\n- review\n- after: run cleanup, vercel-best-practices, model claude-haiku-5-5'));
  assert.equal(workflowLines(undefined), '');
  // A broken file gives no steps, never an error; a Vertex model id is a model id.
  assert.equal(workflowLines({ steps: { plan: 1 } } as any), '');
  assert.ok(workflowLines({ steps: [{ id: 'after', run: 'cleanup' as any }] }).endsWith('\n- after'));
  assert.ok(!(await validate(variant({ '.map/workflow.yaml': 'steps:\n  - { id: plan, model: claude-opus-4-1@20250805 }\n' }))).errors.some(e => e.startsWith('workflow.yaml')));

  const root = variant({ '.map/workflow.yaml': wf });
  execFileSync('git', ['init', '-q'], { cwd: root });
  assert.deepEqual(await startStep(root, 'build', new Date('2026-10-12T10:00:00Z')), { id: 'build', model: 'claude-sonnet-5-5' });
  assert.equal(readFileSync(join(root, '.git', 'appmap-steps'), 'utf-8'), 'build\t2026-10-12T10:00:00.000Z\n');
  await assert.rejects(startStep(root, 'ship'), /has no step "ship"/);
});

test('agents - the block is appended once, replaced in place, and text around it is kept', async () => {
  const block = agentsBlock('map');
  const once = upsertAgentsBlock('# Repo\n\nOur rules.\n', block);
  assert.equal(once, `# Repo\n\nOur rules.\n\n${block}\n`);
  const edited = once.replace('## AppMap', '## AppMap (old)') + '\nAfter.\n';
  const again = upsertAgentsBlock(edited, block);
  assert.equal(again, `# Repo\n\nOur rules.\n\n${block}\n\nAfter.\n`);
  assert.equal(upsertAgentsBlock(again, block), again);

  const root = variant({ 'CLAUDE.md': '# Bloc\n' });
  const path = await writeAgentsBlock(root);
  assert.equal(path, join(root, 'CLAUDE.md'));
  const written = readFileSync(path, 'utf-8');
  assert.ok(written.startsWith('# Bloc\n\n' + AGENTS_START) && written.trimEnd().endsWith(AGENTS_END));
});

test('validate CLI - warnings exit 0, errors exit 1', () => {
  const warn = variant({ '.map/modules/billing.yaml': 'id: billing\nkind: package\ntitle: Billing\npaths: [src/lib/billing/**]\n' });
  const ok = spawnSync('node', [cliPath, 'validate'], { cwd: warn, encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.ok(ok.stdout.includes('Validation passed with warnings'));

  const bad = variant({ '.map/features/roster.yaml': 'id: roster\nsurface: trainer\ntitle: Roster\nwhat: x\n' });
  assert.equal(spawnSync('node', [cliPath, 'validate'], { cwd: bad, encoding: 'utf8' }).status, 1);
});

test('version - matches package.json', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(join(cliDir, 'package.json'), 'utf-8')).version);
});
