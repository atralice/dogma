import type { AppMap } from './types.js';
import { controlFor, deciderLabel, strictest } from './control.js';
import { proofPlan, resolveSubject } from './packer.js';
import { contradictionLine } from './decisions.js';

// The proof bundle goes in the pull request description, between these markers, so the web app can find it later.
export const PROOF_START = '<!-- appmap:proof v1 -->';
export const PROOF_END = '<!-- /appmap:proof -->';

/** A proof bundle to fill in, for a change to the given parts or zones. Missing proof is pre-filled with the reason. */
export function proofTemplate(map: AppMap, targets: readonly string[], commit?: string): string {
  const subjects = targets.map(t => {
    const s = resolveSubject(map, t);
    if (!s) throw new Error(`Not found: ${t}. Run \`map pack\` with no target to list parts and zones.`);
    return s;
  });
  const title = (subject: string) => {
    const [kind, id] = subject.split(':', 2);
    const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : map.zones;
    return `${items.find(i => i.data.id === id)?.data.title ?? id} (${subject})`;
  };
  const zones = new Set<string>();
  for (const s of subjects) {
    const [kind, id] = s.split(':', 2);
    if (kind === 'zone') zones.add(id);
    if (kind === 'feature') for (const z of map.features.find(f => f.data.id === id)?.data.zones ?? []) zones.add(z);
  }

  const control = strictest(subjects.flatMap(s => controlFor(map, s).marks));
  const critical =
    control.decides === 'stakeholder'
      ? `yes. ${deciderLabel(map, 'stakeholder')} decides. The developer gets the stakeholder's call before approval.`
      : control.decides === 'off-limits'
        ? 'yes, off limits. Agents must not make this change.'
        : `${control.critical ? 'yes' : 'no'}. ${deciderLabel(map, 'developer')} approves from this proof.`;

  const plan = proofPlan(map);
  const fill = (s: typeof plan.tests, prompt: string) => ('how' in s ? prompt : `none: ${s.missing}`);

  const partsLine = subjects.length ? subjects.map(title).join(', ') : 'none: a change to the map or the repo setup only';
  return [
    PROOF_START,
    '## Proof',
    '',
    '**Summary:** <What changed, in a few plain sentences, for a reader who does not read code. No file paths.>',
    '',
    `**Parts:** ${partsLine}`,
    `**Zones:** ${[...zones].join(', ') || 'none'}`,
    `**Critical:** ${critical}`,
    '',
    `**Tests:** ${fill(plan.tests, `<which tests ran, and passed or failed> (\`${'how' in plan.tests ? plan.tests.how : ''}\`)`)}`,
    `**Preview:** ${fill(plan.preview, '<link to the change running>')}`,
    `**Screenshots:** ${fill(plan.screenshots, '<before and after, attached below; or "none: no visible change">')}`,
    contradictionLine(map),
    '**Not verified:** <anything you could not check, or "nothing">',
    '',
    `Proof for commit ${commit ?? '<sha>'}. Approve with \`gh pr review --approve --body "Approved from proof at <sha>"\`.`,
    PROOF_END,
  ].join('\n');
}
