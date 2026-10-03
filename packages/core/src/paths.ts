import picomatch from 'picomatch';
import type { AppMap, Feature, Surface, Zone } from './types.js';

// Pointers are repo-relative. `entry` holds files or directories; zone `paths` hold globs.

export const normalizePath = (p: string) => p.replace(/^\.\//, '').replace(/\/+$/, '');

/** True when `path` is a file in `files` or a directory that contains one. */
export function pathExists(files: readonly string[], path: string): boolean {
  const p = normalizePath(path);
  return files.some(f => f === p || f.startsWith(`${p}/`));
}

/** True when `file` is `entry` or sits under it. */
export function underEntry(file: string, entry: string): boolean {
  const e = normalizePath(entry);
  return file === e || file.startsWith(`${e}/`);
}

const matchers = new Map<string, (file: string) => boolean>();
export function globMatcher(glob: string): (file: string) => boolean {
  let m = matchers.get(glob);
  if (!m) {
    const isMatch = picomatch(normalizePath(glob), { dot: true });
    // Wrapped so callbacks such as `files.some(globMatcher(g))` can't pass picomatch's `returnObject` argument.
    m = (file: string) => isMatch(file);
    matchers.set(glob, m);
  }
  return m;
}

export const zoneHas = (zone: Zone, file: string) => (zone.paths ?? []).some(g => globMatcher(g)(file));
export const entryHas = (item: Feature | Surface, file: string) => (item.entry ?? []).some(e => underEntry(file, e));

export function zonesForFile(map: AppMap, file: string): Zone[] {
  return map.zones.map(z => z.data).filter(z => zoneHas(z, file));
}

const CODE_EXT = /\.(tsx?|jsx?|mjs|cjs|py|go|rb|rs|java|kt|swift|php|cs|ex|exs|sql|prisma|graphql|vue|svelte|astro|css|scss|sh)$/;
const NOT_CODE = /(^|\/)(node_modules|dist|build|\.next|vendor|coverage|__snapshots__|__tests__|__tests)\/|^\.map\/|\.(test|spec)\.[a-z]+$/;

/** Code files that no zone or entry points to: "not mapped yet". A normal gap, not an error. */
export function unmappedFiles(map: AppMap, files: readonly string[]): string[] {
  const zones = map.zones.map(z => z.data);
  const parts: Array<Feature | Surface> = [...map.features.map(f => f.data), ...map.surfaces.map(s => s.data)];
  return files.filter(
    f => CODE_EXT.test(f) && !NOT_CODE.test(f) && !zones.some(z => zoneHas(z, f)) && !parts.some(p => entryHas(p, f))
  );
}

/** Groups files by their first two path segments, largest group first: `[["scripts/ci", 4], …]`. */
export function summarizeByDir(files: readonly string[]): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const f of files) {
    const parts = f.split('/');
    const dir = parts.length > 2 ? parts.slice(0, 2).join('/') : parts.length === 2 ? parts[0] : '.';
    counts.set(dir, (counts.get(dir) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
