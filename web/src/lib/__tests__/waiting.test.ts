import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { age, buildWaitingStrip, type OpenPullState } from '../waiting';

const pr = (number: number, over: Partial<OpenPullState> = {}): OpenPullState => ({
  number,
  title: `PR ${number}`,
  url: `https://github.com/a/b/pull/${number}`,
  draft: false,
  createdAt: '2026-10-01T00:00:00Z',
  lastCommitAt: '2026-10-02T00:00:00Z',
  reviews: [],
  ...over,
});
const developer = { personId: 'antonio', login: 'atralice' };

test('waiting - finished work waits for the developer: not drafts, not reviewed since the last commit', () => {
  const view = buildWaitingStrip({
    fullName: 'a/b',
    pulls: [
      pr(1),
      pr(2, { draft: true }),
      pr(3, { reviews: [{ login: 'Atralice', state: 'APPROVED', at: '2026-10-03T00:00:00Z' }] }),
      // Changes asked, then a new commit: it waits again.
      pr(4, { lastCommitAt: '2026-10-04T00:00:00Z', reviews: [{ login: 'atralice', state: 'CHANGES_REQUESTED', at: '2026-10-03T00:00:00Z' }] }),
      // A comment is not a review decision.
      pr(5, { lastCommitAt: '2026-09-30T00:00:00Z', reviews: [{ login: 'atralice', state: 'COMMENTED', at: '2026-10-03T00:00:00Z' }] }),
    ],
    decisions: [
      { pr: 4, decisionId: 'D-80-1', assignee: 'antonio', since: '2026-10-01T12:00:00Z' },
      { pr: 4, decisionId: 'D-80-2', assignee: 'agos', since: '2026-09-01T00:00:00Z' },
    ],
    viewer: { personId: 'antonio', login: 'atralice' },
    developer,
  });
  assert.deepEqual(view.items.map((i) => [i.kind, i.ref, i.since]), [
    ['review', '#5', '2026-09-30T00:00:00Z'],
    ['decision', 'D-80-1', '2026-10-01T12:00:00Z'],
    ['review', '#1', '2026-10-02T00:00:00Z'],
    ['review', '#4', '2026-10-04T00:00:00Z'],
  ]);
  assert.equal(view.oldest, '2026-09-30T00:00:00Z');
});

test('waiting - someone who is not the developer sees only the decisions they answer', () => {
  const view = buildWaitingStrip({
    fullName: 'a/b',
    pulls: [pr(1)],
    decisions: [{ pr: 1, decisionId: 'D-1-1', assignee: 'agos', since: '2026-10-01T00:00:00Z' }],
    viewer: { personId: 'agos', login: 'agos' },
    developer,
  });
  assert.deepEqual(view.items.map((i) => i.ref), ['D-1-1']);
  assert.equal(buildWaitingStrip({ fullName: 'a/b', pulls: null, decisions: null, viewer: {}, developer }).oldest, undefined);
});

test('waiting - age reads in minutes, hours, then days', () => {
  const now = new Date('2026-10-05T12:00:00Z');
  assert.equal(age('2026-10-05T11:50:00Z', now), '10 min');
  assert.equal(age('2026-10-05T02:00:00Z', now), '10 h');
  assert.equal(age('2026-10-01T12:00:00Z', now), '4 d');
});
