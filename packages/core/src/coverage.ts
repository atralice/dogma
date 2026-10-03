import type { AppMap, Feature } from './types.js';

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

const present = (map: AppMap) => map.features.map(f => f.data).filter(f => !f.deprecated);
const testsOf = (f: Feature) => (Array.isArray(f.tests) ? f.tests.filter(t => typeof t === 'string') : []);

/** Coverage of `feature:x`, `surface:x` or `zone:x`. An unknown subject has no features. */
export function coverageFor(map: AppMap, subject: string): Coverage {
  const [kind, id] = subject.split(':', 2);
  const features =
    kind === 'feature' ? present(map).filter(f => f.id === id)
    : kind === 'surface' ? present(map).filter(f => f.surface === id)
    : kind === 'zone' ? present(map).filter(f => f.zones?.includes(id))
    : [];
  const tests = [...new Set(features.flatMap(testsOf))];
  return { tests, features: features.length, covered: features.filter(f => testsOf(f).length > 0).length };
}

export const isCovered = (c: Coverage) => c.covered > 0;

/** "e2e/sign-in.spec.ts", "2 of 5 features", or "none". */
export function coverageLine(c: Coverage, kind: 'feature' | 'surface' | 'zone'): string {
  if (kind === 'feature') return c.tests.length ? c.tests.join(', ') : 'none';
  if (c.features === 0) return 'none (no features)';
  return c.covered ? `${c.covered} of ${c.features} features` : `none (0 of ${c.features} features)`;
}

/** Subjects marked critical in control.yaml that have no e2e tests, in control order. */
export function coverageGaps(map: AppMap): string[] {
  const subjects = [...new Set((map.control.critical ?? []).map(m => m?.subject).filter((s): s is string => typeof s === 'string'))];
  return subjects.filter(s => !isCovered(coverageFor(map, s)));
}
