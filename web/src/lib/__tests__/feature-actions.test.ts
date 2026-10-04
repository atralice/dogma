import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import type { AppMap, Decision } from '@appmap/core';
import { buildFeatureView } from '../glance';
import { agentPrompt, askPrompt, changeRequest, ISSUE_URL_LIMIT } from '../feature-actions';

const file = <T,>(data: T) => ({ file: 'x.yaml', data });
const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const dq = (n: number, scope: string, extra: Partial<Decision> = {}): Decision => ({
  uid: uid(n), id: `D-${n}`, title: `Rule ${n}`, question: { type: 'noul', instructions: `Is rule ${n} on?` }, scope, ...extra,
});

/** Bloc's payments: a stakeholder-kept zone, a feature rule, a zone rule, a whole-app rule and an open question. */
const map: AppMap = {
  config: { schema_version: 4, name: 'bloc', people: [{ id: 'agos', name: 'Agos' }, { id: 'antonio', name: 'Antonio' }], audiences: [{ id: 'coach', title: 'Coaches' }] },
  surfaces: [file({ id: 'trainer', title: 'Trainer app', what: 'For coaches.', audiences: ['coach'] })],
  features: [file({ id: 'payments', surface: 'trainer', title: 'Membership payments', what: 'Coaches see who paid.', reach: 'Trainer app, then Payments.', entry: ['src/app/trainer/payments'], zones: ['billing'] })],
  zones: [file({ id: 'billing', title: 'Billing', paths: ['src/lib/billing/**'] })],
  flows: [],
  decisions: [
    file(dq(1, 'feature:payments', { title: 'Grace period', answer: { value: 'yes', by: 'agos', at: '2026-10-05', why: 'Members pay late.' } })),
    file(dq(2, 'zone:billing', { answer: { value: 'no', by: 'agos', at: '2026-10-05' } })),
    file(dq(3, 'global', { answer: { value: 'yes', by: 'antonio', at: '2026-10-05' } })),
    file(dq(4, 'feature:payments')),
  ],
  control: { developer: 'antonio', stakeholder: 'agos', critical: [{ subject: 'zone:billing', decides: 'stakeholder', by: 'agos', at: '2026-10-05' }] },
  tools: {},
  raw: [],
  errors: [],
};
const feature = buildFeatureView(map, 'payments')!;
const ref = { repo: 'atralice/gb', name: 'bloc' };

test('feature actions - ask: the question, the map entry and every related decision; answer in the language asked, change nothing', () => {
  const p = askPrompt(feature, ref, '¿Por qué hay período de gracia?');
  assert.match(p, /Question: ¿Por qué hay período de gracia\?/);
  assert.match(p, /Answer in the language of the question, in plain words/);
  assert.match(p, /Do not change any file/);
  assert.match(p, /Code entry: src\/app\/trainer\/payments/);
  assert.match(p, /Critical marks: Billing \(Agos \(stakeholder\)\)/);
  assert.match(p, /- D-1 Grace period \(this feature\): Yes\. Answered by Agos on 2026-10-05\. Why: Members pay late\./);
  assert.match(p, /- D-2 Rule 2 \(its code zone\)/);
  assert.match(p, /- D-3 Rule 3 \(the whole app\)/);
  assert.match(p, /- D-4 Rule 4 \(this feature\): open question, not a rule yet/);
  assert.match(askPrompt(feature, ref, 'Why?', 'es'), /Answer in Spanish, in plain words/, 'a chosen language wins over the question');
  assert.match(askPrompt(feature, ref, 'Why?', 'en'), /Answer in English, in plain words/);
});

test('feature actions - suggest a change: a prefilled GitHub issue with the feature context', () => {
  const r = changeRequest(feature, ref, 'Show the date of the last payment.\nCoaches ask for it.', []);
  assert.equal(r.title, 'Membership payments: Show the date of the last payment.');
  assert.match(r.body, /## Requested change\nShow the date of the last payment\.\nCoaches ask for it\./);
  assert.match(r.body, /\*\*Control:\*\* Critical\./);
  assert.doesNotMatch(r.body, /WARNING/);
  assert.ok(r.url!.startsWith('https://github.com/atralice/gb/issues/new?title=Membership%20payments'));
  assert.deepEqual(r.contradicts, []);
});

test('feature actions - suggest a change: a marked decision adds the always-ask warning; open questions cannot be marked', () => {
  const r = changeRequest(feature, ref, 'No grace period.', [uid(1), uid(4)]);
  assert.deepEqual(r.contradicts, [{ id: 'D-1', title: 'Grace period' }]);
  assert.match(r.body, /> \[!WARNING\]\n> This change goes against D-1 \(Grace period\)\. Always ask: the change contradicts a recorded decision\./);
  const long = changeRequest(feature, ref, 'x'.repeat(ISSUE_URL_LIMIT), []);
  assert.equal(long.url, undefined, 'too long for a link: copy it');
});

test('feature actions - hand to an agent: the task, files, critical zones, rules apart from open questions, and the map commands', () => {
  const p = agentPrompt(feature, ref, 'Add a CSV export.');
  assert.match(p, /^Work on feature:payments \(Membership payments\) in atralice\/gb\.\n\nTask: Add a CSV export\./);
  assert.match(p, /pack feature:payments/);
  assert.match(p, /check <file>\.\.\.`: on ASK, stop and ask the developer; on REFUSE, do not change the file\./);
  const rules = p.slice(p.indexOf('Rules'), p.indexOf('Open questions'));
  assert.ok(rules.includes('D-1') && rules.includes('D-2') && rules.includes('D-3') && !rules.includes('D-4'));
  assert.match(p.slice(p.indexOf('Open questions')), /D-4/);
  assert.match(p, /proof feature:payments/);
  assert.match(agentPrompt(feature, ref, ''), /Task: <describe the change>/);
});
