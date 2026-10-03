import type { AppMap, Decision, Feature, Surface, Zone } from '@appmap/core';
import { alwaysAsk, attribution, controlFor, controlLine, decisionChain, deciderLabel, index, person, personName, reduceMapDecisions } from '@appmap/core';

// View models for the repo pages. The map is a code index: parts are present unless `deprecated`,
// and deprecated parts are hidden. There is no work status to show.

export interface GlanceView {
  name: string;
  description?: string;
  totals: {
    surfaces: number;
    features: number;
    zones: number;
    /** Present surfaces, features and zones with a critical mark of their own. */
    critical: number;
    decisions: number;
    deprecatedHidden: number;
  };
  surfaces: Array<{
    id: string;
    title: string;
    what: string;
    critical: boolean;
    features: Array<{
      id: string;
      title: string;
      what: string;
      critical: boolean;
    }>;
  }>;
  warnings: string[];
}

/** Whether a part or zone is critical, and what an agent must do before changing it. */
export interface ControlSummary {
  critical: boolean;
  line: string;
}

export interface SurfaceView {
  id: string;
  title: string;
  what: string;
  reach?: string;
  /** Owner names. Empty is normal: no owner yet. */
  owners: string[];
  control: ControlSummary;
  features: Array<{
    id: string;
    title: string;
    what: string;
    reach?: string;
    critical: boolean;
    owners: string[];
  }>;
}

export interface DecisionView {
  id: string;
  what: string;
  /** Absent for a confirmation without a reason. */
  why?: string;
  /** "Decided by Agos on 2026-10-05" or "Confirmed by Agos on 2026-10-05, recorded by …". */
  byline: string;
  scope: string;
  said?: { lang: string; text: string };
  /** Written by an agent, not yet confirmed by a person. */
  proposed?: boolean;
}

export interface FeatureView {
  id: string;
  title: string;
  what: string;
  reach?: string;
  entry: string[];
  surfaceId: string;
  surfaceTitle: string;
  owners: string[];
  control: ControlSummary;
  zones: Array<{ id: string; title: string }>;
  /** Decisions scoped to the feature, its surface or its zones. */
  decisions: DecisionView[];
}

export interface ZoneView {
  id: string;
  title: string;
  paths: string[];
  owners: string[];
  control: ControlSummary;
  usedByFeatures: Array<{
    id: string;
    title: string;
    critical: boolean;
    surfaceTitle: string;
  }>;
}

export interface ControlView {
  developer?: { name: string; role?: string };
  stakeholder?: { name: string; role?: string };
  critical: Array<{
    subject: string;
    title: string;
    /** "Agos (stakeholder)", "nobody: off limits to agents". */
    decides: string;
    /** "by Agos on 2026-10-05, recorded by …". */
    attribution: string;
  }>;
  alwaysAsk: Array<{ id: string; text: string; isDefault: boolean; attribution?: string }>;
  /** The tool catalog, grouped by kind. Names only: env var names, never values. */
  toolGroups: Array<{ kind: string; label: string; tools: ToolRow[] }>;
  /** How a change produces proof: the test command, and the preview and screenshot tools. */
  proof: { tests?: string; preview?: string; screenshots?: string };
}

export interface ToolRow {
  id: string;
  name: string;
  kind: string;
  reaches: string;
  how: string;
  mode: string;
  who: string;
  status: 'granted' | 'missing';
  env: string[];
  requires: string[];
  /** "by Antonio Tralice on 2026-10-03" */
  granted?: string;
}

const TOOL_GROUPS: Array<{ kind: string; label: string }> = [
  { kind: 'database', label: 'Databases' },
  { kind: 'environment', label: 'Environments and previews' },
  { kind: 'deploy', label: 'Deploys' },
  { kind: 'review', label: 'Review' },
  { kind: 'screenshot', label: 'Screenshots' },
  { kind: 'plugin', label: 'Plugins and MCP servers' },
  { kind: 'setup', label: 'Setup scripts' },
  { kind: 'other', label: 'Other' },
];

const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title);

const ownerNames = (map: AppMap, ids: string[] | undefined) => (ids ?? []).map(id => personName(map, id));

