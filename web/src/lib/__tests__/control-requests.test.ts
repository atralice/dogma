import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { approvalLines, type AppMap, type Decision } from '@appmap/core';
import { ownMap } from './fake-github';
import { checkControlEdits, controlIssue, parseControlIssue, plainEdit, CONTROL_MARKER, type ControlEdit } from '../control-requests';
import { buildNeedsYou } from '../dashboard';

const AT = new Date('2026-10-07T10:30:00Z');
const AGOS = { id: 'agos', name: 'Agos' };

/** AppMap's own map with Agos as the stakeholder of Core library, and CI off limits. */
async function agosMap(): Promise<AppMap> {
  const map = await ownMap();
  return {
    ...map,
    config: { ...map.config, people: [...map.config.people!, { id: 'agos', name: 'Agos', role: 'Stakeholder' }] },
    control: {
      ...map.control,
      stakeholder: 'agos',
      critical: [
        { subject: 'module:core', decides: 'stakeholder', by: 'agos', at: '2026-10-05' },
        { subject: 'module:ci', decides: 'off-limits', by: 'antonio', at: '2026-10-05' },
        { subject: 'feature:sign-in', decides: 'developer', by: 'antonio', at: '2026-10-05' },
      ],
    },
  } as AppMap;
}

test('control requests - her edits are checked against the map: plain titles, no off-limits, no duplicates', async () => {
  const map = await agosMap();
  const ok = checkControlEdits(map, [
    { type: 'mark', key: 'module:web-shell', title: 'made up', from: null, decides: 'stakeholder' },
    { type: 'mark', key: 'module:core', title: 'x', from: 'stakeholder', decides: 'developer' },
    { type: 'mark', key: 'feature:sign-in', title: 'x', from: 'developer', decides: null },
    { type: 'mark', key: 'feature:map-pack', title: 'x', from: null, decides: 'developer' },
    { type: 'always-ask', text: '  The change sends   an email to a client. ' },
  ]);
  assert.ok('edits' in ok);
  assert.deepEqual(ok.edits.map(plainEdit), [
    'Take back Web shell',
    'Hand off Core library to the developer',
    'Not critical any more: Sign In',
    'Mark Map Pack critical, the developer decides',
    'Always ask: "The change sends an email to a client."',
  ]);
  // The map, not the browser, says what each mark was.
  assert.deepEqual(ok.edits.slice(0, 3).map((e) => (e as Extract<ControlEdit, { type: 'mark' }>).from), [null, 'stakeholder', 'developer']);

  const error = (edits: unknown[]) => ('error' in checkControlEdits(map, edits) ? (checkControlEdits(map, edits) as { error: string }).error : '');
  assert.match(error([{ type: 'mark', key: 'module:ci', decides: 'stakeholder' }]), /off limits/);
  assert.match(error([{ type: 'mark', key: 'module:web-shell', decides: 'off-limits' }]), /take back, hand off/);
  assert.match(error([{ type: 'mark', key: 'module:nope', decides: 'stakeholder' }]), /no part or module/);
  assert.match(error([{ type: 'mark', key: 'flow:onboarding', decides: 'stakeholder' }]), /no part or module/);
  assert.match(error([{ type: 'always-ask', text: 'The change deletes user data, or shows user data to people who could not see it before.' }]), /already/);
  assert.match(error([{ type: 'always-ask', text: 'x'.repeat(301) }]), /at most/);
  assert.match(error([{ type: 'mark', key: 'module:core', decides: 'stakeholder' }]), /already in the map/);
  assert.match(error([]), /no changes/);
});

