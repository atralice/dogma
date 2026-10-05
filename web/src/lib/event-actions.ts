'use server';

import { requireRepoToken, requireUser } from './auth';
import { tryDb } from './db/client';
import { repoId } from './db/db';
import { checkPick, isStepInCode, recordStepIn, recordTicketPick } from './db/appmap-events';

export type RecordResult = { recorded: boolean };

/** A ticket pick: the developer copied or opened the ticket prompt. Nothing is recorded without a database. */
export async function pickTickets(owner: string, repo: string, tickets: Array<{ number: number; important: boolean }>): Promise<RecordResult> {
  await requireRepoToken(owner, repo);
  const { token } = await requireUser();
  const picked = checkPick(tickets);
  const db = await tryDb();
  if (!db || !picked || !token?.login) return { recorded: false };
  await recordTicketPick(db, await repoId(db, `${owner}/${repo}`), token.login, picked);
  return { recorded: true };
}

/** "I stepped in": a step-in that no hook sees, on a ticket in progress. */
export async function stepIn(owner: string, repo: string, ticket: number, pr: number | null, code: string | null = null): Promise<RecordResult> {
  await requireRepoToken(owner, repo);
  const { token } = await requireUser();
  const db = await tryDb();
  if (!db || !token?.login || !Number.isInteger(ticket) || ticket <= 0 || (pr !== null && (!Number.isInteger(pr) || pr <= 0))) return { recorded: false };
  await recordStepIn(db, await repoId(db, `${owner}/${repo}`), token.login, ticket, pr, isStepInCode(code) ? code : null);
  return { recorded: true };
}
