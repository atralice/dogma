import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { addEdit, buildEditPrompt, claudeCliLink, claudeDesktopLink, type MapEdit } from '../map-edits';

const reach: MapEdit = { type: 'set', key: 'feature:map-pack', title: 'Map Pack', field: 'reach', from: 'Run map pack.', to: 'Run `map pack <id>`.' };

test('edits - a later edit of the same field replaces the earlier one; editing back cancels it', () => {
  const once = addEdit([], reach);
  const twice = addEdit(once, { ...reach, from: 'Run `map pack <id>`.', to: 'Run map pack again.' });
  assert.equal(twice.length, 1);
  assert.deepEqual(twice[0], { ...reach, to: 'Run map pack again.' });
  assert.deepEqual(addEdit(twice, { ...reach, from: 'Run map pack again.', to: 'Run map pack.' }), []);

  const mark: MapEdit = { type: 'mark', key: 'module:core', title: 'Core', from: null, decides: 'stakeholder' };
  const marked = addEdit(once, mark);
  assert.equal(marked.length, 2);
  assert.deepEqual(addEdit(marked, { ...mark, from: 'stakeholder', decides: null }), once);
});

test('edits - the prompt lists each change and records who made control calls', () => {
  const edits: MapEdit[] = [
    reach,
    { type: 'set', key: 'feature:day', title: 'Workout day', field: 'surface', from: 'trainer', to: 'athlete' },
    { type: 'mark', key: 'module:billing', title: 'Billing', from: null, decides: 'stakeholder' },
    { type: 'mark', key: 'module:admin', title: 'Admin', from: 'developer', decides: null },
    { type: 'always-ask', text: 'Changes to what members see on the workout screen.' },
  ];
  const prompt = buildEditPrompt('atralice/gb', edits, { personId: 'agos', name: 'Agos', login: 'agos-gh' }, '2026-10-03');
  assert.ok(prompt.startsWith('Update the AppMap map of atralice/gb (the .map/ directory).'));
  assert.ok(prompt.includes('1. feature:map-pack ("Map Pack"): set reach to "Run `map pack <id>`." (it was "Run map pack.").'));
  assert.ok(prompt.includes('2. feature:day ("Workout day"): move it to surface:athlete (it was surface:trainer).'));
  assert.ok(prompt.includes('3. module:billing ("Billing"): mark it critical; the stakeholder decides.'));
  assert.ok(prompt.includes('4. module:admin ("Admin"): remove its critical mark.'));
  assert.ok(prompt.includes('5. Add an always-ask item: "Changes to what members see on the workout screen."'));
  assert.ok(prompt.includes('Record the control changes and answers with by: agos and at: 2026-10-03.'));
  assert.ok(prompt.includes('Run `map validate`'));
});

test('edits - an unknown person is never guessed; plain map edits need no person', () => {
  const mark: MapEdit = { type: 'mark', key: 'module:core', title: 'Core', from: null, decides: 'off-limits' };
  const prompt = buildEditPrompt('a/b', [mark], { name: 'Sam', login: 'sam' }, '2026-10-03');
  assert.ok(prompt.includes('Sam (GitHub @sam) made these calls in the web app, but is not in people in .map/appmap.yaml. Ask the developer which person id to use for by. Do not guess.'));
  assert.ok(!buildEditPrompt('a/b', [reach], null, '2026-10-03').includes('Record the control changes'));
});

test('edits - harness links carry the repo and the encoded prompt', () => {
  assert.equal(claudeCliLink('atralice/gb', 'Fix: a & b'), 'claude-cli://open?repo=atralice%2Fgb&q=Fix%3A%20a%20%26%20b');
  assert.equal(claudeDesktopLink('x y'), 'claude://code/new?q=x%20y');
});

test('edits - answering an open question, and changing an answer with a new decision', () => {
  const actor = { personId: 'antonio', name: 'Antonio', login: 'atralice' };
  const uid = '0e1d2c3b-0000-4000-8000-000000000015';
  const answer = buildEditPrompt('a/b', [{ type: 'answer', uid, id: 'D-15', title: 'Hook when the map is broken', value: 'allow', label: 'Allow the edit.', why: 'Never block on a broken map.' }], actor, '2026-10-04');
  assert.ok(answer.includes('Answer D-15 ("Hook when the map is broken") with "Allow the edit."'));
  assert.ok(answer.includes(`In .map/decisions/${uid}.yaml, add answer with value "allow"`));
  assert.ok(answer.includes('why: "Never block on a broken map." (their words)'));
  assert.ok(answer.includes('Record the control changes and answers with by: antonio and at: 2026-10-04.'));
  const noReason = buildEditPrompt('a/b', [{ type: 'answer', uid, id: 'D-15', title: 'T', value: 2, label: 'Medium' }], actor, '2026-10-04');
  assert.ok(noReason.includes('value 2,') && noReason.includes('they gave no reason, so leave out why'));
  const change = buildEditPrompt('a/b', [{ type: 'answer', uid, id: 'D-6', title: 'Where proof goes', value: 'pr-branch', label: 'Committed on the branch.', change: true }], actor, '2026-10-04');
  assert.ok(change.includes('Do not edit D-6: add a new file .map/decisions/<new UUID>.yaml with the next free D-number'));
  assert.ok(change.includes(`supersedes: ${uid}`));
});

test('edits - granting and revoking a tool records who did it', () => {
  const actor = { personId: 'antonio', name: 'Antonio', login: 'atralice' };
  const grant = buildEditPrompt('a/b', [{ type: 'tool', id: 'worktree-init', name: 'Worktree setup', verdict: 'grant' }], actor, '2026-10-04');
  assert.ok(grant.includes('grant the tool worktree-init ("Worktree setup"): set status: granted, and add granted_by and granted_at'));
  assert.ok(grant.includes('by: antonio and at: 2026-10-04'));
  const revoke = buildEditPrompt('a/b', [{ type: 'tool', id: 'railway', name: 'Railway', verdict: 'revoke' }], actor, '2026-10-04');
  assert.ok(revoke.includes('revoke the tool railway ("Railway"): set status: missing'));
});
