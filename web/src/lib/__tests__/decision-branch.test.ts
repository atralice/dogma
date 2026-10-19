import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { decisionOnBranch } from '../decision-branch';

const onMain = async () => 'answered on main';

test('decision page - a proposal opens from the branch that its link names (D-145-2, D-179-1)', async () => {
  assert.deepEqual(await decisionOnBranch('claude/91-x', 'main', async () => 'proposal', onMain), { found: 'proposal', shown: 'claude/91-x', also: 'main' });
});

test('decision page - after the merge the branch is gone: the page shows the decision from the map of the window', async () => {
  assert.deepEqual(await decisionOnBranch('claude/91-x', 'main', async () => undefined, onMain), { found: 'answered on main', shown: 'claude/91-x', also: 'main', from: 'main' });
  assert.deepEqual(await decisionOnBranch('claude/91-x', 'main', async () => { throw new Error('404'); }, async () => undefined), { found: undefined, shown: 'claude/91-x', also: 'main' });
});

test('decision page - no branch, the same branch, or a name that is not a branch name: the map of the window only', async () => {
  let asked = 0;
  const branch = async () => (asked++, 'x');
  for (const name of [undefined, 'main', '../../user', 'a b']) assert.deepEqual(await decisionOnBranch(name, 'main', branch, onMain), { found: 'answered on main', shown: 'main' }, String(name));
  assert.equal(asked, 0, 'the branch is never read');
});
