import type { AppMap, Requirement, RequirementKind } from './types.js';

// Environment requirements (spec 5e): what a working setup needs, by name only. AppMap cannot see the developer's
// machine, so it shows no present or missing status. It gives prompts: the developer's agent checks and sets up.

export const REQUIREMENT_KIND_TITLES: Record<RequirementKind, string> = {
  env: 'Environment variables',
  database: 'Databases',
  cli: 'Command-line tools',
  service: 'Other dependencies and services',
};

/**
 * How to check an item, as text for a prompt. Only a real command is in backticks. An env variable with no `check` is
 * checked for presence only. Another item with no `check` gets no command: a check must never run the setup steps.
 */
export function checkStep(r: Requirement): string {
  if (r.check) return `Use \`${r.check}\`.${r.version ? ` It needs version ${r.version}.` : ''}`;
  if (r.kind === 'env') return `Use \`test -n "$${r.name}"\`. If it is not set in the shell, look for ${r.name} in .env.local, and report only present or missing.`;
  return `No check command is recorded: look for ${r.name} without installing or changing anything.`;
}

/** The Check prompt of spec 5e. */
export const checkPrompt = (r: Requirement) =>
  `Check if \`${r.name}\` is set up on this machine. ${checkStep(r)} Report present, missing, or wrong version. Never print a secret value.`;

/** The Set up prompt of spec 5e. */
export const setupPrompt = (r: Requirement) =>
  `Set up \`${r.name}\` on this machine. Follow \`${r.get}\`. For a secret, ask me to paste the value into \`.env.local\` myself. Do not read it back, print it, or commit it.`;

/** One prompt that checks every item and returns a short report with no values. */
export function checkAllPrompt(repo: string, items: readonly Requirement[]): string {
  return [
    `Check the setup of ${repo} on this machine. For each item below, run its check and report present, missing, or wrong version. Never print a secret value, and do not change anything.`,
    '',
    ...items.map((r, i) => `${i + 1}. ${r.name} (${r.kind}, ${r.required ? 'required' : 'optional'}${r.version ? `, version ${r.version}` : ''}): ${checkStep(r)}`),
    '',
    'Return a short report: one line for each item with its name and present, missing, or wrong version. No values.',
  ].join('\n');
}

/** Requirements grouped by kind (env, database, cli, service), required items first in each group. */
export function requirementGroups(map: AppMap): Array<{ kind: RequirementKind; title: string; items: Requirement[] }> {
  const all = map.requirements ?? [];
  return (Object.keys(REQUIREMENT_KIND_TITLES) as RequirementKind[])
    .map(kind => ({
      kind,
      title: REQUIREMENT_KIND_TITLES[kind],
      items: all.filter(r => r.kind === kind).sort((a, b) => Number(b.required === true) - Number(a.required === true)),
    }))
    .filter(g => g.items.length > 0);
}