function controlSummary(map: AppMap, subject: string): ControlSummary {
  const control = controlFor(map, subject);
  return { critical: control.critical, line: controlLine(map, control) };
}

/** Present surfaces by id; a deprecated surface hides its features too. */
function presentSurfaces(map: AppMap): Map<string, Surface> {
  return new Map(map.surfaces.filter(s => !s.data.deprecated).map(s => [s.data.id, s.data]));
}

function presentFeature(map: AppMap, featureId: string): Feature | null {
  const feature = map.features.find(f => f.data.id === featureId)?.data;
  if (!feature || feature.deprecated || !presentSurfaces(map).has(feature.surface)) return null;
  return feature;
}

export function buildGlance(map: AppMap, warnings: string[]): GlanceView {
  // `index` already hides deprecated parts and features on deprecated surfaces.
  const idx = index(map);
  const features = idx.surfaces.flatMap(s => s.features);

  const present = new Set([
    ...idx.surfaces.map(s => `surface:${s.surface.id}`),
    ...features.map(f => `feature:${f.feature.id}`),
    ...idx.zones.map(z => `zone:${z.zone.id}`),
  ]);
  const critical = new Set((map.control.critical ?? []).map(m => m.subject).filter(s => present.has(s)));

  const surfaces = idx.surfaces
    .map(({ surface, critical, features }) => ({
      id: surface.id,
      title: surface.title,
      what: surface.what,
      critical,
      features: features
        .map(({ feature, critical }) => ({ id: feature.id, title: feature.title, what: feature.what, critical }))
        .sort(byTitle),
    }))
    // Most features first, then by title.
    .sort((a, b) => b.features.length - a.features.length || byTitle(a, b));

  return {
    name: map.config.name,
    description: map.config.description,
    totals: {
      surfaces: idx.surfaces.length,
      features: features.length,
      zones: idx.zones.length,
      critical: critical.size,
      decisions: idx.decisionCount,
      deprecatedHidden: map.features.length - features.length,
    },
    surfaces,
    warnings,
  };
}

export function buildSurfaceView(map: AppMap, surfaceId: string): SurfaceView | null {
  const surface = presentSurfaces(map).get(surfaceId);
  if (!surface) return null;

  const features = map.features
    .map(f => f.data)
    .filter(f => f.surface === surfaceId && !f.deprecated)
    .map(f => ({
      id: f.id,
      title: f.title,
      what: f.what,
      reach: f.reach,
      critical: controlFor(map, `feature:${f.id}`).critical,
      owners: ownerNames(map, f.owners),
    }))
    .sort(byTitle);

  return {
    id: surface.id,
    title: surface.title,
    what: surface.what,
    reach: surface.reach,
    owners: ownerNames(map, surface.owners),
    control: controlSummary(map, `surface:${surface.id}`),
    features,
  };
}

export function decisionView(map: AppMap, d: Decision): DecisionView {
  const by = attribution(map, { by: d.who, at: d.when, recorded_by: d.recorded_by });
  const verb = d.status === 'proposed' ? 'Proposed' : d.why ? 'Decided' : 'Confirmed';
  return { id: d.id, what: d.what, why: d.why, byline: `${verb} ${by}`, scope: d.scope, said: d.said, proposed: d.status === 'proposed' };
}

export interface DecisionsView {
  /** Proposed by an agent, waiting for a person to confirm or reject. */
  proposed: Array<DecisionView & { scopeTitle: string }>;
  /** The head of each chain, with the older entries it replaced (oldest first). */
  current: Array<DecisionView & { scopeTitle: string; history: DecisionView[] }>;
}

export function buildDecisionsView(map: AppMap): DecisionsView {
  const log = reduceMapDecisions(map);
  const scopeTitle = (scope: string) => (scope === 'global' ? 'Whole app' : subjectTitle(map, scope));
  const newestFirst = [...log.current].sort((a, b) => b.when.localeCompare(a.when) || a.id.localeCompare(b.id));
  const rows = newestFirst.map(d => ({
    ...decisionView(map, d),
    scopeTitle: scopeTitle(d.scope),
    history: decisionChain(log, d.id).slice(0, -1).map(old => decisionView(map, old)),
  }));
  return {
    proposed: rows.filter(r => r.proposed).map(({ history: _history, ...r }) => r),
    current: rows.filter(r => !r.proposed),
  };
}

