import { repoId, type Db } from './db';
import { changesSince, inFlight, type ChangeRef, type InFlight } from './sync';

/** What the feature page shows from the GitHub sync. */
export interface FeatureChanges {
  inFlight: InFlight[];
  /** Merged pull requests and commits outside the proof loop that touched the feature, newest first. */
  recent: ChangeRef[];
  /** The start of `recent`. */
  since: string;
}

export const RECENT_DAYS = 30;

export async function featureChanges(db: Db, fullName: string, feature: { id: string; zones?: string[] }, now = new Date()): Promise<FeatureChanges> {
  const repo = await repoId(db, fullName);
  const since = new Date(now.getTime() - RECENT_DAYS * 86_400_000);
  const [flight, recent] = await Promise.all([inFlight(db, repo, feature), changesSince(db, repo, since, `feature:${feature.id}`)]);
  return { inFlight: flight, recent: recent.slice(0, 20), since: since.toISOString() };
}
