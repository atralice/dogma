import type { AppMap, Feature } from '@appmap/core';
import { controlFor, controlLine, coverageFor, featureFlows, flowFeatures, flowsOf, isCovered, isPresent } from '@appmap/core';

// The "Add e2e tests" call to action. The web app never writes to git: it hands an agent a prompt,
// and the agent writes the tests, lists them in the map, and opens a pull request with proof.

/**
 * The test files a feature or flow lists. A malformed `tests` (not a list) lists none: `map validate` reports it,
 * and the views still render, as core's coverage does.
 */
export const listedTests = (x: { tests?: unknown }): string[] =>
  Array.isArray(x.tests) ? x.tests.filter((t): t is string => typeof t === 'string') : [];

/** Features the views show, with their map file. */
const present = (map: AppMap) => map.features.filter(f => isPresent(map, `feature:${f.data.id}`));

/** Every test file the map lists, for features or flows, so the agent follows the runner the repo already uses. */
function knownTests(map: AppMap): string[] {
  return [...new Set([...present(map).flatMap(f => listedTests(f.data)), ...flowsOf(map).flatMap(listedTests)])].sort();
}

/** A flow's map file, for the prompt. */
const flowFile = (map: AppMap, id: string) => map.flows.find(f => f.data.id === id)?.file ?? `flows/${id}.yaml`;

function featureLines(map: AppMap, f: Feature, file: string): string[] {
  const own = listedTests(f);
  const covered = coverageFor(map, `feature:${f.id}`);
  const fromFlows = covered.flows.flatMap(fl => fl.tests);
  return [
    `- ${f.title} (feature:${f.id}): ${f.what.trim()}`,
    `  Reach: ${f.reach ?? 'not recorded'}`,
    `  Entry: ${(f.entry ?? []).join(', ') || 'not recorded'}`,
    `  Map file: .map/${file}`,
    ...(own.length ? [`  E2E tests it lists now: ${own.join(', ')}`] : []),
    ...(fromFlows.length ? [`  E2E tests of its flows: ${[...new Set(fromFlows)].join(', ')}`] : []),
  ];
}

/**
 * When a target feature is a step of a flow, suggest one test that walks the whole flow (D-25): it checks each
 * feature in the flow, and the flow lists it in its own `tests`.
 */
function flowSuggestion(map: AppMap, targets: Feature[], subject: string): string[] {
  const [kind, id] = subject.split(':', 2);
  const flows =
    kind === 'flow' ? flowsOf(map).filter(f => f.id === id)
    : flowsOf(map).filter(f => targets.some(t => featureFlows(map, t.id).some(x => x.id === f.id)));
  if (flows.length === 0) return [];
  return [
    kind === 'flow' ? 'Flow to walk:' : 'These features are steps of a flow. Prefer one test that walks the flow, from its reach to its goal: it checks each feature in it.',
    ...flows.map(f => {
      const steps = flowFeatures(map, f).map((s, i) => `${i + 1}. ${s.feature.title}${s.optional ? ' (optional)' : ''}`).join(', ');
      return `- ${f.title} (flow:${f.id}). Reach: ${f.reach ?? 'not recorded'}. Steps: ${steps}. Map file: .map/${flowFile(map, f.id)}${listedTests(f).length ? `. E2E tests it lists now: ${listedTests(f).join(', ')}` : ''}`;
    }),
    '',
  ];
}

/**
 * A prompt that asks an agent to add e2e tests for `feature:x`, or for the features of `surface:x` or `module:x`
 * that list none. Null for an unknown subject.
 */
export function buildE2EPrompt(map: AppMap, subject: string): string | null {
  const [kind, id] = subject.split(':', 2);
  const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'module' ? map.modules : kind === 'flow' ? map.flows : [];
  const item = items.find(i => i.data.id === id)?.data;
  if (!item) return null;

  const repo = map.config.github ?? map.config.name;
  const control = controlFor(map, subject);
  const uncovered = (f: Feature) => !isCovered(coverageFor(map, `feature:${f.id}`));
  const inFlow = (f: Feature) => featureFlows(map, f.id).some(x => x.id === id);
  const targets =
    kind === 'feature' ? present(map).filter(f => f.data.id === id)
    : present(map).filter(f => (kind === 'surface' ? f.data.surface === id : kind === 'flow' ? inFlow(f.data) : f.data.modules?.includes(id)) && uncovered(f.data));
  const known = knownTests(map);

  const lines = [
    `Add e2e tests for ${subject} (${item.title}) in ${repo}.`,
    '',
    `Before you start, run \`map pack ${subject}\`. Before you change files, run \`map check <file>...\` and do what it says (REFUSE, ASK or GO).`,
    `Control: ${controlLine(map, control)}`,
    '',
  ];
  if (targets.length === 0) {
    // A surface or module whose features all have tests, or a module no feature uses yet.
    lines.push(
      kind === 'feature' || coverageFor(map, subject).features > 0
        ? "Every feature here already has e2e tests, its own or a flow's. Add tests only where a user path is not checked yet."
        : `No feature in the map uses ${subject}, so the map cannot link e2e tests to it. Add the feature that uses this code to the map first (map validate must pass), then add its e2e tests.`,
      ''
    );
  } else {
    lines.push('What to test:', ...targets.flatMap(f => featureLines(map, f.data, f.file)), '');
  }
  lines.push(...flowSuggestion(map, targets.map(f => f.data), subject));
  lines.push(
    'How:',
    known.length
      ? `1. Use the e2e runner that the repo already has. The map lists these e2e tests: ${known.join(', ')}. Follow their runner and style.`
      : '1. Use the e2e runner that the repo already has. If the repo has no e2e runner, stop and ask the developer: adding one is their call.',
    '2. Test what a user does, from the reach above, and check the result that the user sees. One test file can check more than one feature.',
    '3. List each test file in the map. A test that walks a flow goes in `tests` of the flow file: it then checks each feature in the flow. A test of one feature only goes in `tests` of that feature file. Then run `map validate`.',
    '4. Run the new tests. They must pass.',
    `5. Open a pull request with the proof bundle from \`map proof ${kind === 'feature' || kind === 'flow' ? subject : targets.map(f => `feature:${f.data.id}`).join(' ') || subject}\`. Attach the screenshots of the test run, if the runner makes them.`,
    '',
    'Do not change the behavior of the app to make a test pass. If a test shows a bug, stop and tell the developer.'
  );
  return lines.join('\n');
}
