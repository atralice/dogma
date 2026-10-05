import { randomUUID } from 'crypto';
import type { Db } from './db';

// AppMap's own events (spec 5f, "Where the data comes from"): a ticket pick, and the "I stepped in" click for the
// step-ins that no hook sees. IDs, counts and times only. They live only in the database, so a rebuild resets them.

export const STEP_IN_CODES = ['question', 'direction', 'restart', 'other'] as const;
export type StepInCode = (typeof STEP_IN_CODES)[number];

export interface PickedTicketRef {
  number: number;
  important: boolean;
}

/** One event for each ticket picked together, with the same run id and the size of the run. Starts each ticket clock. */
export async function recordTicketPick(db: Db, repo: number, actor: string, tickets: readonly PickedTicketRef[], at: Date = new Date()): Promise<string> {
  const run = randomUUID();
  for (const t of tickets) {
    await db.query(
      `INSERT INTO appmap.events (repo_id, source, kind, at, actor, ticket, count, run, important) VALUES ($1, 'appmap', 'ticket-pick', $2, $3, $4, $5, $6, $7)`,
      [repo, at, actor.toLowerCase(), t.number, tickets.length, run, t.important],
    );
  }
  return run;
}

export async function recordStepIn(db: Db, repo: number, actor: string, ticket: number | null, pr: number | null, code: StepInCode | null, at: Date = new Date()): Promise<void> {
  await db.query(
    `INSERT INTO appmap.events (repo_id, source, kind, at, actor, ticket, pr, code) VALUES ($1, 'appmap', 'step-in', $2, $3, $4, $5, $6)`,
    [repo, at, actor.toLowerCase(), ticket, pr, code],
  );
}

/** Checks what the browser sends: whole positive numbers, at most 50 tickets, a known code. */
export function checkPick(tickets: unknown): PickedTicketRef[] | null {
  if (!Array.isArray(tickets) || tickets.length === 0 || tickets.length > 50) return null;
  const out = tickets.map((t) => ({ number: Number((t as any)?.number), important: (t as any)?.important === true }));
  return out.every((t) => Number.isInteger(t.number) && t.number > 0) ? out : null;
}

export const isStepInCode = (c: unknown): c is StepInCode => STEP_IN_CODES.includes(c as StepInCode);
