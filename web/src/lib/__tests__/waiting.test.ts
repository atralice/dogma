import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { age, reviewsFor, type OpenPullState } from '../waiting';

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

test('waiting - finished work waits for the developer: not drafts, not reviewed since the last commit; oldest first', () => {
  const reviews = reviewsFor(
    [
      pr(1),
      pr(2, { draft: true }),
      pr(3, { reviews: [{ login: 'Atralice', state: 'APPROVED', at: '2026-10-03T00:00:00Z' }] }),
      // Changes asked, then a new commit: it waits again.
      pr(4, { lastCommitAt: '2026-10-04T00:00:00Z', reviews: [{ login: 'atralice', state: 'CHANGES_REQUESTED', at: '2026-10-03T00:00:00Z' }] }),
      // A comment is not a review decision.
      pr(5, { lastCommitAt: '2026-09-30T00:00:00Z', reviews: [{ login: 'atralice', state: 'COMMENTED', at: '2026-10-03T00:00:00Z' }] }),
      // No commit read: it waits since it opened.
      pr(6, { lastCommitAt: null, createdAt: '2026-09-29T00:00:00Z' }),
    ],
    'atralice',
  );
  assert.deepEqual(reviews.map((r) => [r.ref, r.since]), [
    ['#6', '2026-09-29T00:00:00Z'],
    ['#5', '2026-09-30T00:00:00Z'],
    ['#1', '2026-10-02T00:00:00Z'],
    ['#4', '2026-10-04T00:00:00Z'],
  ]);
  assert.deepEqual(reviews[2], { ref: '#1', label: 'PR 1', url: 'https://github.com/a/b/pull/1', since: '2026-10-02T00:00:00Z' });
});

test('waiting - age reads in minutes, hours, then days', () => {
  const now = new Date('2026-10-05T12:00:00Z');
  assert.equal(age('2026-10-05T11:50:00Z', now), '10 min');
  assert.equal(age('2026-10-05T02:00:00Z', now), '10 h');
  assert.equal(age('2026-10-01T12:00:00Z', now), '4 d');
});
