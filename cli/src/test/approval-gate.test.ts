import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join, dirname } from 'path';
import { execFileSync } from 'child_process';
import { approvalComment, approvalLines, approvalStatus, parseApprovals, stakeholderSubjects, type Approval, type AppMap, type PullReview } from '@appmap/core';
import { load } from '../cli-adapter.js';
import { GitFS, pullApprovalLines } from '../approval-gate.js';
import { loadMap } from '@appmap/core';

type Files = Record<string, string>;

function repo(files: Files): string {
  const root = mkdtempSync(join(tmpdir(), 'appmap-approval-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const mapFiles = (stakeholder = 'agos', extra: Files = {}): Files => ({
  '.map/appmap.yaml': `schema_version: 4
name: bloc
people:
  - { id: antonio, name: Antonio, role: Developer, github: atralice }
  - { id: agos, name: Agos, role: Owner }
  - { id: claude, name: Claude, role: Coding agent, agent: true }
`,
  '.map/surfaces/trainer.yaml': 'id: trainer\ntitle: Trainer\nwhat: The app for trainers.\nreach: Sign in.\n',
  '.map/features/payments.yaml': 'id: payments\nsurface: trainer\ntitle: Membership payments\nwhat: Who paid.\nreach: Payments.\nentry: [src/payments]\nzones: [billing]\n',
  '.map/zones/billing.yaml': 'id: billing\ntitle: Billing library\npaths: [src/lib/billing/**]\n',
  '.map/zones/ui.yaml': 'id: ui\ntitle: UI kit\npaths: [src/ui/**]\n',
  '.map/control.yaml': `developer: antonio
stakeholder: ${stakeholder}
critical:
  - { subject: zone:billing, decides: stakeholder, by: agos, at: 2026-10-05 }
`,
  ...extra,
});

const mapOf = async (files: Files): Promise<AppMap> => (await load(repo(files))).map;

const APP = 'appmap-test[bot]';
const appReview = (a: Approval, at = '2026-10-07T10:00:00Z', login = APP): PullReview => ({
  user: { login, type: 'Bot' },
  state: 'COMMENTED',
  commit_id: a.sha,
  submitted_at: at,
  body: approvalComment(a, 'Agos', ['Billing library']),
});

const PROPOSAL = (uid: string) => ({
  [`.map/decisions/${uid}.yaml`]: `uid: ${uid}
id: D-96-1
title: Grace days
question: { type: noul, instructions: Is there a grace period? }
scope: zone:billing
raised_in: https://github.com/x/y/issues/96
proposed: { value: "yes", by: claude, at: "2026-10-07", why: Members pay late. }
`,
});

test('approval - a pull request that touches none of her parts never waits on her', async () => {
  const base = await mapOf(mapFiles());
  const s = await approvalStatus({ base, head: base, files: ['src/ui/button.tsx', 'README.md'], headSha: 'h1', reviews: [] });
  assert.equal(s.state, 'not-needed');
  assert.deepEqual(approvalLines(base, s), []);
});

test('approval - a change in her part needs her approval at the head; the gate names the part and her', async () => {
  const base = await mapOf(mapFiles());
  assert.deepEqual(stakeholderSubjects(base, ['src/lib/billing/fees.ts', 'src/payments/page.tsx', 'src/ui/x.ts']), ['zone:billing']);
  const missing = await approvalStatus({ base, head: base, files: ['src/lib/billing/fees.ts'], headSha: 'h1', reviews: [], appLogin: APP });
  assert.equal(missing.state, 'missing');
  assert.match(approvalLines(base, missing)[0], /changes Billing library\. Agos approves the decision part in AppMap/);

  const approved = await approvalStatus({ base, head: base, files: ['src/lib/billing/fees.ts'], headSha: 'h1', appLogin: APP, reviews: [appReview({ by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'approved' })] });
  assert.equal(approved.state, 'approved');
  assert.deepEqual(approvalLines(base, approved), []);
});

test('approval - only reviews by the AppMap App count, only for the stakeholder of the base map', async () => {
  const base = await mapOf(mapFiles());
  const a: Approval = { by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'approved' };
  // Anyone can write the marker in a comment: a person's review, or another bot, does not count.
  assert.deepEqual(parseApprovals(base, [{ ...appReview(a), user: { login: 'mallory', type: 'User' } }], APP), []);
  assert.deepEqual(parseApprovals(base, [appReview(a, undefined, 'other[bot]')], APP), []);
  // An approval "by" somebody who is not the stakeholder does not count.
  assert.deepEqual(parseApprovals(base, [appReview({ ...a, by: 'antonio' })], APP), []);
  assert.equal(parseApprovals(base, [appReview(a)], APP.toUpperCase()).length, 1);
});

test('approval - a head map that removes her from control does not remove her approval', async () => {
  const base = await mapOf(mapFiles());
  const head = await mapOf(mapFiles('antonio'));
  const s = await approvalStatus({ base, head, files: ['src/lib/billing/fees.ts', '.map/control.yaml'], headSha: 'h1', reviews: [] });
  assert.equal(s.state, 'missing');
});

test('approval - a decision that she decides on the branch needs her approval too', async () => {
  const U = '96969696-9696-4969-8969-969696969696';
  const base = await mapOf(mapFiles());
  const head = await mapOf(mapFiles('agos', PROPOSAL(U)));
  const s = await approvalStatus({ base, head, files: [`.map/decisions/${U}.yaml`], headSha: 'h1', reviews: [] });
  assert.equal(s.state, 'missing');
  assert.deepEqual(s.subjects, []);
  assert.match(approvalLines(base, s)[0], /has D-96-1\. Agos approves/);
});

test('approval - a rejection blocks with her reason until she approves a later commit', async () => {
  const base = await mapOf(mapFiles());
  const files = ['src/lib/billing/fees.ts'];
  const rejected = appReview({ by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'rejected', why: 'No fee on the first month -- never.' });
  const s = await approvalStatus({ base, head: base, files, headSha: 'h2', appLogin: APP, reviews: [rejected] });
  assert.equal(s.state, 'rejected');
  assert.match(approvalLines(base, s)[0], /Agos rejected this pull request on 2026-10-07: No fee on the first month -- never\./);
  const later = appReview({ by: 'agos', at: '2026-10-08', sha: 'h2', verdict: 'approved' }, '2026-10-08T10:00:00Z');
  // The latest verdict wins, whatever order GitHub lists them in.
  assert.equal((await approvalStatus({ base, head: base, files, headSha: 'h2', appLogin: APP, reviews: [later, rejected] })).state, 'approved');
});

test('approval - holds after later commits until they change her part (D-92-2)', async () => {
  const base = await mapOf(mapFiles());
  const reviews = [appReview({ by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'approved' })];
  const input = { base, head: base, files: ['src/lib/billing/fees.ts', 'src/ui/a.ts'], headSha: 'h3', appLogin: APP, reviews };
  const techOnly = await approvalStatus({ ...input, changedFrom: async () => ['src/ui/a.ts', '.map/decisions/x.yaml'] });
  assert.equal(techOnly.state, 'approved');
  const herPart = await approvalStatus({ ...input, changedFrom: async () => ['src/lib/billing/fees.ts'] });
  assert.equal(herPart.state, 'stale');
  assert.match(approvalLines(base, herPart)[0], /Commits after Agos approved \(at h1\) change Billing library\. Agos approves again/);
  // A force push: the approved commit is gone, so she approves again.
  const gone = await approvalStatus({ ...input, changedFrom: async () => null });
  assert.equal(gone.state, 'stale');
  assert.match(approvalLines(base, gone)[0], /not in this pull request any more/);
});

test('approval - one person in both roles: their own GitHub review counts as the approval', async () => {
  const base = await mapOf(mapFiles('antonio'));
  const files = ['src/lib/billing/fees.ts'];
  const own = (state: string, body = ''): PullReview => ({ user: { login: 'AtRalice', type: 'User' }, state, commit_id: 'h1', submitted_at: '2026-10-07T10:00:00Z', body });
  assert.equal((await approvalStatus({ base, head: base, files, headSha: 'h1', reviews: [own('COMMENTED')] })).state, 'approved');
  assert.match(approvalLines(base, await approvalStatus({ base, head: base, files, headSha: 'h1', reviews: [] }))[0], /Antonio approves the decision part with a review of this pull request\./);
  const no = await approvalStatus({ base, head: base, files, headSha: 'h1', reviews: [own('CHANGES_REQUESTED', 'Keep the old fee.')] });
  assert.equal(no.state, 'rejected');
  assert.equal(no.latest?.why, 'Keep the old fee.');
  // With a separate stakeholder, the developer's review is the code approval only.
  const two = await mapOf(mapFiles());
  assert.equal((await approvalStatus({ base: two, head: two, files, headSha: 'h1', reviews: [own('APPROVED')] })).state, 'missing');
});

test('approval - the marker survives a reason that has --> in it', async () => {
  const base = await mapOf(mapFiles());
  const a: Approval = { by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'rejected', why: 'a --> b <!-- c' };
  assert.deepEqual(parseApprovals(base, [appReview(a)], APP), [a]);
});

test('approval gate - map gate --pr reads the pull request, its files, reviews and the compare from GitHub', async () => {
  const base = await mapOf(mapFiles());
  const calls: string[] = [];
  const responses: Record<string, unknown> = {
    '/pulls/7': { head: { sha: 'h2' }, base: { ref: 'main' } },
    '/pulls/7/files?per_page=100&page=1': [{ filename: 'src/lib/billing/new.ts', previous_filename: 'src/lib/billing/old.ts' }],
    '/pulls/7/reviews?per_page=100&page=1': [appReview({ by: 'agos', at: '2026-10-07', sha: 'h1', verdict: 'approved' })],
    '/compare/h1...h2': { files: [{ filename: 'src/ui/a.ts' }] },
  };
  const fakeFetch = (async (url: string) => {
    const path = url.replace('https://api.github.com/repos/x/y', '');
    calls.push(path);
    const body = responses[path];
    return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body } as Response;
  }) as typeof fetch;
  const lines = await pullApprovalLines('/nowhere', base, 7, { token: 't', repo: 'x/y', fetch: fakeFetch }, APP, base);
  assert.deepEqual(lines, []);
  assert.ok(calls.includes('/compare/h1...h2'));

  responses['/compare/h1...h2'] = { files: [{ filename: 'src/lib/billing/fees.ts' }] };
  assert.match((await pullApprovalLines('/nowhere', base, 7, { token: 't', repo: 'x/y', fetch: fakeFetch }, APP, base))[0], /Agos approves again/);
});

test('approval gate - GitFS loads the map of a commit, not of the disk', async () => {
  const root = repo(mapFiles());
  const git = (...a: string[]) => execFileSync('git', ['-C', root, ...a], { stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '.');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base');
  writeFileSync(join(root, '.map/control.yaml'), 'developer: antonio\nstakeholder: antonio\n');
  const atCommit = await loadMap(new GitFS(root, 'HEAD'), '.map');
  assert.equal(atCommit.control.stakeholder, 'agos');
  assert.equal(atCommit.zones.length, 2);
  assert.deepEqual(atCommit.errors.filter(e => e.fatal), []);
});
