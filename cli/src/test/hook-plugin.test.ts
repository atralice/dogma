import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { hookDecision, repoHasHook } from '../cli-adapter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliPath = join(__dirname, '..', '..', 'dist', 'index.js');

/** A repo with one critical module, and `.claude/settings.json` when `settings` is given. */
function repo(settings?: unknown, name = 'settings.json'): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-hook-'));
  const files: Record<string, string> = {
    '.map/appmap.yaml': 'schema_version: 5\nname: bloc\npeople:\n  - { id: antonio, name: Antonio }\n  - { id: agos, name: Agos }\n',
    '.map/control.yaml': 'developer: antonio\nstakeholder: agos\ncritical:\n  - { subject: module:billing, decides: stakeholder, by: agos, at: 2026-10-01 }\n',
    '.map/modules/billing.yaml': 'id: billing\ntitle: Billing\npaths: [src/billing/**]\n',
    'src/billing/charge.ts': '',
    ...(settings !== undefined && { [`.claude/${name}`]: JSON.stringify(settings) }),
  };
  for (const [p, c] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), c);
  }
  return root;
}

const hookSettings = (command: string) => ({ hooks: { PreToolUse: [{ matcher: 'Edit|Write', hooks: [{ type: 'command', command }] }] } });
const edit = (root: string) => ({ tool_input: { file_path: join(root, 'src/billing/charge.ts') }, cwd: root });

test('hook - the plugin gives way to a hook that the repo runs itself; one check per edit', async () => {
  const own = repo(hookSettings('node "$CLAUDE_PROJECT_DIR"/cli/bin/map.mjs hook'));
  assert.equal(await hookDecision(edit(own), { fromPlugin: true }), null);
  // The repo's own hook still checks.
  assert.match((await hookDecision(edit(own)))!.hookSpecificOutput.additionalContext!, /^AppMap ASK/);
  // A repo with no hook of its own gets the plugin's check.
  assert.match((await hookDecision(edit(repo()), { fromPlugin: true }))!.hookSpecificOutput.additionalContext!, /^AppMap ASK/);
  // Another hook in the settings is not the map hook.
  assert.match((await hookDecision(edit(repo(hookSettings('npx prettier --check'))), { fromPlugin: true }))!.hookSpecificOutput.additionalContext!, /^AppMap ASK/);
});

test('hook - every way to run the map hook counts, also in settings.local.json', () => {
  assert.equal(repoHasHook(repo(hookSettings('npx -y github:atralice/appmap hook'))), true);
  assert.equal(repoHasHook(repo(hookSettings('map hook'))), true);
  assert.equal(repoHasHook(repo(hookSettings('node cli/bin/map.mjs hook'), 'settings.local.json')), true);
  assert.equal(repoHasHook(repo(hookSettings('node cli/bin/map.mjs check src'))), false);
  assert.equal(repoHasHook(repo({ hooks: 'not a list' })), false);
  assert.equal(repoHasHook(repo()), false);
});

test('hook - map hook --plugin prints nothing in a repo that has its own hook', () => {
  const own = repo(hookSettings('npx -y github:atralice/appmap hook'));
  const out = spawnSync('node', [cliPath, 'hook', '--plugin'], { input: JSON.stringify(edit(own)), encoding: 'utf-8' });
  assert.deepEqual([out.status, out.stdout], [0, '']);
  const plain = spawnSync('node', [cliPath, 'hook'], { input: JSON.stringify(edit(own)), encoding: 'utf-8' });
  assert.match(plain.stdout, /AppMap ASK/);
});
