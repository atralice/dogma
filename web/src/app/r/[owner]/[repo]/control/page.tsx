import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { buildControlView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { signedInPerson } from '@/lib/signed-in-person';
import { buildControlAreas } from '@/lib/control-areas';
import { sendControlChanges } from '@/lib/control-actions';
import { loadControlRequests } from '@/lib/control-requests-service';
import { withTimeout } from '@/lib/with-timeout';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import ControlView from './ControlView';
import type { ImportedNamesView } from './ImportedNames';
import { importActionsNames } from '@/lib/names-actions';
import { tryDb } from '@/lib/db/client';
import { repoId } from '@/lib/db/db';
import { importedNames } from '@/lib/db/secret-names';
import { namesDrift } from '@/lib/env-drift';
import { inviteStakeholder } from '@/lib/invite-actions';

export default async function ControlPage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  // The invited person too (D-172-1): by person id, not by GitHub login.
  const person = signedInPerson(map, token);
  const actor = person
    ? { personId: person.id, name: person.name, login: token?.login }
    : { name: session.user?.name ?? token?.login ?? 'Someone', login: token?.login };
  const isStakeholder = !!person && person.id === map.control.stakeholder;
  // Her own requests that wait for the developer's agent (#95). The developer sees them in Needs you instead. Read
  // together with the imported names: neither waits for the other.
  const [pending, names] = await Promise.all([
    isStakeholder ? withTimeout(loadControlRequests(owner, repo), 8000, null) : null,
    loadNames(owner, repo, map.requirements ?? []),
  ]);

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <ControlView owner={owner} repo={repo} control={buildControlView(map)} actor={actor} today={new Date().toISOString().slice(0, 10)} names={names} importNames={token?.invited ? undefined : importActionsNames} invite={person && person.id === map.control.developer ? inviteStakeholder : undefined} areas={buildControlAreas(map)} send={isStakeholder ? sendControlChanges : undefined} pending={pending} />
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

