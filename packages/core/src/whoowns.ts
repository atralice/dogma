import type { AppMap, WhoOwnsResult } from './types.js';

const KINDS = ['feature', 'surface', 'zone'] as const;

function find(map: AppMap, kind: string, id: string) {
  const items = kind === 'feature' ? map.features : kind === 'surface' ? map.surfaces : kind === 'zone' ? map.zones : [];
  return items.find(i => i.data.id === id)?.data;
}

/** `feature:x` if it exists, or a bare id resolved as feature, then surface, then zone. */
function resolveSubject(map: AppMap, input: string): string | null {
  const [kind, id] = input.split(':', 2);
  if (id !== undefined && (KINDS as readonly string[]).includes(kind)) {
    return find(map, kind, id) ? input : null;
  }
  const match = KINDS.find(k => find(map, k, input));
  return match ? `${match}:${input}` : null;
}

function describe(map: AppMap, subject: string): WhoOwnsResult {
  const [kind, id] = subject.split(':', 2);
  const item = find(map, kind, id);
  const ownership = map.ownership.find(o => o.subject === subject);
  const criticality = map.criticality.find(c => c.subject === subject);
  return {
    subject,
    ownership: ownership ? { owners: ownership.owners, backup: ownership.backup } : undefined,
    criticality: criticality ? { level: criticality.level } : null,
    metadata: item && {
      title: item.title,
      what: 'what' in item ? item.what : undefined,
      ...(kind !== 'zone' && { status: 'status' in item ? item.status : undefined }),
    },
  };
}

export function whoowns(map: AppMap, subject: string | null): WhoOwnsResult | WhoOwnsResult[] {
  const fatalErrors = map.errors.filter(e => e.fatal);
  if (fatalErrors.length > 0) {
    throw new Error(`Failed to load data: ${fatalErrors.map(e => `${e.file}: ${e.error}`).join(', ')}`);
  }

  if (!subject) {
    const critical = map.criticality.filter(c => c.level === 'critical').map(c => c.subject);
    const subjects = critical.length > 0 ? critical : map.ownership.map(o => o.subject);
    return subjects.map(s => describe(map, s));
  }

  const resolved = resolveSubject(map, subject);
  if (!resolved) throw new Error(`Subject not found: ${subject}`);
  return describe(map, resolved);
}
