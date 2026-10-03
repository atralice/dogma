// Subject and mode helpers. The map's own types (parts, zones, people, control) live in
// packages/core/src/types.ts and docs/SCHEMA.md. The map stores no work status.

/** Kinds of `kind:id` subjects. Decision scopes also use the bare subject `global`. */
export type SubjectKind = 'surface' | 'feature' | 'zone' | 'decision';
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
