import type { AppMap } from '@appmap/core';
import { controlFor, controlLine, coverageFor, index, isGap } from '@appmap/core';
import { buildFeatureView, buildSurfaceView, buildZoneView, e2eSummary, e2eView, type ControlSummary, type E2ESummary, type E2EView } from './glance';
import { buildE2EPrompt } from './e2e-prompt';

// View models for the E2E tests tab under Control (where the map points to e2e tests, and the gaps),
// and for the E2E tests tab of each feature, surface and zone.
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
  surfaceId: string;
  surfaceTitle: string;
  zones: string[];
  /** Critical through its own mark or its surface's. */
  critical: boolean;
  /** Critical only through these shared zones. Not a gap of its own. */
  viaZones: string[];
  tests: string[];
  /** Its own critical mark and no e2e tests: the same rule as `map validate` and the gap list. */
  gap: boolean;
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

/** The E2E tests tab of a feature, a surface or a zone. */
export interface E2ETabView {
  kind: 'feature' | 'surface' | 'zone';
  id: string;
  title: string;
  /** Features: their surface, for the breadcrumb. */
  surface?: { id: string; title: string };
  control: ControlSummary;
  e2e: E2EView;
  /** Each test file, with the features it checks. For a feature, the other features only. */
  tests: Array<{ file: string; checks: Array<{ id: string; title: string }> }>;
  /** Surfaces and zones: their present features, in dashboard order. Empty for a feature. */
  features: E2EFeatureRow[];
  /** The "Add e2e tests" agent prompt. */
  prompt: string;
}

const marked = (map: AppMap, subject: string) => (map.control.critical ?? []).some(m => m.subject === subject);

/** Present features: gaps first, then the rest with no e2e tests, then covered ones; by title. */
function featureRows(map: AppMap): E2EFeatureRow[] {
  const rows: E2EFeatureRow[] = index(map).surfaces.flatMap(({ surface, features }) =>
    features.map(({ feature, critical, viaZones }) => ({
      id: feature.id,
      title: feature.title,
      surfaceId: surface.id,
      surfaceTitle: surface.title,
      zones: feature.zones ?? [],
      critical: critical && viaZones.length === 0,
      viaZones,
      tests: coverageFor(map, `feature:${feature.id}`).tests,
      gap: isGap(map, `feature:${feature.id}`),
    }))
  );
  const rank = (f: E2EFeatureRow) => (f.gap ? 0 : f.tests.length ? 2 : 1);
  return rows.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

/** Each test file the rows list, with the features that list it, by file. */
function testFiles(rows: readonly E2EFeatureRow[]): Array<{ file: string; features: Array<{ id: string; title: string }> }> {
  const byFile = new Map<string, Array<{ id: string; title: string }>>();
  for (const f of rows) for (const t of f.tests) byFile.set(t, [...(byFile.get(t) ?? []), { id: f.id, title: f.title }]);
  return [...byFile].map(([file, features]) => ({ file, features })).sort((a, b) => a.file.localeCompare(b.file));
}

export function buildE2EDashboard(map: AppMap): E2EDashboard {
  const idx = index(map);
  const row = (kind: 'surface' | 'zone', id: string, title: string): E2ECoverageRow => {
    const c = coverageFor(map, `${kind}:${id}`);
    return { id, title, features: c.features, covered: c.covered, critical: marked(map, `${kind}:${id}`) };
  };

  const features = featureRows(map);
  const files = testFiles(features);

  const summary = e2eSummary(map);
  return {
    ...summary,
    gapPrompts: Object.fromEntries(summary.gaps.map(g => [g.subject, buildE2EPrompt(map, g.subject)!])),
    testFiles: files.length,
    surfaces: idx.surfaces.map(s => row('surface', s.surface.id, s.surface.title)),
    zones: idx.zones.map(z => row('zone', z.zone.id, z.zone.title)),
    tests: files,
    featureRows: features,
  };
}


/** Null for an unknown subject, or a deprecated one (or a feature on a deprecated surface). */
export function buildE2ETabView(map: AppMap, subject: string): E2ETabView | null {
  const [kind, id] = subject.split(':', 2);
  const item =
    kind === 'feature' ? buildFeatureView(map, id)
    : kind === 'surface' ? buildSurfaceView(map, id)
    : kind === 'zone' ? buildZoneView(map, id)
    : null;
  if (!item) return null;

  const rows = featureRows(map);
  const own = rows.filter(f => (kind === 'feature' ? f.id === id : kind === 'surface' ? f.surfaceId === id : f.zones.includes(id)));
  // A feature's files can also check features elsewhere; a surface or zone shows the features inside it.
  const files = testFiles(kind === 'feature' ? rows : own).filter(t => own.some(f => f.tests.includes(t.file)));
  return {
    kind: kind as E2ETabView['kind'],
    id,
    title: item.title,
    surface: 'surfaceId' in item ? { id: item.surfaceId, title: item.surfaceTitle } : undefined,
    control: (c => ({ critical: c.critical, line: controlLine(map, c) }))(controlFor(map, subject)),
    e2e: e2eView(map, subject),
    tests: files.map(t => ({ file: t.file, checks: t.features.filter(f => kind !== 'feature' || f.id !== id) })),
    features: kind === 'feature' ? [] : own,
    prompt: buildE2EPrompt(map, subject)!,
  };
}
