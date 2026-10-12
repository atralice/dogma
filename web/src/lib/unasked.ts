import { flowFeatures, flowsOf, subjectTitle, type AppMap } from '@appmap/core';

/**
 * A change nobody asked for (#141): the modules that a change touched and that its tickets do not name, by title.
 * A ticket names a module through a feature, a surface or a flow of it, or by the module itself. Tickets that name no
 * part give no expectation, so nothing is flagged (D-141-1). Every module counts, also shared code (D-141-2).
 */
export function unaskedModules(map: AppMap, expected: readonly string[], touched: readonly string[]): string[] {
  if (expected.length === 0) return [];
  const asked = new Set<string>();
  const ofFeature = (id: string) => map.features.find((f) => f.data.id === id)?.data.modules ?? [];
  for (const subject of expected) {
    const [kind, id] = subject.split(':', 2);
    const modules =
      kind === 'module' ? [id]
      : kind === 'feature' ? ofFeature(id)
      : kind === 'surface' ? map.features.filter((f) => f.data.surface === id).flatMap((f) => f.data.modules ?? [])
      : kind === 'flow' ? flowsOf(map).filter((f) => f.id === id).flatMap((f) => flowFeatures(map, f).flatMap(({ feature }) => feature.modules ?? []))
      : [];
    for (const m of modules) asked.add(m);
  }
  return touched.filter((s) => s.startsWith('module:') && !asked.has(s.slice('module:'.length))).map((s) => subjectTitle(map, s));
}
