import type { AppMap, VirtualFS } from '@appmap/core';
import { buildGlance, type GlanceView } from './glance';

// History of the Repo Glance numbers. The map is files in git, so the history is the map at each
// commit that changed `.map/`: no new storage.

/** How many map changes the trend shows, the current map included. */
export const HISTORY_POINTS = 12;

export type GlanceTotals = Omit<GlanceView['totals'], 'deprecatedHidden'>;

export interface GlancePoint {
  sha: string;
  /** Commit date, ISO 8601. */
  at: string;
  totals: GlanceTotals;
}

/** Points oldest first. The last point is the current map. */
export interface GlanceHistory {
  points: GlancePoint[];
}

export interface MapSnapshot {
  sha: string;
  at: string;
  map: AppMap;
}

/**
 * A read-only `VirtualFS` over one commit: `paths` are the repo-relative file paths in the commit
 * (`.map/features/x.yaml`), and `read` gets the content of one of them.
 */
export function treeFS(paths: string[], read: (path: string) => Promise<string | null>): VirtualFS {
  const files = new Set(paths);
  const children = (dir: string) => {
    const prefix = `${dir.replace(/\/$/, '')}/`;
    return paths.filter(p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')).map(p => p.slice(prefix.length));
  };
  return {
    readFile: async path => (files.has(path) ? read(path) : null),
    exists: async path => files.has(path) || paths.some(p => p.startsWith(`${path}/`)),
    readDir: async dir => children(dir),
  };
}

function totals(map: AppMap): GlanceTotals {
  const { deprecatedHidden, ...rest } = buildGlance(map, []).totals;
  return rest;
}

/**
 * The history from older snapshots (any order) and the current map. Snapshots that did not load,
 * or that use another schema version (their files are in other places), are skipped. The current map is always the last point,
 * so the trend ends at the number on the page.
 */
export function buildGlanceHistory(snapshots: MapSnapshot[], current: MapSnapshot): GlanceHistory {
  const older = snapshots
    .filter(s => s.sha !== current.sha && !s.map.errors.some(e => e.fatal) && s.map.config.schema_version === current.map.config.schema_version)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-(HISTORY_POINTS - 1));
  return { points: [...older, current].map(s => ({ sha: s.sha, at: s.at, totals: totals(s.map) })) };
}
