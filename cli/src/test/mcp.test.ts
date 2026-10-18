import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { load as loadYaml } from 'js-yaml';
import { handle, TOOLS } from '../mcp.js';
import { nextDecisionId } from '../propose.js';
import { load } from '../cli-adapter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliPath = join(__dirname, '..', '..', 'dist', 'index.js');

/** A small repo: a stakeholder-kept module, an agent, and one answered decision. */
function repo(): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-mcp-'));
  const files: Record<string, string> = {
    '.map/appmap.yaml': `schema_version: 5
name: bloc
people:
  - { id: antonio, name: Antonio, role: Developer }
  - { id: agos, name: Agos, role: Owner }
  - { id: claude, name: Claude, role: Coding agent, agent: true }
`,
    '.map/control.yaml': `developer: antonio
stakeholder: agos
critical:
  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-01 }
`,
    '.map/surfaces/app.yaml': 'id: app\ntitle: App\nwhat: The app.\nreach: Open it.\nentry: [src/app]\n',
    '.map/features/pay.yaml': 'id: pay\nsurface: app\ntitle: Pay\nwhat: Pays.\nreach: Open Pay.\nentry: [src/app/pay.ts]\nmodules: [billing]\n',
    '.map/modules/billing.yaml': 'id: billing\ntitle: Billing\npaths: [src/billing/**]\n',
    '.map/decisions/11111111-1111-4111-8111-111111111111.yaml': `uid: 11111111-1111-4111-8111-111111111111
id: D-43-1
title: Refunds
question: { type: noul, instructions: Do we refund? }
scope: module:billing
answer: { value: yes, by: agos, at: "2026-10-01" }
`,
    'src/app/pay.ts': '',
    'src/billing/charge.ts': '',
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const call = async (cwd: string, name: string, args: object) => (await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, cwd)) as any;

test('mcp - the plugin server speaks MCP over stdio: initialize, tools/list, a tool call', () => {
  const root = repo();
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'check_files', arguments: { files: ['src/billing/charge.ts'] } } },
    { jsonrpc: '2.0', id: 4, method: 'nope' },
  ].map(m => JSON.stringify(m)).join('\n');
  const out = spawnSync('node', [cliPath, 'mcp'], { cwd: root, input, encoding: 'utf-8' });
  const replies = out.stdout.trim().split('\n').map(l => JSON.parse(l));
  // The notification gets no reply.
  assert.deepEqual(replies.map(r => r.id), [1, 2, 3, 4]);
  assert.equal(replies[0].result.serverInfo.name, 'appmap');
  assert.deepEqual(replies[1].result.tools.map((t: any) => t.name), ['get_pack', 'list_decisions', 'propose_decision', 'check_files', 'get_control', 'get_proof_template']);
  assert.match(replies[2].result.content[0].text, /^ASK\./);
  assert.equal(replies[3].error.code, -32601);
});

test('mcp - pack, control and the proof template give what the CLI gives', async () => {
  const root = repo();
  assert.match((await call(root, 'get_pack', {})).result.content[0].text, /Pay/);
  assert.match((await call(root, 'get_pack', { target: 'feature:pay' })).result.content[0].text, /Pay/);
  assert.match((await call(root, 'get_control', { path: 'module:billing' })).result.content[0].text, /^module:billing: critical\. Agos \(stakeholder\) decides\./);
  assert.match((await call(root, 'get_control', { path: 'src/app/pay.ts' })).result.content[0].text, /^GO\./);
  assert.match((await call(root, 'get_proof_template', { targets: ['feature:pay'] })).result.content[0].text, /appmap:proof v1/);
  const bad = await call(root, 'get_pack', { target: 'feature:nope' });
  assert.equal(bad.result.isError, true);
});

