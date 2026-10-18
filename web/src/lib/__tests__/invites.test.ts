import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap } from '@appmap/core';
import { testDb } from './pglite';
import { ownMap } from './fake-github';
import { migrate } from '../db/migrations';
import { dropAll, dropRepos } from '../db/rebuild';
import { createInvite, invitedAccess, isInvitedPersonActive, isInvitedRepo, redeemInvite } from '../invites';
import { signedInPerson, visitorKey } from '../signed-in-person';
import { isInvitedPage } from '../invited-pages';

const REPO = 'atralice/appmap';
const NOW = new Date('2026-10-07T10:00:00Z');

test('invites - a link works once, for 7 days, and makes a login identity only in the database', async () => {
  const db = await testDb();
  const code = await createInvite(db, REPO, 'agos', 'ATRALICE', NOW);
  assert.ok(code.length >= 40);
  // Only a hash of the code is stored.
  const stored = JSON.stringify((await db.query('SELECT * FROM appmap.invites')).rows);
  assert.ok(!stored.includes(code));

  const who = await redeemInvite(db, code, new Date(NOW.getTime() + 60_000));
  assert.deepEqual({ ...who, userId: typeof who?.userId, since: typeof who?.since }, { userId: 'number', personId: 'agos', repo: REPO, since: 'string' });
  assert.equal(await redeemInvite(db, code, NOW), null, 'a used link does not work again');
  assert.equal(await redeemInvite(db, 'made-up', NOW), null);

  const late = await createInvite(db, REPO, 'agos', 'atralice', NOW);
  assert.equal(await redeemInvite(db, late, new Date(NOW.getTime() + 8 * 86_400_000)), null, 'an expired link does not work');

  // A new link for the same person keeps one login identity.
  const again = await redeemInvite(db, await createInvite(db, REPO, 'agos', 'atralice', NOW), NOW);
  assert.equal(again?.userId, who?.userId);
  const audit = (await db.query<{ actor: string; action: string }>('SELECT actor, action FROM appmap.audit_log ORDER BY id')).rows;
  assert.deepEqual(audit.map((a) => a.action), ['invite', 'invite.redeem', 'invite', 'invite', 'invite.redeem']);
  assert.deepEqual([audit[0].actor, audit[1].actor], ['atralice', 'person:agos']);
});

test('invites - a rebuild ends every invited session: people are invited again (spec 4d)', async () => {
  const db = await testDb();
  const who = (await redeemInvite(db, await createInvite(db, REPO, 'agos', 'atralice', NOW), NOW))!;
  assert.equal(await isInvitedPersonActive(db, who), true);
  assert.equal(await isInvitedPersonActive(db, { ...who, repo: 'other/repo' }), false);
  await dropRepos(db, [REPO]);
  assert.equal(await isInvitedPersonActive(db, who), false);

  const who2 = (await redeemInvite(db, await createInvite(db, REPO, 'agos', 'atralice', NOW), NOW))!;
  await dropAll(db);
  await migrate(db);
  assert.equal(await isInvitedPersonActive(db, who2), false);

  // After a full rebuild the ids start again: the new row of the same person has the old id, but not the old session.
  await new Promise((r) => setTimeout(r, 5));
  const fresh = (await redeemInvite(db, await createInvite(db, REPO, 'agos', 'atralice', NOW), NOW))!;
  assert.equal(fresh.userId, who.userId, 'the test needs the id to repeat');
  assert.equal(await isInvitedPersonActive(db, fresh), true);
  assert.equal(await isInvitedPersonActive(db, who), false, 'an old session never matches a row made again');
  assert.equal(await isInvitedPersonActive(db, { ...fresh, since: undefined as unknown as string }), false);
});

test('invites - an invited person opens only the invited repo, the same window with fewer areas, also when the repo is private (D-172-1)', () => {
  const ok = { appMode: true, sameRepo: true, active: true, inInstallation: true, owner: 'atralice', repo: 'appmap', path: '/r/atralice/appmap' };
  for (const path of ['/r/atralice/appmap', '/r/atralice/appmap?node=map', '/r/atralice/appmap/map', '/r/atralice/appmap/f/sign-in', '/r/atralice/appmap/fl/onboarding', '/r/atralice/appmap/decisions', '/r/atralice/appmap/decisions/abc', '/r/atralice/appmap/control', '/r/atralice/appmap/picture/docs/x.png']) {
    assert.deepEqual(invitedAccess({ ...ok, path }), { kind: 'open' }, path);
  }
  for (const path of ['/r/atralice/appmap/tickets', '/r/atralice/appmap/measure', '/r/atralice/appmap/controlx', '/r/atralice/appmap/overseer', '/r/atralice/other', '/r/atralice/appmapx']) {
    assert.deepEqual(invitedAccess({ ...ok, path }), { kind: 'redirect', to: '/r/atralice/appmap' }, path);
  }
  assert.deepEqual(invitedAccess({ ...ok, sameRepo: false }), { kind: 'not-found' });
  assert.deepEqual(invitedAccess({ ...ok, appMode: false }), { kind: 'not-found' });
  assert.deepEqual(invitedAccess({ ...ok, inInstallation: false }), { kind: 'not-found' });
  assert.deepEqual(invitedAccess({ ...ok, active: false }), { kind: 'signed-out' });
  // A server action is refused unless it allows invited people, whatever path it was posted to.
  assert.deepEqual(invitedAccess({ ...ok, action: true }), { kind: 'not-found' });
  assert.deepEqual(invitedAccess({ ...ok, action: true, path: '/' }), { kind: 'not-found' });
  assert.deepEqual(invitedAccess({ ...ok, action: true, actionAllowed: true }), { kind: 'open' });
  assert.ok(isInvitedRepo({ repo: 'atralice/appmap' }, 'Atralice', 'AppMap'));
  assert.ok(!isInvitedRepo({ repo: 'atralice/appmap' }, 'atralice', 'other'));
});

test('invites - the signed-in person of an invited session is the map person, by id; never an agent', async () => {
  const base = await ownMap();
  const map = { ...base, config: { ...base.config, people: [...base.config.people!, { id: 'agos', name: 'Agos', role: 'Stakeholder' }] }, control: { ...base.control, stakeholder: 'agos' } } as AppMap;
  const invited = { invited: { personId: 'agos', repo: REPO } };
  assert.equal(signedInPerson(map, invited)?.name, 'Agos');
  assert.equal(signedInPerson(map, { invited: { personId: 'claude', repo: REPO } }), undefined);
  assert.equal(signedInPerson(map, { invited: { personId: 'nobody', repo: REPO } }), undefined);
  assert.equal(visitorKey(invited), 'person:agos');
  assert.equal(visitorKey({ login: 'atralice' }), 'atralice');
});

test('invites - the header shows an invited person exactly the tabs that the access rule opens (D-172-1)', () => {
  // The tabs of RepoHeader, after /r/<owner>/<repo>.
  const tabs = { Map: '', Decisions: '/decisions', Tickets: '/tickets', Control: '/control', Measure: '/measure' };
  assert.deepEqual(Object.entries(tabs).filter(([, rest]) => isInvitedPage(rest)).map(([name]) => name), ['Map', 'Decisions', 'Control']);
  // What the home links to: flow and feature pages, a decision, a screenshot of a place, and the old /map address.
  for (const rest of ['/fl/onboarding', '/f/sign-in', '/decisions/abc?branch=x', '/picture/docs/x.png', '/map?node=map']) assert.ok(isInvitedPage(rest), rest);
  assert.ok(!isInvitedPage('x'), 'a longer repo name is another repo');
});
