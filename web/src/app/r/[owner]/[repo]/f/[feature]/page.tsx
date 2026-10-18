import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import FeatureView from './FeatureView';
import { buildFeatureView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { signedInPerson } from '@/lib/signed-in-person';
import { tryDb } from '@/lib/db/client';
import { featureChanges, type FeatureChanges } from '@/lib/db/feature-changes';
import { loadOpenPulls } from '@/lib/open-pulls-service';

export default async function FeaturePage({ 
  params 
}: { 
  params: Promise<{ owner: string; repo: string; feature: string }> 
}) {
  const { owner, repo, feature: featureId } = await params;
  // The map and the signed-in user don't depend on each other: load them together.
  const [{ map, branchView }, { session, token }] = await Promise.all([loadRepoView(owner, repo), requireUser()]);

  const status = mapStatus(map);
  if (status.kind !== 'ok') {
    return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;
  }

  // Hidden when the feature or its surface is deprecated.
  const featureView = buildFeatureView(map, featureId);
  if (!featureView) {
    return notFound();
  }

  const changes = await loadChanges(`${owner}/${repo}`, { id: featureView.id, modules: featureView.modules.map((z) => z.id) });
  const person = signedInPerson(map, token);
  const actor = person ? { personId: person.id, name: person.name } : { name: session.user?.name ?? token?.login ?? 'Someone' };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} invited={!!token?.invited} />
      <FeatureView owner={owner} repo={repo} feature={featureView} appName={map.config.name} actor={actor} today={new Date().toISOString().slice(0, 10)} changes={changes} />
    </div>
  );
}

/** Null when there is no database, or it does not answer: the panel then says how the sync gets there. */
async function loadChanges(fullName: string, feature: { id: string; modules: string[] }): Promise<FeatureChanges | null> {
  const db = await tryDb();
  if (!db) return null;
  try {
    const [owner, repo] = fullName.split('/');
    return await featureChanges(db, fullName, feature, await loadOpenPulls(owner, repo));
  } catch (error) {
    console.warn(`Feature changes for ${fullName}: ${(error as Error).message}`);
    return null;
  }
}
