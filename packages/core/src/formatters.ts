import type { AlwaysAskItem, AppMap, Decision, Person, Tool } from './types.js';
import type { MapIndex, Pack, ProofStep } from './packer.js';
import { ASK_STEPS, DECISION_RULE, attribution, deciderLabel, labelsFor, personName, type CheckResult, type EffectiveControl } from './control.js';
import { answerLabel, assigneeFor, compareDecisionIds } from './decisions.js';
import { coverageLine } from './coverage.js';

// Compact text for agents and people. It reads as plain text in a terminal and as Markdown in the web app.

const owners = (people: Person[]) =>
  people.length ? people.map(p => (p.role ? `${p.name}, ${p.role}` : p.name)).join('; ') : 'no owner yet';

/** What an agent must do, in one line. */
export function controlLine(map: AppMap, control: EffectiveControl): string {
  if (control.decides === 'off-limits') return 'Off limits. Refuse: agents do not change this area.';
  if (control.decides === 'stakeholder') {
    return `Critical. ${deciderLabel(map, 'stakeholder')} decides. Do not stop: record each call that you make here as a proposal for them. On an important ticket, stop and ask the developer.`;
  }
  const who = deciderLabel(map, 'developer');
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  return control.critical ? `Critical. ${Who} decides and approves from the proof.` : `Not critical. ${Who} approves from the proof.`;
}

function controlSection(map: AppMap, control: EffectiveControl): string[] {
  const lines = ['## Control', controlLine(map, control)];
  for (const m of control.marks) lines.push(`- ${m.subject}: ${m.decides}, marked ${attribution(map, m)}`);
  return lines;
}

export function alwaysAskSection(map: AppMap, items: AlwaysAskItem[]): string[] {
  return [
    '## Always ask',
    'A change that does any of these is a critical call. Record it as a proposal (on an important ticket, stop and ask the developer):',
    ...items.map(a => `- ${a.text}${a.default ? ' (default)' : ` (added ${attribution(map, a)})`}`),
  ];
}

const toolLine = (t: Tool) =>
  `- [${t.status}] ${t.name} (${t.kind}, ${t.mode}, ${t.who === 'agents' ? 'agents may use' : 'developer only'}): ${t.reaches}.` +
  (t.status === 'granted' && t.who === 'agents' ? ` How: ${t.how}` : '');

const step = (s: ProofStep) => ('how' in s ? s.how : `none. Say so in the proof: ${s.missing}`);

/** "D-12 Hook when the map is broken: Allow the edit. (Antonio, 2026-10-03)" */
export function decisionLine(map: AppMap, d: Decision): string {
  const head = `${d.id} ${d.title}`;
  const refusals = (d.refused ?? []).map(r => ` Refused: ${answerLabel(d, r.value)} (${personName(map, r.by)}: ${r.why}). Do not propose it again.`).join('');
  if (!d.answer) {
    const who = personName(map, assigneeFor(map, d));
    const label = d.proposed ? answerLabel(d, d.proposed.value) : '';
    const proposal = d.proposed ? ` Proposed by ${personName(map, d.proposed.by)}: ${label}${/[.!?]$/.test(label) ? '' : '.'}` : '';
    return `${head}: OPEN, waiting for ${who}. ${d.question.instructions}${proposal} Not a rule yet: ask the developer before you rely on it.${refusals}`;
  }
  const a = d.answer;
  const why = a.why ? ` Why: ${a.why}` : '';
  // The map cannot know if the ticket is closed: tell agents how to find out, so a known gap is not a surprise.
  const followUp = d.follow_up ? ` Code change: ${d.follow_up}. While that ticket is open, the code may not follow this answer yet.` : '';
  return `${head}: ${answerLabel(d, a.value)}${why} (${a.by === 'jev' ? 'Jev' : personName(map, a.by)}, ${a.at})${followUp}${refusals}`;
}

