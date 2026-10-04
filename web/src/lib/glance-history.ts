import type { AppMap, VirtualFS } from '@appmap/core';
import { buildGlance, type GlanceView } from './glance';

// History of the Repo Glance numbers. The map is files in git, so the history is the map at each
// commit that changed `.map/`: no new storage.

/** How many map changes the trend shows, the current map included. */
export const HISTORY_POINTS = 40;

/** How many weeks the activity calendar shows. */
export const ACTIVITY_WEEKS = 52;

/** Commits on one day, `YYYY-MM-DD` in UTC. */
export interface ActivityDay {
  date: string;
  count: number;
}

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
 * The history from older snapshots (any order) and the current map. Snapshots that did not load
 * are skipped. Maps of older schema versions count what they had: the trend shows the whole life
 * of the map. The current map is always the last point, so the trend ends at the number on the page.
 */
export function buildGlanceHistory(snapshots: MapSnapshot[], current: MapSnapshot): GlanceHistory {
  const older = snapshots
    .filter(s => s.sha !== current.sha && !s.map.errors.some(e => e.fatal))
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(-(HISTORY_POINTS - 1));
  return { points: [...older, current].map(s => ({ sha: s.sha, at: s.at, totals: totals(s.map) })) };
}

const DAY = 24 * 60 * 60 * 1000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * Commits per day for the `weeks` weeks that end on `end` (UTC), oldest first, with no gaps.
 * `dates` are commit dates (ISO 8601); dates outside the range are ignored.
 */
export function activityDays(dates: string[], end: Date, weeks = ACTIVITY_WEEKS): ActivityDay[] {
  const last = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const counts = new Map<string, number>();
  for (const d of dates) {
    const day = isoDay(new Date(d).getTime());
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const n = weeks * 7;
  return Array.from({ length: n }, (_, i) => {
    const date = isoDay(last - (n - 1 - i) * DAY);
    return { date, count: counts.get(date) ?? 0 };
  });
}

/**
 * Days from GitHub's `/stats/commit_activity`: one entry per week (Unix seconds of its Sunday),
 * with commits per weekday. Days after `end` are dropped.
 */
export function fromCommitActivity(weeks: Array<{ week: number; days: number[] }>, end: Date): ActivityDay[] {
  const last = isoDay(end.getTime());
  return weeks
    .flatMap(w => w.days.map((count, i) => ({ date: isoDay(w.week * 1000 + i * DAY), count })))
    .filter(d => d.date <= last);
}

/** `promise`, or `fallback` when it does not settle in `ms`. The page uses it so a slow GitHub cannot hold it open. */
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>(resolve => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Runs at most `n` of the given tasks at a time, in the order they are asked for. GitHub allows
 * about 100 requests at once per token, and a cold history load asks for hundreds of files.
 */
export function limiter(n: number) {
  let running = 0;
  const waiting: Array<() => void> = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= n) await new Promise<void>(start => waiting.push(start));
    running++;
    try {
      return await task();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}
