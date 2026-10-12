import { repoId, type Db } from './db';
import { changesSince, type ChangeRef } from './sync';
import { inFlightOf, type InFlight, type OpenPull } from '../open-pulls';

/** What the feature page shows from the GitHub sync. */
export interface FeatureChanges {
  /** Open pull requests that touch the feature's modules. Null: they could not be read. */
  inFlight: InFlight[] | null;
  /** Merged pull requests and commits outside the proof loop that touched the feature, newest first. */
  recent: ChangeRef[];
  /** The start of `recent`. */
  since: string;
}

export const RECENT_DAYS = 30;

export async function featureChanges(db: Db, fullName: string, feature: { id: string; modules?: string[] }, open: readonly OpenPull[] | null, now = new Date()): Promise<FeatureChanges> {
  const repo = await repoId(db, fullName);
  const since = new Date(now.getTime() - RECENT_DAYS * 86_400_000);
  const recent = await changesSince(db, repo, since, `feature:${feature.id}`);
  return { inFlight: open && inFlightOf(open, feature), recent: recent.slice(0, 20), since: since.toISOString() };
}
