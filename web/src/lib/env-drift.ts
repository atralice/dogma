import type { Requirement } from '@appmap/core';
import type { ProviderName } from './db/secret-names';

// Drift between the env names in the map (requirements.yaml) and the names a provider has (spec 5e). Imported names
// are drafts: the owner adds a description and confirms them, through the developer's agent (the web app never writes
// to the repo).

export interface NamesDrift {
  /** In GitHub Actions, not in the map: drafts, marked CI. */
  drafts: ProviderName[];
  /** In the map, not in GitHub Actions. */
  onlyInMap: Array<{ id: string; name: string }>;
  /** In both. */
  matched: string[];
  /** The prompt that adds the drafts to .map/requirements.yaml. Empty when there are none. */
  addPrompt: string;
}

export function namesDrift(repo: string, requirements: readonly Requirement[], names: readonly ProviderName[]): NamesDrift {
  const env = requirements.filter((r) => r.kind === 'env');
  const inMap = new Set(env.map((r) => r.name));
  const inProvider = new Set(names.map((n) => n.name));
  const drafts = names.filter((n) => !inMap.has(n.name));
  return {
    drafts,
    onlyInMap: env.filter((r) => !inProvider.has(r.name)).map((r) => ({ id: r.id, name: r.name })),
    matched: [...inMap].filter((n) => inProvider.has(n)).sort(),
    addPrompt: drafts.length ? addNamesPrompt(repo, drafts) : '',
  };
}

/** A prompt for the developer's agent: add the imported names to the map as drafts, for the owner to describe and confirm. */
export function addNamesPrompt(repo: string, drafts: readonly ProviderName[]): string {
  return [
    `Add these environment names from GitHub Actions to .map/requirements.yaml in ${repo}. They are names only: never look up, print or write a value.`,
    '',
    ...drafts.map((d) => `- ${d.name} (a GitHub Actions ${d.kind})`),
    '',
    'For each name, add an item: id (the name in lower case with hyphens), kind: env, name, required, environments, secret (true for a GitHub Actions secret), owner, and get: "GitHub Actions (CI). <where to get it>".',
    'Read the code and the workflows in .github/ that use the name to write the description and the environments. Do not guess what you cannot find: ask me, the owner, for the description and for where to get it.',
    'Write the text in ASD-STE100 Simplified Technical English. Run `map validate`, then open a pull request. I confirm each item in the review.',
  ].join('\n');
}
