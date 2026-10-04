import type { AppMap, Feature } from './types.js';
import { scopeFeatures } from './flows.js';

// E2E coverage: a feature lists its e2e test files in `tests`. A surface or a zone is covered when at least
// one of its present features is. AppMap reads no test results: it only shows where the map points.

export interface Coverage {
  /** E2E test files: the feature's own, or for a surface or zone, those of its present features. */
  tests: string[];
  /** Present features counted: 1 for a feature, or the features of the surface or zone. */
  features: number;
  /** How many of those features list e2e tests. */
  covered: number;
}

const presentSurfaces = (map: AppMap) => new Set(map.surfaces.filter(s => !s.data.deprecated).map(s => s.data.id));

/** Features the views show: not deprecated, on a surface that is not deprecated. Only these count for coverage. */
export function presentFeatures(map: AppMap): Feature[] {
  const surfaces = presentSurfaces(map);
  return map.features.map(f => f.data).filter(f => !f.deprecated && surfaces.has(f.surface));
}

/** True for a present feature, a surface that is not deprecated, or a zone in the map. */
export function isPresent(map: AppMap, subject: string): boolean {
  const [kind, id] = subject.split(':', 2);
  if (kind === 'feature') return presentFeatures(map).some(f => f.id === id);
  if (kind === 'surface') return presentSurfaces(map).has(id);
  return kind === 'zone' && map.zones.some(z => z.data.id === id);
}
const testsOf = (f: Feature) => (Array.isArray(f.tests) ? f.tests.filter(t => typeof t === 'string') : []);

/** Coverage of `feature:x`, `surface:x`, `zone:x` or `flow:x` (its present steps). An unknown subject has no features. */
export function coverageFor(map: AppMap, subject: string): Coverage {
  const [kind, id] = subject.split(':', 2);
  const features =
    kind === 'feature' ? presentFeatures(map).filter(f => f.id === id)
    : kind === 'surface' ? presentFeatures(map).filter(f => f.surface === id)
    : kind === 'zone' ? presentFeatures(map).filter(f => f.zones?.includes(id))
    : kind === 'flow' ? scopeFeatures(map, subject)
    : [];
  const tests = [...new Set(features.flatMap(testsOf))];
  return { tests, features: features.length, covered: features.filter(f => testsOf(f).length > 0).length };
}

export const isCovered = (c: Coverage) => c.covered > 0;

/** "e2e/sign-in.spec.ts", "2 of 5 features", or "none". */
export function coverageLine(c: Coverage, kind: 'feature' | 'surface' | 'zone' | 'flow'): string {
  if (kind === 'feature') return c.tests.length ? c.tests.join(', ') : 'none';
  if (c.features === 0) return 'none (no features)';
  return c.covered ? `${c.covered} of ${c.features} features` : `none (0 of ${c.features} features)`;
}

/**
 * A gap: a present subject with its own critical mark (not one it inherits from its surface or zones) and no e2e tests.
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
