import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildControlView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import ControlView from './ControlView';
import type { ImportedNamesView } from './ImportedNames';
import { importActionsNames } from '@/lib/names-actions';
import { tryDb } from '@/lib/db/client';
import { repoId } from '@/lib/db/db';
import { importedNames } from '@/lib/db/secret-names';
import { namesDrift } from '@/lib/env-drift';
import { lastLocalChecks, type LastCheck } from '@/lib/db/local-checks';
import { saveChecks } from '@/lib/check-actions';
import { inviteStakeholder } from '@/lib/invite-actions';

export default async function ControlPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  const person = personByGithub(map, token?.login);
  const actor = person
    ? { personId: person.id, name: person.name, login: token?.login }
    : { name: session.user?.name ?? token?.login ?? 'Someone', login: token?.login };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <ControlView owner={owner} repo={repo} control={buildControlView(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} names={await loadNames(owner, repo, map.requirements ?? [])} importNames={importActionsNames} localChecks={await loadChecks(owner, repo)} saveChecks={saveChecks} invite={person && person.id === map.control.developer ? inviteStakeholder : undefined} />
    </div>
  );
}

/** The names imported from GitHub Actions and their drift from the map. Null without a database. */
async function loadNames(owner: string, repo: string, requirements: NonNullable<Parameters<typeof namesDrift>[1]>): Promise<ImportedNamesView | null> {
  const db = await tryDb();
  if (!db) return null;
  try {
    const { names, importedAt } = await importedNames(db, await repoId(db, `${owner}/${repo}`));
    return { importedAt, drift: namesDrift(`${owner}/${repo}`, requirements, names) };
  } catch (error) {
    console.warn(`Imported names of ${owner}/${repo}: ${(error as Error).message}`);
    return null;
  }
}

/** The last local check of each requirement, from map connect. Null without a database. */
async function loadChecks(owner: string, repo: string): Promise<Record<string, LastCheck> | null> {
  const db = await tryDb();
  if (!db) return null;
  try {
    return await lastLocalChecks(db, await repoId(db, `${owner}/${repo}`));
  } catch {
    return null;
  }
}
