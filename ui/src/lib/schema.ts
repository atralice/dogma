// Types from the AppMap schema v4 (docs/SCHEMA.md). Keep in sync with packages/core/src/types.ts and decisions.ts.
// The map stores no work status: a part is present unless deprecated.

/** Who decides a part marked critical in control.yaml. */
export type Decider = 'stakeholder' | 'developer' | 'off-limits';
/** Answered (has `answer`), proposed (only `proposed`, e.g. by an agent), or open. */
export type DecisionState = 'answered' | 'proposed' | 'open';
/** Kinds of `kind:id` subjects. Decision scopes also use the bare subject `global`. */
export type SubjectKind = 'surface' | 'feature' | 'module' | 'decision';
export type Mode = 'eng' | 'product' | 'dashboard';

export const MODES: readonly Mode[] = ['eng', 'product', 'dashboard'];

export interface Subject {
  /** `null` for bare subjects such as `global`. */
  kind: string | null;
  id: string;
}

/** Splits `feature:map-pack` into `{ kind: 'feature', id: 'map-pack' }`. */
export function parseSubject(subject: string): Subject {
  const i = subject.indexOf(':');
  return i === -1 ? { kind: null, id: subject } : { kind: subject.slice(0, i), id: subject.slice(i + 1) };
}
