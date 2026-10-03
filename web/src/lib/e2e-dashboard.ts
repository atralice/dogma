import type { AppMap } from '@appmap/core';
import { coverageFor, index } from '@appmap/core';
import { buildFeatureView, e2eSummary, e2eView, type ControlSummary, type E2ESummary, type E2EView } from './glance';
import { buildE2EPrompt } from './e2e-prompt';

// View model for the E2E tests tab under Control: where the map points to e2e tests, and the gaps.
// AppMap reads no test results. It shows only what features list in `tests`.

export interface E2ECoverageRow {
  id: string;
  title: string;
  /** Present features of the surface or zone. */
  features: number;
  /** How many of them list e2e tests. */
  covered: number;
  /** Its own critical mark. */
  critical: boolean;
}

export interface E2EFeatureRow {
  id: string;
  title: string;
  surfaceTitle: string;
  /** Critical through its own mark or its surface's. */
  critical: boolean;
  /** Critical only through these shared zones. Not a gap of its own. */
  viaZones: string[];
  tests: string[];
}

export interface E2EDashboard extends E2ESummary {
  /** Distinct test files the map points to. */
  testFiles: number;
  surfaces: E2ECoverageRow[];
  zones: E2ECoverageRow[];
  /** Each test file and the features that list it. */
  tests: Array<{ file: string; features: Array<{ id: string; title: string }> }>;
  /** Present features: critical ones with no e2e tests first, then by title. */
  featureRows: E2EFeatureRow[];
  /** The "Add e2e tests" agent prompt for each critical gap, by subject. */
  gapPrompts: Record<string, string>;
}

/** The E2E tests tab of one feature. */
export interface FeatureE2EView {
  id: string;
  title: string;
  surfaceId: string;
  surfaceTitle: string;
  control: ControlSummary;
  e2e: E2EView;
  /** Each test file, with the other features that list it too. */
  tests: Array<{ file: string; alsoChecks: Array<{ id: string; title: string }> }>;
  /** The "Add e2e tests" agent prompt. */
  prompt: string;
}

const marked = (map: AppMap, subject: string) => (map.control.critical ?? []).some(m => m.subject === subject);

export function buildE2EDashboard(map: AppMap): E2EDashboard {
  const idx = index(map);
  const row = (kind: 'surface' | 'zone', id: string, title: string): E2ECoverageRow => {
    const c = coverageFor(map, `${kind}:${id}`);
    return { id, title, features: c.features, covered: c.covered, critical: marked(map, `${kind}:${id}`) };
  };

  const features: E2EFeatureRow[] = idx.surfaces.flatMap(({ surface, features }) =>
    features.map(({ feature, critical, viaZones }) => ({
      id: feature.id,
      title: feature.title,
      surfaceTitle: surface.title,
      critical: critical && viaZones.length === 0,
      viaZones,
      tests: coverageFor(map, `feature:${feature.id}`).tests,
    }))
  );
  const rank = (f: E2EFeatureRow) => (f.tests.length ? 2 : f.critical ? 0 : 1);
  features.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));

  const byFile = new Map<string, Array<{ id: string; title: string }>>();
  for (const f of features) for (const t of f.tests) byFile.set(t, [...(byFile.get(t) ?? []), { id: f.id, title: f.title }]);

  const summary = e2eSummary(map);
  return {
    ...summary,
    gapPrompts: Object.fromEntries(summary.gaps.map(g => [g.subject, buildE2EPrompt(map, g.subject)!])),
    testFiles: byFile.size,
    surfaces: idx.surfaces.map(s => row('surface', s.surface.id, s.surface.title)),
    zones: idx.zones.map(z => row('zone', z.zone.id, z.zone.title)),
    tests: [...byFile].map(([file, features]) => ({ file, features })).sort((a, b) => a.file.localeCompare(b.file)),
    featureRows: features,
  };
}


/** Null for an unknown or deprecated feature, or one on a deprecated surface. */
export function buildFeatureE2EView(map: AppMap, featureId: string): FeatureE2EView | null {
  const f = buildFeatureView(map, featureId);
  if (!f) return null;
  const subject = `feature:${f.id}`;
  const e2e = e2eView(map, subject);
  const others = map.features.map(x => x.data).filter(x => x.id !== f.id && !x.deprecated);
  return {
    id: f.id,
    title: f.title,
    surfaceId: f.surfaceId,
    surfaceTitle: f.surfaceTitle,
    control: f.control,
    e2e,
    tests: e2e.tests.map(file => ({
      file,
      alsoChecks: others.filter(x => x.tests?.includes(file)).map(x => ({ id: x.id, title: x.title })),
    })),
    prompt: buildE2EPrompt(map, subject)!,
  };
}
