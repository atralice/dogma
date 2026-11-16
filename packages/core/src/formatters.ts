import type { AlwaysAskItem, AppMap, Decision } from './types.js';
import { askSteps, attribution, deciderLabel, personName, type CheckResult, type EffectiveControl } from './control.js';
import { answerLabel, assigneeFor } from './decisions.js';

// Compact text for agents and people. It reads as plain text in a terminal and as Markdown in the web app.

/** What an agent must do, in one line. */
export function controlLine(map: AppMap, control: EffectiveControl): string {
  if (control.decides === 'off-limits') return 'Off limits. Refuse: agents do not change this area.';
  if (control.decides === 'stakeholder') {
    return `Critical. ${deciderLabel(map, 'stakeholder')} decides. Do not stop: record each product call that you make here as a proposal for them.`;
  }
  const who = deciderLabel(map, 'developer');
  const Who = who.charAt(0).toUpperCase() + who.slice(1);
  return control.critical ? `Critical. ${Who} decides and approves from the proof.` : `Not critical. ${Who} approves from the proof.`;
}

function alwaysAskSection(map: AppMap, items: AlwaysAskItem[]): string[] {
  return [
    '## Always ask',
    'A change that does any of these is a critical call. Record it as a proposal:',
    ...items.map(a => `- ${a.text}${a.default ? ' (default)' : ` (added ${attribution(map, a)})`}`),
  ];
}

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

const VERDICT_TEXT = {
  refuse: 'REFUSE. At least one file is in an off-limits area. Do not change it.',
  ask: 'ASK. The stakeholder decides at least one of these areas.',
  go: 'GO. The developer decides these areas and approves from the proof.',
} as const;

export function formatCheck(map: AppMap, result: CheckResult): string {
  const lines = [result.verdict === 'ask' ? `${VERDICT_TEXT.ask} ${askSteps(map.blueprint)}` : VERDICT_TEXT[result.verdict], ''];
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
  lines.push('', ...alwaysAskSection(map, result.alwaysAsk));
  return lines.join('\n');
}