test('mcp - propose_decision writes a proposal with no answer, a decision card and the next ticket id; map validate passes', async () => {
  const root = repo();
  const args = {
    title: 'Partial refunds',
    question: 'Can a coach refund part of a payment?',
    type: 'choice',
    criteria: { full: 'Only full refunds.', partial: 'Partial refunds too.' },
    scope: 'module:billing',
    by: 'claude',
    value: 'full',
    why: 'Simpler to start.',
    ticket: '43',
    raised_in: 'https://github.com/atralice/gb/issues/43',
    options: {
      full: { gain: 'Simple.', cost: 'Less choice.', when: 'Few refunds.', example: 'A coach refunds the whole month.', reverse: { cost: 'easy', why: 'Add the option later.' } },
      partial: { gain: 'Flexible.', cost: 'More screens.', when: 'Many refunds.', example: 'A coach refunds one week.', reverse: { cost: 'some-work', why: 'Remove a screen.' } },
    },
    answer: { value: 'full', by: 'agos', at: '2026-10-05' },
  };
  const res = await call(root, 'propose_decision', args);
  assert.match(res.result.content[0].text, /^Wrote \.map\/decisions\/.+\.yaml: D-43-2 Partial refunds, proposed: Only full refunds\./);
  const files = readdirSync(join(root, '.map/decisions'));
  const written = loadYaml(readFileSync(join(root, '.map/decisions', files.find(f => !f.startsWith('1111'))!), 'utf-8')) as any;
  assert.equal(written.id, 'D-43-2');
  assert.equal(written.answer, undefined, 'never an answer');
  assert.equal(written.proposed.by, 'claude');
  assert.equal(written.options.partial.reverse.cost, 'some-work');
  const validate = spawnSync('node', [cliPath, 'validate'], { cwd: root, encoding: 'utf-8' });
  assert.equal(validate.status, 0, validate.stdout + validate.stderr);
  // list_decisions shows it as a decision card.
  const list = (await call(root, 'list_decisions', { for: 'agos' })).result.content[0].text;
  assert.match(list, /## D-43-2 Partial refunds/);
  assert.match(list, /- \*\*full\*\*: Only full refunds\. \(recommended by Claude\)/);
  assert.match(list, /Cost to reverse: some-work\. Remove a screen\./);
});

test('mcp - propose_decision takes the question object of the decision file too, as the ASK steps describe it', async () => {
  const root = repo();
  const res = await call(root, 'propose_decision', {
    title: 'Partial refunds',
    question: { type: 'choice', instructions: 'Can a coach refund part of a payment?', criteria: { full: 'Only full refunds.', partial: 'Partial refunds too.' } },
    scope: 'module:billing',
    by: 'claude',
    value: 'full',
    why: 'Simpler to start.',
  });
  assert.match(res.result.content[0].text, /^Wrote \.map\/decisions\/.+\.yaml: D-\d+ Partial refunds, proposed: Only full refunds\./);
  const file = readdirSync(join(root, '.map/decisions')).find(f => !f.startsWith('1111'))!;
  const written = loadYaml(readFileSync(join(root, '.map/decisions', file), 'utf-8')) as any;
  assert.deepEqual(written.question, { type: 'choice', instructions: 'Can a coach refund part of a payment?', criteria: { full: 'Only full refunds.', partial: 'Partial refunds too.' } });
  // With no type at all, it is refused.
  assert.match((await call(root, 'propose_decision', { title: 'X', question: 'Y?', scope: 'global', by: 'claude', value: 'yes', why: 'Z.' })).result.content[0].text, /type: one of/);
});

test('mcp - a proposal by a person, or for an option that does not exist, is refused', async () => {
  const root = repo();
  const base = { title: 'X', question: 'Y?', type: 'noul', scope: 'global', value: 'yes', why: 'Z.' };
  assert.match((await call(root, 'propose_decision', { ...base, by: 'antonio' })).result.content[0].text, /is not an agent/);
  assert.match((await call(root, 'propose_decision', { ...base, by: 'claude', value: 'maybe' })).result.content[0].text, /not an option/);
  assert.equal(readdirSync(join(root, '.map/decisions')).length, 1);
  const { map } = await load(root);
  assert.equal(nextDecisionId(map), 'D-1');
  assert.equal(nextDecisionId(map, '43'), 'D-43-2');
  assert.equal(TOOLS.length, 6);
});
