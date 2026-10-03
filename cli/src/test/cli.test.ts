import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { agentsBlock, formatCheck, formatPack, upsertAgentsBlock, AGENTS_END, AGENTS_START, PROOF_END, PROOF_START } from '@appmap/core';
import type { FeaturePack } from '@appmap/core';
import { validate, pack, check, proof, writeAgentsBlock, hookDecision, decisions, doctor } from '../cli-adapter.js';
import { VERSION } from '../version.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliDir = join(__dirname, '..', '..');
const cliPath = join(cliDir, 'dist', 'index.js');
const workspaceRoot = join(cliDir, '..');

type Files = Record<string, string>;

/** A repo in a temp dir. Keys are repo-relative paths; `.map/` files are YAML text. */
function repo(files: Files): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-test-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** A valid map: one stakeholder-kept zone, a custom always-ask item, a decision, and a tool catalog. */
const VALID: Files = {
  '.map/appmap.yaml': `schema_version: 4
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
zones: [billing]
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
  '.map/zones/billing.yaml': `id: billing
title: Billing library
paths: [src/lib/billing/**]
`,
  '.map/zones/admin.yaml': `id: admin
title: Admin tools
paths: [src/admin/**]
`,
  '.map/decisions/grace-period.yaml': `id: grace-period
what: A membership stays active for 5 days after the due date.
who: agos
when: 2026-10-05
recorded_by: antonio
scope: zone:billing
said: { lang: es, text: Cinco días de gracia, siempre. }
`,
  '.map/decisions/no-reason.yaml': `id: no-reason
what: Each set in a block can have its own number of reps.
who: agos
when: 2026-10-05
scope: global
`,
  '.map/control.yaml': `developer: antonio
stakeholder: agos
critical:
  - { subject: zone:billing, decides: stakeholder, by: agos, recorded_by: antonio, at: 2026-10-05 }
  - { subject: zone:admin, decides: off-limits, by: agos, recorded_by: antonio, at: 2026-10-05 }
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
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.unmapped, ['src/lib/other/helper.ts']);
});

test('validate - real AppMap map (smoke test)', async () => {
  const result = await validate(workspaceRoot);
  assert.deepEqual(result.errors, [], result.errors.join('\n'));
});

test('validate - a v3 map gets a migration message', async () => {
  const result = await validate(repo({ '.map/appmap.yaml': 'schema_version: 3\nname: old\nmodes: [eng]\n' }));
  assert.equal(result.errors.length, 1);
  assert.ok(has(result.errors, 'schema v3 map. Migrate it to v4'));
});

test('validate - a present feature needs reach and entry; a deprecated one does not', async () => {
  const result = await validate(variant({ '.map/features/roster.yaml': 'id: roster\nsurface: trainer\ntitle: Roster\nwhat: Trainers see athletes.\n' }));
  assert.ok(has(result.errors, 'roster.yaml [reach]: missing'));
  assert.ok(has(result.errors, 'roster.yaml [entry]: missing'));
  assert.ok(!has(result.errors, 'old-export.yaml'));
});

test('validate - drift: missing entry files and zone globs that match nothing', async () => {
  const result = await validate(variant({ 'src/app/trainer/roster/page.tsx': null, 'src/admin/tools.ts': null }));
  assert.ok(has(result.errors, 'roster.yaml [entry]: "src/app/trainer/roster/page.tsx" does not exist (drift'));
  assert.ok(has(result.errors, 'admin.yaml [paths]: "src/admin/**" matches no file (drift'));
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
zones: [missing-zone]
owners: ['@antonio']
`,
      '.map/decisions/bad.yaml': 'id: bad\nwhat: Something.\nwho: nobody\nwhen: 2026-10-05\nscope: feature:ghost\n',
    })
  );
  assert.ok(has(result.errors, 'unknown surface "nowhere"'));
  assert.ok(has(result.errors, 'unknown zone "missing-zone"'));
  assert.ok(has(result.errors, 'unknown person "@antonio"'));
  assert.ok(has(result.errors, 'bad.yaml [who]: unknown person "nobody"'));
  assert.ok(has(result.errors, 'bad.yaml [scope]: unknown feature "ghost"'));
});

test('validate - v3 fields are warnings with a hint', async () => {
  const result = await validate(
    variant({ '.map/zones/billing.yaml': 'id: billing\nkind: package\ntitle: Billing\npaths: [src/lib/billing/**]\nstatus: building\n' })
  );
  assert.deepEqual(result.errors, []);
  assert.ok(has(result.warnings, 'billing.yaml [kind]: unknown field: v4 zones have no kind'));
  assert.ok(has(result.warnings, 'billing.yaml [status]: unknown field: v4 stores no work status'));
});

test('validate - control records need valid deciders, people and dates; defaults are fixed', async () => {
  const result = await validate(
    variant({
      '.map/control.yaml': `developer: antonio
critical:
  - { subject: zone:billing, decides: stakeholder, by: agos, at: 2026-10-05 }
  - { subject: zone:billing, decides: maybe, by: agos, at: yesterday }
always_ask:
  - { id: money, text: Money changes., by: agos, at: 2026-10-05 }
  - { id: extra, text: Something., at: 2026-10-05 }
`,
    })
  );
  assert.ok(has(result.errors, 'critical[0].decides]: no stakeholder recorded'));
  assert.ok(has(result.errors, '"zone:billing" is marked twice'));
  assert.ok(has(result.errors, 'critical[1].decides]: expected one of'));
  assert.ok(has(result.errors, 'critical[1].at]: missing or not a YYYY-MM-DD date'));
  assert.ok(has(result.errors, '"money" is a built-in item'));
  assert.ok(has(result.errors, 'always_ask[1].by]: missing required field'));
});

test('validate - only the global owner confirms global decisions', async () => {
  const result = await validate(
    variant({ '.map/decisions/no-reason.yaml': 'id: no-reason\nwhat: Reps vary.\nwho: antonio\nwhen: 2026-10-05\nscope: global\n' })
  );
  assert.ok(has(result.errors, 'no-reason.yaml [who]: only the global owner (agos)'));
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

test('decisions - a chain keeps history; only its head counts; agents only propose', async () => {
  const root = variant({
    '.map/decisions/grace-7.yaml': 'id: grace-7\nwhat: A membership stays active for 7 days after the due date.\nwhy: Members asked for more time.\nwho: agos\nwhen: 2026-11-01\nscope: zone:billing\nsupersedes: grace-period\n',
    '.map/decisions/idea.yaml': 'id: idea\nwhat: Cache the roster for one minute.\nwho: claude\nwhen: 2026-10-06\nscope: feature:roster\nstatus: proposed\n',
  });
  assert.deepEqual((await validate(root)).errors, []);
  const { current } = await decisions(root, null);
  assert.deepEqual(current.map(d => d.id).sort(), ['grace-7', 'idea', 'no-reason']);
  const { chain } = await decisions(root, 'grace-period');
  assert.deepEqual(chain?.map(d => d.id), ['grace-period', 'grace-7']);

  const { map, result } = await pack(root, 'payments');
  const text = formatPack(map, result as FeaturePack);
  assert.ok(text.includes('7 days') && !text.includes('5 days'), 'the pack holds only the head of the chain');
  assert.ok(text.includes('Replaces grace-period.'));
  const roster = formatPack(map, (await pack(root, 'roster')).result as FeaturePack);
  assert.ok(roster.includes('PROPOSED, not a rule yet: Cache the roster for one minute.'));
});

test('decisions - forks, loops, unknown links, early dates and unproposed agent decisions fail', async () => {
  const d = (id: string, extra: string) => `id: ${id}\nwhat: Rule ${id}.\nwho: agos\nwhen: 2026-10-05\nscope: zone:billing\n${extra}`;
  const result = await validate(
    variant({
      '.map/decisions/a.yaml': d('a', 'supersedes: grace-period\n'),
      '.map/decisions/b.yaml': d('b', 'supersedes: grace-period\n'),
      '.map/decisions/c.yaml': d('c', 'supersedes: nope\n'),
      '.map/decisions/x.yaml': d('x', 'supersedes: y\n'),
      '.map/decisions/y.yaml': d('y', 'supersedes: x\n'),
      '.map/decisions/early.yaml': 'id: early\nwhat: Old.\nwho: agos\nwhen: 2026-01-01\nscope: zone:billing\nsupersedes: a\n',
      '.map/decisions/bot.yaml': 'id: bot\nwhat: Bot rule.\nwho: claude\nwhen: 2026-10-05\nscope: zone:billing\n',
    })
  );
  assert.ok(has(result.errors, 'b.yaml [supersedes]: "grace-period" is already replaced by "a" (a chain cannot fork)'));
  assert.ok(has(result.errors, 'c.yaml [supersedes]: unknown decision "nope"'));
  assert.ok(has(result.errors, 'the supersedes links loop'));
  assert.ok(has(result.errors, 'early.yaml [when]: is before the decision it replaces'));
  assert.ok(has(result.errors, 'bot.yaml [status]: claude is an agent'));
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
      '.map/zones/billing2.yaml': 'id: billing\ntitle: Copy\npaths: [src/lib/billing/**]\n',
      '.map/features/broken.yaml': 'id: broken\nwhat: [unclosed\n',
    })
  );
  assert.ok(has(result.errors, 'duplicate id "billing"'));
  assert.ok(has(result.errors, 'id "billing" does not match filename "billing2"'));
  assert.ok(has(result.errors, 'features/broken.yaml'));
});

test('pack - a feature inherits control from its zone and carries everything an agent needs', async () => {
  const { map, result } = await pack(repo(VALID), 'payments');
  assert.equal(result.type, 'feature');
  const p = result as FeaturePack;
  assert.equal(p.control.critical, true);
  assert.equal(p.control.decides, 'stakeholder');
  assert.deepEqual(p.alwaysAsk.map(a => a.id), ['contradicts-decision', 'money', 'user-data', 'workout-screen']);
  assert.deepEqual(p.decisions.map(d => d.id).sort(), ['grace-period', 'no-reason']);
  assert.deepEqual(p.proof.preview, { missing: 'Railway preview is missing (not granted yet)' });
  assert.deepEqual(p.proof.screenshots, { missing: 'no screenshot tool in the catalog' });

  const text = formatPack(map, p);
  assert.ok(text.includes('Reach: Trainer app, then Payments.'));
  assert.ok(text.includes('Appears in: Web app'), 'a feature inherits its surface apps');
  assert.ok(text.includes('Seen by: Trainers'));
  assert.ok(text.includes('Critical. Agos (stakeholder) decides. Stop and ask the developer before you change it.'));
  assert.ok(text.includes('zone:billing: stakeholder, marked by Agos on 2026-10-05, recorded by Antonio'));
  assert.ok(text.includes('The change alters what members see on their workout screen. (added by Agos on 2026-10-05, recorded by Antonio)'));
  assert.ok(text.includes('How: Run psql "$DATABASE_URL"'));
  assert.ok(text.includes('Confirmed by Agos without a reason.'));
});

test('pack - a feature with no marks is the developer\'s; no owner is a normal state', async () => {
  const { map, result } = await pack(repo(VALID), 'feature:roster');
  const text = formatPack(map, result as FeaturePack);
  assert.ok(text.includes('Not critical. Antonio (developer) approves from the proof.'));
  assert.ok(text.includes('Owners: no owner yet'));
  assert.ok(text.includes('Seen by: Trainers, Athletes'), 'a feature list overrides the surface list');
});

test('pack - no target lists present parts and zones; unknown target throws', async () => {
  const { result } = await pack(repo(VALID), null);
  assert.equal(result.type, 'index');
  if (result.type !== 'index') return;
  assert.deepEqual(result.surfaces[0].features.map(f => f.feature.id), ['payments', 'roster']);
  assert.deepEqual(result.zones.map(z => [z.zone.id, z.critical]), [['admin', true], ['billing', true]]);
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

test('hook - asks for kept areas, denies off-limits ones, and stays out of the way elsewhere', async () => {
  const root = repo(VALID);
  const ask = await hookDecision({ tool_input: { file_path: join(root, 'src/lib/billing/cycle.ts') } });
  assert.equal(ask?.hookSpecificOutput.permissionDecision, 'ask');
  assert.ok(ask?.hookSpecificOutput.permissionDecisionReason.includes('src/lib/billing/cycle.ts is in a critical area (zone:billing). Agos (stakeholder) decides it.'));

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

test('proof - template has markers, control, and the reason for each missing proof', async () => {
  const text = await proof(repo(VALID), ['payments'], 'abc1234');
  assert.ok(text.startsWith(PROOF_START) && text.endsWith(PROOF_END));
  assert.ok(text.includes('**Parts:** Membership payments (feature:payments)'));
  assert.ok(text.includes('**Zones:** billing'));
  assert.ok(text.includes('**Critical:** yes. Agos (stakeholder) decides.'));
  assert.ok(text.includes('**Preview:** none: Railway preview is missing (not granted yet)'));
  assert.ok(text.includes('**Screenshots:** none: no screenshot tool in the catalog'));
  assert.ok(text.includes('(`pnpm test`)'));
  assert.ok(text.includes('Proof for commit abc1234.'));
});

test('proof - with no target, a template for a map-only change', async () => {
  const text = await proof(repo(VALID), [], 'abc1234');
  assert.ok(text.includes('**Parts:** none: a change to the map or the repo setup only'));
  assert.ok(text.includes('**Critical:** no.'));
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
  const warn = variant({ '.map/zones/billing.yaml': 'id: billing\nkind: package\ntitle: Billing\npaths: [src/lib/billing/**]\n' });
  const ok = spawnSync('node', [cliPath, 'validate'], { cwd: warn, encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.ok(ok.stdout.includes('Validation passed with warnings'));

  const bad = variant({ '.map/features/roster.yaml': 'id: roster\nsurface: trainer\ntitle: Roster\nwhat: x\n' });
  assert.equal(spawnSync('node', [cliPath, 'validate'], { cwd: bad, encoding: 'utf8' }).status, 1);
});

test('version - matches package.json', () => {
  assert.equal(VERSION, JSON.parse(readFileSync(join(cliDir, 'package.json'), 'utf-8')).version);
});