export function formatPack(map: AppMap, pack: Pack): string {
  const lines: string[] = [];
  if (pack.type === 'feature') {
    const f = pack.feature;
    lines.push(`# ${f.title} (feature:${f.id})${f.deprecated ? ' [deprecated]' : ''}`);
    lines.push(`Surface: ${pack.surface?.title ?? f.surface}`);
    lines.push(f.what.trim());
    lines.push(`Reach: ${f.reach ?? 'not recorded'}`);
    lines.push(`Entry: ${(f.entry ?? []).join(', ') || 'not recorded'}`);
    lines.push(`Modules: ${pack.modules.map(z => `${z.id} (${z.paths.join(', ')})`).join('; ') || 'none'}`);
    const apps = labelsFor(map, f, 'appears_in');
    const audiences = labelsFor(map, f, 'audiences');
    if (apps.length) lines.push(`Appears in: ${apps.map(l => l.title).join(', ')}`);
    if (audiences.length) lines.push(`Seen by: ${audiences.map(l => l.title).join(', ')}`);
    if (pack.flows.length) {
      lines.push(`Flows: ${pack.flows.map(x => `${x.title} (flow:${x.id}, step ${x.step} of ${x.steps}${x.optional ? ', optional' : ''})`).join('; ')}`);
    }
  } else if (pack.type === 'flow') {
    const f = pack.flow;
    lines.push(`# ${f.title} (flow:${f.id})${f.deprecated ? ' [deprecated]' : ''}`);
    lines.push(f.what.trim());
    lines.push(`Reach: ${f.reach ?? 'not recorded'}`);
    if (pack.nodes.length) lines.push(`Nodes, in order: ${pack.nodes.map(n => (n.optional ? `${n.node} (optional)` : n.node)).join(', ')}`);
    lines.push(pack.nodes.length ? 'Features of the steps, in order:' : 'Steps, in order:');
    pack.steps.forEach((s, i) => {
      const tags = [s.optional && 'optional', s.critical && 'critical'].filter(Boolean).map(t => ` [${t}]`).join('');
      lines.push(`${i + 1}. ${s.feature.id}: ${s.feature.title}${tags}. Reach: ${s.feature.reach ?? 'not recorded'}`);
    });
    if (pack.steps.length === 0) lines.push('none: no step is a present feature');
  } else if (pack.type === 'surface') {
    const s = pack.surface;
    lines.push(`# ${s.title} (surface:${s.id})${s.deprecated ? ' [deprecated]' : ''}`);
    lines.push(s.what.trim());
    lines.push(`Reach: ${s.reach ?? 'not recorded'}`);
    if (s.entry?.length) lines.push(`Entry: ${s.entry.join(', ')}`);
    lines.push('Features:');
    for (const f of pack.features) lines.push(`- ${f.id}: ${f.title}. Reach: ${f.reach ?? 'not recorded'}`);
  } else {
    const z = pack.module;
    lines.push(`# ${z.title} (module:${z.id})`);
    lines.push(`Paths: ${z.paths.join(', ')}`);
    lines.push(`Depends on: ${(z.deps ?? []).join(', ') || 'nothing'}`);
    lines.push(`Features: ${pack.features.map(f => f.id).join(', ') || 'none'}`);
  }
  lines.push(`Owners: ${owners(pack.owners)}`);
  lines.push(`E2E tests: ${coverageLine(pack.coverage, pack.type)}`);
  lines.push('', ...controlSection(map, pack.control));
  lines.push('', ...alwaysAskSection(map, pack.alwaysAsk));
  lines.push('', '## Tools', 'Use only granted tools that agents may use. Never print secret values.');
  lines.push(...(pack.tools.length ? pack.tools.map(toolLine) : ['- no tools in the catalog']));
  lines.push('', '## Proof', `- Tests: ${step(pack.proof.tests)}`, `- Preview: ${step(pack.proof.preview)}`, `- Screenshots: ${step(pack.proof.screenshots)}`);
  const answered = pack.decisions.filter(d => d.answer);
  const open = pack.decisions.filter(d => !d.answer);
  lines.push('', '## Decisions');
  lines.push(...(answered.length ? answered.map(d => `- ${decisionLine(map, d)}`) : ['no decision recorded']));
  if (open.length) lines.push('', '## Open questions', ...open.map(d => `- ${decisionLine(map, d)}`));
  return lines.join('\n');
}

