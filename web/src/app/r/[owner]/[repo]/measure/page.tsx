import { loadRepoView } from '@/lib/repo-view';
import { mapStatus } from '@/lib/map-status';
import { tryDb } from '@/lib/db/client';
import { repoId } from '@/lib/db/db';
import { loadMeasureData } from '@/lib/db/measure-data';
import { buildMeasurement, type Measurement } from '@/lib/measurement';
import { RepoHeader } from '../RepoHeader';
import { MapStatusScreen } from '../MapStatusScreen';
import MeasureView from './MeasureView';

export default async function MeasurePage({ params }: { params: Promise<{ owner: string; repo: string }> }) {
  const { owner, repo } = await params;
  const { map, branchView } = await loadRepoView(owner, repo);
  const status = mapStatus(map);
  if (status.kind !== 'ok') return <MapStatusScreen owner={owner} repo={repo} status={status} config={map.config} branch={branchView} />;

  let m: Measurement | null = null;
  const db = await tryDb();
  if (db) {
    try {
      const refused = map.decisions.reduce((n, d) => n + (d.data.refused?.length ?? 0), 0);
      m = buildMeasurement(await loadMeasureData(db, await repoId(db, `${owner}/${repo}`), refused));
    } catch (error) {
      console.warn(`Measurement of ${owner}/${repo}: ${(error as Error).message}`);
    }
  }
  return (
    <div>
      <RepoHeader owner={owner} repo={repo} config={map.config} branch={branchView} />
      <MeasureView m={m} />
    </div>
  );
}