test('control requests - the issue records her name and the time, and its prompt makes a decision that she answered', async () => {
  const map = await agosMap();
  const { edits } = checkControlEdits(map, [{ type: 'mark', key: 'module:core', decides: 'developer' }, { type: 'always-ask', text: 'The change sends an email to a client.' }]) as { edits: ControlEdit[] };
  const { title, body } = controlIssue(map, 'atralice/appmap', edits, AGOS, AT);
  assert.equal(title, 'Agos: Hand off Core library to the developer; Always ask: "The change sends an email to a client."');
  assert.match(body, /Agos asked for these changes in AppMap on 2026-10-07 10:30 UTC/);
  assert.ok(body.includes(CONTROL_MARKER));

  const issue = { number: 140, title, html_url: 'https://github.com/atralice/appmap/issues/140', body, created_at: AT.toISOString(), user: { type: 'Bot', login: 'appmap-app[bot]' } };
  const request = parseControlIssue(issue, 'AppMap-App[bot]')!;
  assert.equal(request.issue, 140);
  assert.match(request.prompt, /module:core \("Core library"\): mark it critical; the developer decides \(it was critical; the stakeholder decides\)/);
  assert.match(request.prompt, /Add an always-ask item: "The change sends an email to a client\."/);
  assert.match(request.prompt, /by: agos and at: 2026-10-07/);
  assert.match(request.prompt, /answer \{ value: "yes", by: agos, at: "2026-10-07"/);
  assert.match(request.prompt, /Use id D-140-1 and raised_in: https:\/\/github.com\/atralice\/appmap\/issues\/140\. The pull request says "Closes #140"\./);
  // Only issues that AppMap's own App opened count: neither a person nor another bot can open one in her name.
  assert.equal(parseControlIssue({ ...issue, user: { type: 'User', login: 'appmap-app[bot]' } }, 'appmap-app[bot]'), null);
  assert.equal(parseControlIssue({ ...issue, user: { type: 'Bot', login: 'github-actions[bot]' } }, 'appmap-app[bot]'), null);
  assert.equal(parseControlIssue(issue, ''), null);
  assert.equal(parseControlIssue({ ...issue, body: 'no marker' }, 'appmap-app[bot]'), null);
  assert.equal(parseControlIssue({ ...issue, body: `${CONTROL_MARKER}\n<!-- /appmap:control-prompt -->` }, 'appmap-app[bot]'), null);
});

test('control requests - the change the agent writes passes the merge gate only with her answered decision', async () => {
  const base = await agosMap();
  // The agent hands Core library off, as the prompt says.
  const control = { ...base.control, critical: base.control.critical!.map((m) => (m.subject === 'module:core' ? { ...m, decides: 'developer' as const, at: '2026-10-07' } : m)) };
  const without = { ...base, control } as AppMap;
  assert.equal(approvalLines(base, without, ['.map/control.yaml']).length, 1, 'a hand-off with no decision of hers fails the gate');
  const hers: Decision = {
    uid: '0f8e2c1a-1111-4222-8333-944455556666', id: 'D-140-1', title: 'Control changes by Agos', scope: 'global',
    question: { type: 'noul', instructions: 'Do these control changes apply?' } as any,
    raised_in: 'https://github.com/atralice/appmap/issues/140',
    answer: { value: 'yes', by: 'agos', at: '2026-10-07', recorded_by: 'claude' },
  };
  const withDecision = { ...without, decisions: [...without.decisions, { file: `decisions/${hers.uid}.yaml`, data: hers }] } as AppMap;
  assert.deepEqual(approvalLines(base, withDecision, ['.map/control.yaml', `.map/decisions/${hers.uid}.yaml`]), []);
});

test('control requests - they wait in the developer\'s Needs you, never in anyone else\'s', () => {
  const request = { issue: 140, url: 'u', title: 'Agos: Take back Web app', at: AT.toISOString(), prompt: 'p' };
  const dev = buildNeedsYou('antonio', null, [], null, 'antonio', [request]);
  assert.deepEqual([dev.count, dev.controlRequests.length], [1, 1]);
  const her = buildNeedsYou('agos', null, [], null, 'antonio', [request]);
  assert.deepEqual([her.count, her.controlRequests.length], [0, 0]);
});