export function formatIndex(map: AppMap, idx: MapIndex): string {
  const mark = (critical: boolean) => (critical ? ' [critical]' : '');
  const lines = [`# ${idx.name}`];
  if (idx.description) lines.push(idx.description);
  lines.push('', '## Parts', 'Run `map pack <id>` for one part: its code, control, tools and proof.');
  for (const { surface, critical, features } of idx.surfaces) {
    lines.push(`- ${surface.id}: ${surface.title}${mark(critical)}. Reach: ${surface.reach ?? 'not recorded'}`);
    for (const { feature, critical: c, viaModules } of features) {
      const label = viaModules.length ? ` [uses critical module: ${viaModules.join(', ')}]` : mark(c);
      lines.push(`  - ${feature.id}: ${feature.title}${label}. Reach: ${feature.reach ?? 'not recorded'}`);
    }
  }
  lines.push('', '## Modules');
  for (const { module, critical } of idx.modules) lines.push(`- ${module.id}: ${module.title}${mark(critical)} (${module.paths.join(', ')})`);
  if (idx.flows.length) {
    lines.push('', '## Flows', 'Paths a user follows to a goal. Run `map pack flow:<id>` for one flow.');
    for (const { flow, critical, steps } of idx.flows) {
      const tests = Array.isArray(flow.tests) && flow.tests.length ? `. E2E tests: ${flow.tests.join(', ')}` : '';
      lines.push(`- ${flow.id}: ${flow.title}${mark(critical)}. Steps: ${steps.join(', ') || 'none'}${tests}`);
    }
  }
  lines.push('', ...alwaysAskSection(map, idx.alwaysAsk));
  if (idx.missingTools.length) lines.push('', `Missing tools: ${idx.missingTools.map(t => t.name).join(', ')}`);
  lines.push('', `Decisions recorded: ${idx.decisionCount}`);
  const c = idx.coverage;
  lines.push(`E2E tests: ${c.covered} of ${c.features} features have e2e tests (their own, or a flow's).`);
  if (c.gaps.length) lines.push(`Critical, with no e2e tests: ${c.gaps.join(', ')}`);
  return lines.join('\n');
}

const VERDICT_TEXT = {
  refuse: 'REFUSE. At least one file is in an off-limits area. Do not change it.',
  ask: `ASK. The stakeholder decides at least one of these areas. ${ASK_STEPS}`,
  go: 'GO. The developer decides these areas and approves from the proof.',
} as const;

export function formatCheck(map: AppMap, result: CheckResult): string {
  const lines = [VERDICT_TEXT[result.verdict], ''];
  for (const c of result.files) {
    const where = [
      ...c.modules.map(z => `module ${z.id}`),
      ...c.features.map(f => `feature ${f.id}`),
      ...c.surfaces.map(s => `surface ${s.id}`),
      ...c.flows.map(f => `flow ${f.id}`),
      ...c.nodes.map(n => `${n.kind} ${n.id}`),
    ];
    const status = c.control.critical ? `critical, ${deciderLabel(map, c.control.decides)}` : 'not critical';
    lines.push(`- ${c.file}: ${where.length ? `${where.join(', ')}. ${status}` : 'not mapped yet'}`);
  }
  lines.push('', ...checkDecisionsSection(map, result.decisions, result.globalDecisions), '', ...alwaysAskSection(map, result.alwaysAsk));
  return lines.join('\n');
}

/** The answered decisions for the checked files (D-52), and only the count of the global ones (D-168-1). The hook uses it too. */
export function checkDecisionsSection(map: AppMap, decisions: readonly Decision[], globalDecisions: number): string[] {
  const lines = ['## Decisions for these files'];
  lines.push(...(decisions.length ? decisions.map(d => `- ${decisionLine(map, d)}`) : ['no decision for these files']));
  if (globalDecisions) {
    const count = globalDecisions === 1 ? '1 decision applies' : `${globalDecisions} decisions apply`;
    lines.push(`Also, ${count} to the whole app. Run \`map decisions\` to read them.`);
  }
  if (decisions.length) lines.push(DECISION_RULE);
  return lines;
}

/** The file of a decision: the CLI on its own has no AppMap address, so it names the file (#147). */
const fileOf = (d: Decision) => ` (.map/decisions/${d.uid}.yaml)`;

/** The current decisions and open questions, or one decision's chain (oldest first) when `chain` is given. */
export function formatDecisions(map: AppMap, current: Decision[], chain?: Decision[]): string {
  if (chain) {
    return [`# History of ${chain[chain.length - 1].id}`, ...chain.map((d, i) => `${i + 1}. ${decisionLine(map, d)}${fileOf(d)}`)].join('\n');
  }
  if (current.length === 0) return 'no decision recorded';
  current = [...current].sort((a, b) => compareDecisionIds(a.id, b.id));
  const answered = current.filter(d => d.answer);
  const open = current.filter(d => !d.answer);
  const lines = [`# Decisions (${answered.length} answered, ${open.length} open)`];
  if (open.length) lines.push('', '## Open questions', ...open.map(d => `- ${decisionLine(map, d)}${fileOf(d)}`));
  lines.push('', '## Answered', ...(answered.length ? answered.map(d => `- ${decisionLine(map, d)}${fileOf(d)}`) : ['none']));
  return lines.join('\n');
}
