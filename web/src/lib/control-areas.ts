import { attribution, controlFor, personName, subjectTitle, type AppMap, type Decider } from '@appmap/core';

// Who decides each part and module, for the Control page: every surface with its features, and every module, with who
// controls it and its own critical mark. Plain names only: no code, no diffs and no file paths (spec 7, AC 2), so a module
// shows its title and never its paths, and a part shows its title and never its entry.

export interface AreaRow {
  /** `module:core`, `surface:mission-control`, `feature:sign-in`. */
  subject: string;
  title: string;
  critical: boolean;
  decides: Decider;
  /** "Agos", "Antonio Tralice", or "Nobody: off limits to agents". */
  controller: string;
  /** True when the stakeholder controls it. */
  hers: boolean;
  /** Its own critical mark, or null when it has none (it may still be critical through its surface or module). */
  own: Decider | null;
  /** "Marked critical by Agos on 2026-10-05", or "Critical through Core library, marked by Agos on 2026-10-05". */
  marked?: string;
}

export interface SurfaceArea extends AreaRow {
  features: AreaRow[];
}

function area(map: AppMap, subject: string): AreaRow {
  const control = controlFor(map, subject);
  const { stakeholder, developer } = map.control;
  // Without a stakeholder, a stakeholder mark goes to the developer, as `assigneeFor` does.
  const id = control.decides === 'stakeholder' ? (stakeholder ?? developer) : control.decides === 'developer' ? developer : undefined;
  const own = control.marks.find((m) => m.subject === subject) ?? control.marks[0];
  return {
    subject,
    title: subjectTitle(map, subject),
    critical: control.critical,
    decides: control.decides,
    controller: control.decides === 'off-limits' ? 'Nobody: off limits to agents' : personName(map, id),
    hers: !!stakeholder && control.decides === 'stakeholder',
    own: control.marks.find((m) => m.subject === subject)?.decides ?? null,
    ...(own && {
      marked: own.subject === subject ? `Marked critical ${attribution(map, own)}` : `Critical through ${subjectTitle(map, own.subject)}, marked ${attribution(map, own)}`,
    }),
  };
}

export interface ControlAreas {
  surfaces: SurfaceArea[];
  modules: AreaRow[];
}

export function buildControlAreas(map: AppMap): ControlAreas {
  const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title);
  return {
    modules: map.modules.map((z) => area(map, `module:${z.data.id}`)).sort(byTitle),
    surfaces: map.surfaces
      .filter((s) => !s.data.deprecated)
      .map((s) => ({
        ...area(map, `surface:${s.data.id}`),
        features: map.features.filter((f) => f.data.surface === s.data.id && !f.data.deprecated).map((f) => area(map, `feature:${f.data.id}`)).sort(byTitle),
      }))
      .sort(byTitle),
  };
}
