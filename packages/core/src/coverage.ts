import type { AppMap, Feature } from './types.js';
import { flowFeatures, flowsOf, scopeFeatures } from './flows.js';

// E2E coverage: a feature lists its e2e test files in `tests`, and a flow lists the tests that walk it. A flow's
// tests check each feature in the flow (D-25). A feature is covered when it, or a flow it is a step of, lists tests.
// A surface, module or flow is covered when at least one of its present features is.
// AppMap reads no test results: it only shows where the map points.

export interface Coverage {
  /** E2E test files: the feature's own and its flows', or for a group, those of its present features. */
  tests: string[];
  /** Present features counted: 1 for a feature, or the features of the surface, module or flow. */
  features: number;
  /** How many of those features have e2e tests, their own or a flow's. */
  covered: number;
  /** Present flows whose own tests count here, with those tests. */
  flows: Array<{ id: string; tests: string[] }>;
}

const presentSurfaces = (map: AppMap) => new Set(map.surfaces.filter(s => !s.data.deprecated).map(s => s.data.id));

/** Features the views show: not deprecated, on a surface that is not deprecated. Only these count for coverage. */
export function presentFeatures(map: AppMap): Feature[] {
  const surfaces = presentSurfaces(map);
  return map.features.map(f => f.data).filter(f => !f.deprecated && surfaces.has(f.surface));
}

/** True for a present feature, a surface that is not deprecated, or a module in the map. */
export function isPresent(map: AppMap, subject: string): boolean {
  const [kind, id] = subject.split(':', 2);
  if (kind === 'feature') return presentFeatures(map).some(f => f.id === id);
  if (kind === 'surface') return presentSurfaces(map).has(id);
  return kind === 'module' && map.modules.some(z => z.data.id === id);
}
const testsOf = (x: { tests?: unknown }) => (Array.isArray(x.tests) ? x.tests.filter((t): t is string => typeof t === 'string') : []);

type TestedFlow = { id: string; tests: string[]; steps: Set<string> };

// A loaded map does not change, and the views ask for the coverage of every feature. Keep the tested flows per map object.
const testedCache = new WeakMap<AppMap, TestedFlow[]>();

/** Present flows that list e2e tests, with the ids of their present steps. */
function testedFlows(map: AppMap): TestedFlow[] {
  let tested = testedCache.get(map);
  if (!tested) {
    tested = flowsOf(map)
      .map(flow => ({ id: flow.id, tests: testsOf(flow), steps: new Set(flowFeatures(map, flow).map(s => s.feature.id)) }))
      .filter(f => f.tests.length > 0);
    testedCache.set(map, tested);
  }
  return tested;
}

/** Coverage of `feature:x`, `surface:x`, `module:x` or `flow:x` (its present steps). An unknown subject has no features. */
export function coverageFor(map: AppMap, subject: string): Coverage {
  const [kind, id] = subject.split(':', 2);
  const features =
    kind === 'feature' ? presentFeatures(map).filter(f => f.id === id)
    : kind === 'surface' ? presentFeatures(map).filter(f => f.surface === id)
    : kind === 'module' ? presentFeatures(map).filter(f => f.modules?.includes(id))
    : kind === 'flow' ? scopeFeatures(map, subject)
    : [];
  const tested = testedFlows(map);
  const inFlow = (f: Feature) => tested.some(t => t.steps.has(f.id));
  const flows = tested.filter(t => (kind === 'flow' && t.id === id) || features.some(f => t.steps.has(f.id)));
  const tests = [...new Set([...features.flatMap(testsOf), ...flows.flatMap(t => t.tests)])];
  return {
    tests,
    features: features.length,
    covered: features.filter(f => testsOf(f).length > 0 || inFlow(f)).length,
    flows: flows.map(t => ({ id: t.id, tests: t.tests })),
  };
}

export const isCovered = (c: Coverage) => c.covered > 0;

/** "e2e/sign-in.spec.ts (flow onboarding)", "2 of 5 features", or "none". */
export function coverageLine(c: Coverage, kind: 'feature' | 'surface' | 'module' | 'flow'): string {
  const fromFlows = (t: string) => c.flows.filter(f => f.tests.includes(t)).map(f => f.id);
  if (kind === 'feature') {
    if (!c.tests.length) return 'none';
    return c.tests.map(t => (fromFlows(t).length ? `${t} (flow ${fromFlows(t).join(', ')})` : t)).join(', ');
  }
  const flowTests = c.flows.length ? `; flow tests: ${c.flows.map(f => `${f.tests.join(', ')} (${f.id})`).join('; ')}` : '';
  if (c.features === 0) return `none (no features)${flowTests}`;
  return (c.covered ? `${c.covered} of ${c.features} features` : `none (0 of ${c.features} features)`) + flowTests;
}

/**
 * A gap: a present subject with its own critical mark (not one it inherits from its surface or modules) and no e2e tests.
 * `map validate`, the gap lists and the E2E tests tabs all use this rule.
 */
export function isGap(map: AppMap, subject: string): boolean {
  return (map.control.critical ?? []).some(m => m?.subject === subject) && isPresent(map, subject) && !isCovered(coverageFor(map, subject));
}

/** Present subjects marked critical in control.yaml that have no e2e tests, in control order. */
export function coverageGaps(map: AppMap): string[] {
  const subjects = [...new Set((map.control.critical ?? []).map(m => m?.subject).filter((s): s is string => typeof s === 'string'))];
  return subjects.filter(s => isGap(map, s));
}
