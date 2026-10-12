import { presentFeatures, scopeFeatures, subjectTitle, type AppMap } from '@appmap/core';

/**
 * A change nobody asked for (#141): the modules that a change touched and that its tickets do not name, by title.
 * `expected` are the Map parts of groomed tickets: a guess from the ticket text sets no limit (D-141-1). A ticket names a
 * module through a feature, a surface or a flow of it, or by the module itself. Only modules that a feature lists
 * count: the map files, CI and docs are not product code, and AppMap's own rules make each change touch .map/ (D-141-2).
 */
export function unaskedModules(map: AppMap, expected: readonly string[], touched: readonly string[]): string[] {
  if (expected.length === 0) return [];
  const features = presentFeatures(map);
  const product = new Set(features.flatMap((f) => f.modules ?? []));
  const asked = new Set(
    expected.flatMap((subject) => {
      const [kind, id] = subject.split(':', 2);
      if (kind === 'module') return [id];
      const of = kind === 'feature' ? features.filter((f) => f.id === id) : kind === 'surface' ? features.filter((f) => f.surface === id) : scopeFeatures(map, subject);
      return of.flatMap((f) => f.modules ?? []);
    }),
  );
  return touched
    .filter((s) => s.startsWith('module:') && product.has(s.slice(7)) && !asked.has(s.slice(7)))
    .map((s) => subjectTitle(map, s));
}
