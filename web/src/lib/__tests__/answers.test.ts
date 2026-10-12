import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { DEFAULT_PROMPTS, type Decision } from '@appmap/core';
import { afterReviewPrompt, answerComment, checkAnswer, parseAnswers } from '../answers';

const d: Decision = {
  uid: 'u-1',
  id: 'D-80-1',
  title: 'Archived clients in search',
  question: { type: 'choice', instructions: 'Show archived clients?', criteria: { hide: 'Hide them.', show: 'Show them, marked.' } },
  scope: 'feature:decisions-page',
  proposed: { value: 'hide', by: 'claude', at: '2026-10-05', why: 'Shorter search.' },
};
const BOT = 'appmap-dev[bot]';

test('answers - only an option of the question; a refusal needs a reason', () => {
  assert.deepEqual(checkAnswer(d, 'antonio', { value: 'show', why: ' People come back. ' }, '2026-10-05'), {
    uid: 'u-1', id: 'D-80-1', by: 'antonio', at: '2026-10-05', value: 'show', why: 'People come back.',
  });
  assert.match((checkAnswer(d, 'antonio', { value: 'maybe' }, '2026-10-05') as any).error, /not an option/);
  assert.match((checkAnswer(d, 'antonio', {}, '2026-10-05') as any).error, /Pick an option/);
  assert.match((checkAnswer(d, 'antonio', { refuse: true }, '2026-10-05') as any).error, /Say why/);
  assert.match((checkAnswer(d, 'antonio', { refuse: true, value: 'hide', why: 'x' }, '2026-10-05') as any).error, /same option/);
  assert.deepEqual(checkAnswer(d, 'antonio', { refuse: true, why: 'Coaches need history.' }, '2026-10-05'), {
    uid: 'u-1', id: 'D-80-1', by: 'antonio', at: '2026-10-05', refused: { value: 'hide', why: 'Coaches need history.' },
  });
  assert.match((checkAnswer({ ...d, answer: { value: 'hide', by: 'antonio', at: '2026-10-05' } }, 'antonio', { value: 'show' }, '2026-10-05') as any).error, /already has an answer/);
});

test('answers - the review comment carries the answer, and AppMap reads back only its own comments', () => {
  const a = checkAnswer(d, 'antonio', { value: 'show', why: 'They come back --> often.' }, '2026-10-05') as any;
  const body = answerComment(a, d, 'Antonio Tralice');
  assert.match(body, /^\*\*Antonio Tralice answered D-80-1\*\* \(Archived clients in search\) in AppMap\.\nAnswer: Show them, marked\.\nWhy: They come back --> often\./);
  // The reason cannot end the HTML comment early.
  assert.equal(body.split('-->').length, 3);
  assert.deepEqual(parseAnswers([{ body, user: { login: BOT, type: 'Bot' } }], BOT), [a]);
  // Someone else writing the same marker does not count.
  assert.deepEqual(parseAnswers([{ body, user: { login: 'mallory', type: 'User' } }], BOT), []);
  assert.deepEqual(parseAnswers([{ body, user: { login: 'other[bot]', type: 'Bot' } }], BOT), []);
  // A later answer to the same decision replaces the earlier one.
  const later = answerComment({ ...a, value: 'hide', why: undefined }, d, 'Antonio Tralice');
  assert.deepEqual(parseAnswers([{ body, user: { login: BOT, type: 'Bot' } }, { body: later, user: { login: BOT, type: 'Bot' } }], BOT).map((x) => x.value), ['hide']);
});

test('answers - the after-review prompt tells the agent exactly what to write', () => {
  const prompt = afterReviewPrompt(DEFAULT_PROMPTS['after-review'], 'atralice/appmap', 110, 'claude/80-inbox', [
    { uid: 'u-1', id: 'D-80-1', by: 'antonio', at: '2026-10-05', value: 'show', why: 'They come back.' },
    { uid: 'u-2', id: 'D-80-2', by: 'antonio', at: '2026-10-05', refused: { value: 'hide', why: 'Coaches need history.' } },
  ]);
  assert.match(prompt, /^Pull request #110 in atralice\/appmap \(branch claude\/80-inbox\)/);
  assert.ok(prompt.includes('answer: { value: "show", by: antonio, at: "2026-10-05", why: "They come back.", recorded_by: <your agent id from people in .map/appmap.yaml> }'));
  assert.ok(prompt.includes('refused: add { value: "hide", why: "Coaches need history.", by: antonio, at: "2026-10-05", recorded_by: <your agent id> }'));
  assert.ok(prompt.includes('propose another option'));
  assert.ok(prompt.includes('Do not merge.'));
});
