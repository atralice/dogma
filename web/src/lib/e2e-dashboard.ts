import type { AppMap } from '@appmap/core';
import { controlFor, controlLine, coverageFor, flowsOf, index, isGap } from '@appmap/core';
import { buildFeatureView, buildSurfaceView, buildModuleView, e2eSummary, e2eView, type ControlSummary, type E2ESummary, type E2EView } from './glance';
import { buildE2EPrompt, listedTests } from './e2e-prompt';
import { buildFlowView } from './flows';

// View models for the E2E tests tab under Control (where the map points to e2e tests, and the gaps),
// and for the E2E tests tab of each feature, surface, module and flow.
// AppMap reads no test results. It shows only what features and flows list in `tests`. A flow's tests check
// each feature in the flow (D-25).

export interface E2ECoverageRow {
  id: string;
  title: string;
  /** Present features of the surface, module or flow. */
  features: number;
  /** How many of them have e2e tests, their own or a flow's. */
  covered: number;
  /** Its own critical mark. */
  critical: boolean;
  /** Flows: the test files the flow lists itself. */
  flowTests?: string[];
}

export interface E2EFeatureRow {
  id: string;
  title: string;
  surfaceId: string;
  surfaceTitle: string;
  modules: string[];
  /** Critical through its own mark or its surface's. */
  critical: boolean;
  /** Critical only through these shared modules. Not a gap of its own. */
  viaModules: string[];
  /** Its own e2e tests and those of the flows it is a step of. */
  tests: string[];
  /** Its own critical mark and no e2e tests: the same rule as `map validate` and the gap list. */
  gap: boolean;
}

export interface E2EDashboard extends E2ESummary {
  surfaces: E2ECoverageRow[];
  modules: E2ECoverageRow[];
  /** Present flows. */
  flows: E2ECoverageRow[];
  /** Each test file, the features it checks, and the flows that list it. */
  tests: TestFile[];
  /** Present features: critical ones with no e2e tests first, then by title. */
  featureRows: E2EFeatureRow[];
  /** The "Add e2e tests" agent prompt for each critical gap, by subject. */
  gapPrompts: Record<string, string>;
}

type Ref = { id: string; title: string };
export type TestFile = { file: string; features: Ref[]; flows: Ref[] };

/** The E2E tests tab of a feature, a surface, a module or a flow. */
export interface E2ETabView {
  kind: 'feature' | 'surface' | 'module' | 'flow';
  id: string;
  title: string;
  /** Features: their surface, for the breadcrumb. */
  surface?: { id: string; title: string };
  control: ControlSummary;
  e2e: E2EView;
  /** Each test file, with the features it checks (for a feature, the other features only) and the flows that list it. */
  tests: Array<{ file: string; checks: Ref[]; flows: Ref[] }>;
  /** Surfaces and modules: their present features, in dashboard order. Flows: their steps, in order. Empty for a feature. */
  features: E2EFeatureRow[];
  /** The "Add e2e tests" agent prompt. */
  prompt: string;
}

const marked = (map: AppMap, subject: string) => (map.control.critical ?? []).some(m => m.subject === subject);

/** Present features: gaps first, then the rest with no e2e tests, then covered ones; by title. */
function featureRows(map: AppMap): E2EFeatureRow[] {
  const rows: E2EFeatureRow[] = index(map).surfaces.flatMap(({ surface, features }) =>
    features.map(({ feature, critical, viaModules }) => ({
      id: feature.id,
      title: feature.title,
      surfaceId: surface.id,
      surfaceTitle: surface.title,
      modules: feature.modules ?? [],
      critical: critical && viaModules.length === 0,
      viaModules,
      tests: coverageFor(map, `feature:${feature.id}`).tests,
      gap: isGap(map, `feature:${feature.id}`),
    }))
  );
  const rank = (f: E2EFeatureRow) => (f.gap ? 0 : f.tests.length ? 2 : 1);
  return rows.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

/** Each test file the rows have, with the features it checks and the present flows that list it, by file. */
function testFiles(map: AppMap, rows: readonly E2EFeatureRow[]): TestFile[] {
  const byFile = new Map<string, Ref[]>();
  for (const f of rows) for (const t of f.tests) byFile.set(t, [...(byFile.get(t) ?? []), { id: f.id, title: f.title }]);
  const flows = flowsOf(map);
  return [...byFile]
    .map(([file, features]) => ({ file, features, flows: flows.filter(f => listedTests(f).includes(file)).map(f => ({ id: f.id, title: f.title })) }))
    .sort((a, b) => a.file.localeCompare(b.file));
}

export function buildE2EDashboard(map: AppMap): E2EDashboard {
  const idx = index(map);
  const row = (kind: 'surface' | 'module' | 'flow', id: string, title: string): E2ECoverageRow => {
    const c = coverageFor(map, `${kind}:${id}`);
    return { id, title, features: c.features, covered: c.covered, critical: marked(map, `${kind}:${id}`) };
  };

  const features = featureRows(map);
  const files = testFiles(map, features);

  const summary = e2eSummary(map);
  return {
    ...summary,
    gapPrompts: Object.fromEntries(summary.gaps.map(g => [g.subject, buildE2EPrompt(map, g.subject)!])),
    surfaces: idx.surfaces.map(s => row('surface', s.surface.id, s.surface.title)),
    modules: idx.modules.map(z => row('module', z.module.id, z.module.title)),
    flows: flowsOf(map).map(f => ({ ...row('flow', f.id, f.title), flowTests: listedTests(f) })),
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
    : kind === 'module' ? buildModuleView(map, id)
    : kind === 'flow' ? buildFlowView(map, id)
    : null;
  if (!item) return null;

  const rows = featureRows(map);
  const own =
    kind === 'flow' ? (item as { steps: Array<{ id: string }> }).steps.flatMap(s => rows.filter(f => f.id === s.id))
    : rows.filter(f => (kind === 'feature' ? f.id === id : kind === 'surface' ? f.surfaceId === id : f.modules.includes(id)));
  // A feature's files can also check features elsewhere; a surface, module or flow shows the features inside it.
  const files = testFiles(map, kind === 'feature' ? rows : own).filter(t => own.some(f => f.tests.includes(t.file)));
  return {
    kind: kind as E2ETabView['kind'],
    id,
    title: item.title,
    surface: 'surfaceId' in item ? { id: item.surfaceId, title: item.surfaceTitle } : undefined,
    control: (c => ({ critical: c.critical, line: controlLine(map, c) }))(controlFor(map, subject)),
    e2e: e2eView(map, subject),
    tests: files.map(t => ({ file: t.file, checks: t.features.filter(f => kind !== 'feature' || f.id !== id), flows: t.flows })),
    features: kind === 'feature' ? [] : own,
    prompt: buildE2EPrompt(map, subject)!,
  };
}
