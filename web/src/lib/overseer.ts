import { alwaysAsk, answerLabel, attribution, controlFor, person, personName, reduceMapDecisions, subjectTitle, type AppMap, type Decider } from '@appmap/core';

// The stakeholder's overseer view (spec 7, Her web view): her decisions, every module and part with who controls it,
// her always-ask items next to the defaults. Plain names only: no code, no diffs and no file paths (spec 7, AC 2),
// so a module shows its title and never its paths, and a part shows its title and never its entry.

export interface OverseerPerson {
  id: string;
  name: string;
}

/** A decision that the stakeholder made: an answer she gave, or an option she refused. */
export interface HerDecision {
  uid: string;
  /** D-12 */
  id: string;
  title: string;
  kind: 'answer' | 'refusal';
  /** The option she picked, or the option she refused. */
  choice: string;
  /** Her reason, in her words, when she gave one. */
  why?: string;
  /** YYYY-MM-DD */
  at: string;
  /** "Whole app", or the plain name of the part, module, flow or role. */
  scopeTitle: string;
  /** The id of the decision that replaces this one, when a later decision changed it. */
  replacedBy?: string;
}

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

export interface AlwaysAskRow {
  id: string;
  text: string;
  /** The three built-in items: everyone sees them, and nobody can remove them. */
  isDefault: boolean;
  /** "by Agos on 2026-10-05" */
  added?: string;
}

export interface OverseerView {
  stakeholder?: OverseerPerson;
  developer?: OverseerPerson;
  decisions: HerDecision[];
  modules: AreaRow[];
  surfaces: SurfaceArea[];
  alwaysAsk: AlwaysAskRow[];
}

const personOf = (map: AppMap, id: string | undefined): OverseerPerson | undefined => {
  const p = person(map, id);
  return p ? { id: p.id, name: p.name } : id ? { id, name: id } : undefined;
};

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

/** Every decision that `personId` made, newest first, and nothing anyone else decided. */
export function decisionsBy(map: AppMap, personId: string | undefined): HerDecision[] {
  if (!personId) return [];
  const log = reduceMapDecisions(map);
  const out: HerDecision[] = [];
  for (const { data: d } of map.decisions) {
    const replacedBy = log.byUid.get(log.supersededBy.get(d.uid) ?? '')?.id;
    const base = { uid: d.uid, id: d.id, title: d.title, scopeTitle: scopeTitle(map, d.scope), ...(replacedBy && { replacedBy }) };
    if (d.answer?.by === personId) {
      out.push({ ...base, kind: 'answer', choice: answerLabel(d, d.answer.value), at: d.answer.at, ...(d.answer.why && { why: d.answer.why }) });
    }
    for (const r of d.refused ?? []) {
      if (r.by === personId) out.push({ ...base, kind: 'refusal', choice: answerLabel(d, r.value), at: r.at, why: r.why });
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

function scopeTitle(map: AppMap, scope: string): string {
  if (scope.startsWith('flow:')) return `Flow: ${subjectTitle(map, scope)}`;
  if (scope.startsWith('role:')) return `Role: ${subjectTitle(map, scope)}`;
  return subjectTitle(map, scope);
}

export function buildOverseerView(map: AppMap): OverseerView {
  const { stakeholder, developer } = map.control;
  const byTitle = <T extends { title: string }>(a: T, b: T) => a.title.localeCompare(b.title);
  return {
    stakeholder: personOf(map, stakeholder),
    developer: personOf(map, developer),
    decisions: decisionsBy(map, stakeholder),
    modules: map.modules.map((z) => area(map, `module:${z.data.id}`)).sort(byTitle),
    surfaces: map.surfaces
      .map((s) => ({
        ...area(map, `surface:${s.data.id}`),
        features: map.features.filter((f) => f.data.surface === s.data.id).map((f) => area(map, `feature:${f.data.id}`)).sort(byTitle),
      }))
      .sort(byTitle),
    alwaysAsk: alwaysAsk(map).map((i) => ({
      id: i.id,
      text: i.text,
      isDefault: !!i.default,
      ...(i.by && i.at && { added: attribution(map, { by: i.by, recorded_by: i.recorded_by, at: i.at }) }),
    })),
  };
}
