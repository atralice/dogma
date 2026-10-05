import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BranchInbox } from '../../app/r/[owner]/[repo]/decisions/BranchInbox';
import type { BranchDecision, BranchDecisions } from '../branch-inbox';

const decision = (uid: string, over: Partial<BranchDecision> = {}): BranchDecision => ({
  uid,
  id: `D-80-${uid}`,
  title: `Question ${uid}`,
  question: 'Which one?',
  options: [{ value: 'a', label: 'Option A' }, { value: 'b', label: 'Option B' }],
  state: 'proposed',
  proposed: { value: 'a', label: 'Option A', by: 'Claude' },
  assignee: { id: 'antonio', name: 'Antonio Tralice' },
  scope: 'global',
  scopeTitle: 'Whole app',
  since: '2026-10-05T00:00:00Z',
  ...over,
});

const inbox: BranchDecisions[] = [
  {
    pr: 110,
    branch: 'claude/80-inbox',
    url: 'https://github.com/atralice/appmap/pull/110',
    decisions: [decision('1'), decision('2', { posted: { name: 'Antonio Tralice', at: '2026-10-05', label: 'Option B', refused: { label: 'Option A', why: 'Too narrow.' } } })],
    afterReview: 'Pull request #110 in atralice/appmap (branch claude/80-inbox) has answers',
  },
];
const answer = async () => ({ ok: true as const, url: 'x' });

test('branch answers - the person who decides gets the form; a posted answer waits for the agent; the prompt hands it off', () => {
  const html = renderToStaticMarkup(createElement(BranchInbox, { owner: 'atralice', repo: 'appmap', inbox, personId: 'antonio', answer }));
  assert.equal(html.match(/aria-label="Answer D-80-1"/g)?.length, 1, 'one form: for the open item');
  assert.ok(!html.includes('aria-label="Answer D-80-2"'), 'no form for the answered item');
  assert.ok(html.includes('Refuse the suggestion (Option A)'));
  assert.ok(html.includes('Antonio Tralice answered on 2026-10-05: Option B; refused &quot;Option A&quot; (Too narrow.). Waiting for the agent'));
  assert.ok(html.includes('Copy prompt'));
  // Someone else sees the cards, not the form.
  const other = renderToStaticMarkup(createElement(BranchInbox, { owner: 'atralice', repo: 'appmap', inbox, personId: 'agos', answer }));
  assert.ok(!other.includes('aria-label="Answer D-80-1"'));
});
