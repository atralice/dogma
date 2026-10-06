import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { approvalComment, PROOF_END, PROOF_START, SUMMARY_END, SUMMARY_START, type AppMap, type Approval, type PullReview } from '@appmap/core';
import { ownMap } from './fake-github';
import { buildPullApprovals, proofPreview, rejectionPrompt } from '../pull-approvals';
import { buildNeedsYou } from '../dashboard';
import type { OpenPull } from '../open-pulls';

const APP = 'appmap[bot]';

/** AppMap's own map with a separate stakeholder, Agos, who keeps zone:core. */
async function twoPeople(): Promise<AppMap> {
  const map = await ownMap();
  return {
    ...map,
    config: { ...map.config, people: [...(map.config.people ?? []), { id: 'agos', name: 'Agos', role: 'Owner' }] },
    control: { ...map.control, stakeholder: 'agos' },
  };
}

const BODY = `Closes #96\n${SUMMARY_START}\n## Plain summary\n\nThe merge waits for Agos.\n${SUMMARY_END}\n${PROOF_START}\n**Preview:** https://web-appmap-pr-7.up.railway.app: the stack\n${PROOF_END}`;

const open = (map: AppMap, over: Partial<OpenPull> = {}): OpenPull => ({
  number: 7, title: 'Gate reads approvals', draft: false, branch: 'claude/96', headSha: 'h2', baseRef: 'main', body: BODY,
  files: ['packages/core/src/approvals.ts'], subjects: ['zone:core'], inbox: [], map, ...over,
});

const review = (a: Approval): PullReview => ({ user: { login: APP, type: 'Bot' }, state: 'COMMENTED', commit_id: a.sha, submitted_at: `${a.at}T10:00:00Z`, body: approvalComment(a, 'Agos', []) });

test('approvals - a pull request in her part waits for her, with the summary, her parts and the preview; no paths', async () => {
  const base = await twoPeople();
  const [a] = await buildPullApprovals('atralice/appmap', base, [open(base), open(base, { number: 8, files: ['README.md'] }), open(base, { number: 9, draft: true })], {}, APP);
  assert.equal(a.pr, 7);
  assert.equal(a.state, 'missing');
  assert.equal(a.stakeholderName, 'Agos');
  assert.deepEqual(a.parts, ['Core library']);
  assert.equal(a.summary, 'The merge waits for Agos.');
  assert.equal(a.preview, 'https://web-appmap-pr-7.up.railway.app');
  assert.ok(!JSON.stringify(a.parts).includes('/'));
});

test('approvals - her approval at the head takes it off the list; a later commit in her part brings it back', async () => {
  const base = await twoPeople();
  const approved = { 7: [review({ by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'approved' })] };
  assert.deepEqual(await buildPullApprovals('atralice/appmap', base, [open(base, { headSha: 'h1' })], approved, APP), []);
  assert.deepEqual(await buildPullApprovals('atralice/appmap', base, [open(base)], approved, APP, async () => ['web/src/app/page.tsx']), []);
  const [stale] = await buildPullApprovals('atralice/appmap', base, [open(base)], approved, APP, async () => ['packages/core/src/control.ts']);
  assert.equal(stale.state, 'stale');
  assert.deepEqual(stale.changedSince, ['Core library']);
});

test('approvals - Needs you: she sees what waits for her; the developer gets her rejection to send to the agent', async () => {
  const base = await twoPeople();
  const [waiting] = await buildPullApprovals('atralice/appmap', base, [open(base)], {}, APP);
  const hers = buildNeedsYou('agos', [], [], [], 'antonio', [waiting]);
  assert.equal(hers.count, 1);
  assert.equal(hers.approvals[0].pr, 7);
  // The developer does not approve for her.
  assert.equal(buildNeedsYou('antonio', [], [], [], 'antonio', [waiting]).approvals.length, 0);
  // One person in both roles: their GitHub review is the approval, so there is no card.
  assert.equal(buildNeedsYou('antonio', [], [], [], 'antonio', [{ ...waiting, stakeholder: 'antonio' }]).approvals.length, 0);

  const rejected = { 7: [review({ by: 'agos', at: '2026-10-07', sha: 'h2', verdict: 'rejected', why: 'Members must see the fee first.' })] };
  const [no] = await buildPullApprovals('atralice/appmap', base, [open(base)], rejected, APP);
  assert.equal(buildNeedsYou('agos', [], [], [], 'antonio', [no]).count, 0);
  const dev = buildNeedsYou('antonio', [], [], [], 'antonio', [no]);
  assert.equal(dev.count, 1);
  assert.equal(dev.handoffs[0].kind, 'rejection');
  assert.deepEqual(dev.handoffs[0].lines, ['Agos rejected the decision part: "Members must see the fee first."']);
  assert.match(dev.handoffs[0].prompt, /Her reason, in her words: "Members must see the fee first\."/);
  assert.match(rejectionPrompt('atralice/appmap', no), /Do not merge: Agos looks again in AppMap/);

  // The agent pushes a fix: the card is hers again, and the developer's hand-off is gone.
  const [fixed] = await buildPullApprovals('atralice/appmap', base, [open(base, { headSha: 'h3' })], rejected, APP);
  assert.deepEqual([fixed.state, fixed.staleReason], ['stale', 'rejected']);
  assert.equal(buildNeedsYou('agos', [], [], [], 'antonio', [fixed]).approvals.length, 1);
  assert.deepEqual(buildNeedsYou('antonio', [], [], [], 'antonio', [fixed]).handoffs, []);
});

test('approvals - the preview comes only from the proof bundle', () => {
  assert.equal(proofPreview('**Preview:** https://evil.example'), undefined);
  assert.equal(proofPreview(BODY), 'https://web-appmap-pr-7.up.railway.app');
  assert.equal(proofPreview(null), undefined);
});