export function buildFeatureView(map: AppMap, featureId: string): FeatureView | null {
  const feature = presentFeature(map, featureId);
  if (!feature) return null;

  const surface = map.surfaces.find(s => s.data.id === feature.surface);
  const zones = (feature.zones ?? [])
    .map(id => map.zones.find(z => z.data.id === id)?.data)
    .filter((z): z is Zone => z !== undefined)
    .map(z => ({ id: z.id, title: z.title }));

  const scopes = new Set([`feature:${feature.id}`, `surface:${feature.surface}`, ...zones.map(z => `zone:${z.id}`)]);
  const decisions = reduceMapDecisions(map).current.filter(d => scopes.has(d.scope)).map(d => decisionView(map, d));

  return {
    id: feature.id,
    title: feature.title,
    what: feature.what,
    reach: feature.reach,
    entry: feature.entry ?? [],
    surfaceId: feature.surface,
    surfaceTitle: surface?.data.title || feature.surface,
    owners: ownerNames(map, feature.owners),
    control: controlSummary(map, `feature:${feature.id}`),
    zones,
    decisions,
  };
}

export function buildZoneView(map: AppMap, zoneId: string): ZoneView | null {
  const zone = map.zones.find(z => z.data.id === zoneId)?.data;
  if (!zone) return null;

  const surfaces = presentSurfaces(map);
  const usedByFeatures = map.features
    .map(f => f.data)
    .filter(f => f.zones?.includes(zoneId) && !f.deprecated && surfaces.has(f.surface))
    .map(f => ({
      id: f.id,
      title: f.title,
      critical: controlFor(map, `feature:${f.id}`).critical,
      surfaceTitle: surfaces.get(f.surface)!.title,
    }))
    .sort(byTitle);

  return {
    id: zone.id,
    title: zone.title,
    paths: zone.paths ?? [],
    owners: ownerNames(map, zone.owners),
    control: controlSummary(map, `zone:${zone.id}`),
    usedByFeatures,
  };
}

function subjectTitle(map: AppMap, subject: string): string {
  const [kind, id] = subject.split(':', 2);
  const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'zone' ? map.zones : [];
  return items.find(i => i.data.id === id)?.data.title ?? id ?? subject;
}

function personView(map: AppMap, id: string | undefined) {
  if (!id) return undefined;
  const p = person(map, id);
  return { name: p?.name ?? id, role: p?.role };
}

export function buildControlView(map: AppMap): ControlView {
  const control = map.control;
  return {
    developer: personView(map, control.developer),
    stakeholder: personView(map, control.stakeholder),
    critical: (control.critical ?? []).map(m => ({
      subject: m.subject,
      title: subjectTitle(map, m.subject),
      decides: deciderLabel(map, m.decides),
      attribution: attribution(map, m),
    })),
    alwaysAsk: alwaysAsk(map).map(a => ({
      id: a.id,
      text: a.text,
      isDefault: a.default === true,
      attribution: a.default ? undefined : attribution(map, a),
    })),
    toolGroups: TOOL_GROUPS.map(g => ({
      ...g,
      tools: (map.tools.tools ?? [])
        .filter(t => t.kind === g.kind)
        .map(t => ({
          id: t.id,
          name: t.name,
          kind: t.kind,
          reaches: t.reaches,
          how: t.how,
          mode: t.mode,
          who: t.who === 'agents' ? 'Agents' : 'Developer only',
          status: t.status,
          env: t.env ?? [],
          requires: t.requires ?? [],
          granted: t.status === 'granted' && t.granted_by ? attribution(map, { by: t.granted_by, at: t.granted_at }) : undefined,
        })),
    })),
    proof: (() => {
      const p = map.tools.proof ?? {};
      const name = (id?: string) => (id ? (map.tools.tools?.find(t => t.id === id)?.name ?? id) : undefined);
      return { tests: p.tests === undefined ? undefined : ([] as string[]).concat(p.tests).join(" && "), preview: name(p.preview), screenshots: name(p.screenshots) };
    })(),
  };
}
