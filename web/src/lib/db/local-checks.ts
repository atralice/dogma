import type { Db } from './db';

export const CHECK_STATUSES = ['present', 'missing', 'wrong-version', 'unknown'] as const;
export type LocalStatus = (typeof CHECK_STATUSES)[number];

export interface LocalCheckReport {
  machine: string;
  at: string;
  results: Array<{ id: string; status: LocalStatus }>;
}

/** The report to store, or null: a machine hash, a time, and known requirement ids with known statuses only. */
export function checkReport(body: unknown, requirementIds: ReadonlySet<string>, now: Date = new Date()): LocalCheckReport | null {
  const b = body as any;
  if (!b || typeof b.machine !== 'string' || !/^[0-9a-f]{8,32}$/.test(b.machine) || !Array.isArray(b.results)) return null;
  const at = new Date(b.at);
  const results = b.results.filter((r: any) => requirementIds.has(r?.id) && CHECK_STATUSES.includes(r?.status)).map((r: any) => ({ id: r.id, status: r.status }));
  return { machine: b.machine, at: (Number.isNaN(at.getTime()) || at > now ? now : at).toISOString(), results };
}

export async function saveLocalChecks(db: Db, repo: number, r: LocalCheckReport): Promise<void> {
  for (const x of r.results) {
    await db.query(
      `INSERT INTO appmap.local_checks (repo_id, machine, requirement, status, checked_at) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (repo_id, machine, requirement) DO UPDATE SET status = EXCLUDED.status, checked_at = EXCLUDED.checked_at`,
      [repo, r.machine, x.id, x.status, r.at],
    );
  }
}

export interface LastCheck {
  status: LocalStatus;
  machine: string;
  at: string;
}

/** The last result of each requirement, on any machine. */
export async function lastLocalChecks(db: Db, repo: number): Promise<Record<string, LastCheck>> {
  const { rows } = await db.query<{ requirement: string; status: LocalStatus; machine: string; checked_at: Date }>(
    `SELECT DISTINCT ON (requirement) requirement, status, machine, checked_at FROM appmap.local_checks
     WHERE repo_id = $1 ORDER BY requirement, checked_at DESC`,
    [repo],
  );
  return Object.fromEntries(rows.map((r) => [r.requirement, { status: r.status, machine: r.machine, at: new Date(r.checked_at).toISOString() }]));
}
