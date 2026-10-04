import { notFound } from 'next/navigation';
import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { RepoHeader } from '../../RepoHeader';
import { MapStatusScreen } from '../../MapStatusScreen';
import FeatureView from './FeatureView';
import { buildFeatureView } from '@/lib/glance';
import { requireUser } from '@/lib/auth';
import { personByGithub } from '@appmap/core';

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

  const person = personByGithub(map, token?.login);
  const actor = person ? { personId: person.id, name: person.name } : { name: session.user?.name ?? token?.login ?? 'Someone' };

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <FeatureView owner={owner} repo={repo} feature={featureView} appName={map.config.name} actor={actor} today={new Date().toISOString().slice(0, 10)} />
    </div>
  );
}
