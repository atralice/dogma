// Enums from the AppMap schema (docs/SCHEMA.md). Keep in sync with cli/src/types.ts.

export type FeatureStatus = 'candidate' | 'building' | 'shipped' | 'deprecated';
export type SurfaceStatus = 'active' | 'planned' | 'deprecated';
export type CriticalityLevel = 'critical' | 'standard' | 'experimental';
export type DecisionStatus = 'confirmed' | 'inferred' | 'superseded';
export type ZoneKind = 'service' | 'package' | 'db' | '3p';
export type SubjectKind = 'surface' | 'feature' | 'zone' | 'decision' | 'workspace';
export type Mode = 'eng' | 'product' | 'dashboard';

export const MODES: readonly Mode[] = ['eng', 'product', 'dashboard'];

export interface Subject {
  /** `null` for bare subjects such as `workspace`. */
  kind: string | null;
  id: string;
}

/** Splits `feature:map-pack` into `{ kind: 'feature', id: 'map-pack' }`. */
export function parseSubject(subject: string): Subject {
  const i = subject.indexOf(':');
  return i === -1 ? { kind: null, id: subject } : { kind: subject.slice(0, i), id: subject.slice(i + 1) };
}
