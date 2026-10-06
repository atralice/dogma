import type { Db } from './db';

// AppMap's own events (spec 5f, "Where the data comes from"): a ticket pick, and the "I stepped in" click for the
// step-ins that no hook sees. IDs, counts and times only. They live only in the database, so a rebuild resets them.

export interface PickedTicketRef {
  number: number;
  important: boolean;
}

/** One event for each ticket picked together, with the size of the run. Starts each ticket clock. */
export async function recordTicketPick(db: Db, repo: number, actor: string, tickets: readonly PickedTicketRef[], at: Date = new Date()): Promise<void> {
  for (const t of tickets) {
    await db.query(
      `INSERT INTO appmap.events (repo_id, source, kind, at, actor, ticket, count, important) VALUES ($1, 'appmap', 'ticket-pick', $2, $3, $4, $5, $6)`,
      [repo, at, actor.toLowerCase(), t.number, tickets.length, t.important],
    );
  }
}

export async function recordStepIn(db: Db, repo: number, actor: string, ticket: number | null, pr: number | null, at: Date = new Date()): Promise<void> {
  await db.query(
    `INSERT INTO appmap.events (repo_id, source, kind, at, actor, ticket, pr) VALUES ($1, 'appmap', 'step-in', $2, $3, $4, $5)`,
    [repo, at, actor.toLowerCase(), ticket, pr],
  );
}

/** Checks what the browser sends: whole positive numbers, at most 50 tickets. */
export function checkPick(tickets: unknown): PickedTicketRef[] | null {
  if (!Array.isArray(tickets) || tickets.length === 0 || tickets.length > 50) return null;
  const out = tickets.map((t) => ({ number: Number((t as any)?.number), important: (t as any)?.important === true }));
  return out.every((t) => Number.isInteger(t.number) && t.number > 0) ? out : null;
}

