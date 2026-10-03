import { createRoot } from 'react-dom/client';
import { ThemeRoot } from '@appmap/ui';
import type { AppMapConfig } from '@appmap/core';
import type { MapGraphs } from '@/lib/map-graph';
import type { EditActor } from '@/lib/map-edits';
import type { ControlView as ControlViewModel, DecisionsView as DecisionsViewModel, GlanceView as GlanceViewModel } from '@/lib/glance';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import GlanceView from '@/app/r/[owner]/[repo]/GlanceView';
import MapView from '@/app/r/[owner]/[repo]/map/MapView';
import DecisionsView from '@/app/r/[owner]/[repo]/decisions/DecisionsView';
import ControlView from '@/app/r/[owner]/[repo]/control/ControlView';
import TicketsView from '@/app/r/[owner]/[repo]/tickets/TicketsView';
import E2EDashboardView from '@/app/r/[owner]/[repo]/control/e2e/E2EDashboardView';
import type { E2EDashboard, FeatureE2EView } from '@/lib/e2e-dashboard';
import FeatureE2ETab from '@/app/r/[owner]/[repo]/f/[feature]/e2e/FeatureE2ETab';
import type { Ticket, TicketContext } from '@/lib/ticket-prompt';
import { setPath } from '../screenshots/stubs/navigation';

// Browser entry for the local preview: the same components the app renders, fed from window data.
type Data = {
  owner: string;
  repo: string;
  config: AppMapConfig;
  actor: EditActor | null;
  glance: GlanceViewModel;
  graphs: MapGraphs;
  decisions: DecisionsViewModel;
  control: ControlViewModel;
  e2e: E2EDashboard;
  featureE2E: Record<string, FeatureE2EView>;
  tickets: Ticket[] | null | 'failed';
  ticketContexts: Record<number, TicketContext>;
};
const data = (window as unknown as { __APPMAP_PREVIEW__: Data }).__APPMAP_PREVIEW__;
const base = `/r/${data.owner}/${data.repo}`;
const page = location.pathname.replace(/\/(index\.html)?$/, '').slice(base.length) || '/';
setPath(`${base}${page === '/' ? '' : page}`);
const today = new Date().toISOString().slice(0, 10);
const props = { owner: data.owner, repo: data.repo };

const featureE2E = /^\/f\/([^/]+)\/e2e$/.exec(page)?.[1];

const body =
  featureE2E && data.featureE2E[featureE2E] ? <FeatureE2ETab {...props} feature={data.featureE2E[featureE2E]} appName={data.config.name} />
  : page === '/map' ? <MapView {...props} graphs={data.graphs} actor={data.actor} today={today} />
  : page === '/decisions' ? <DecisionsView {...props} decisions={data.decisions} actor={data.actor} today={today} />
  : page === '/tickets' ? <TicketsView {...props} tickets={data.tickets} contexts={data.ticketContexts} />
  : page === '/control/e2e' ? <E2EDashboardView {...props} e2e={data.e2e} />
  : page === '/control' ? <ControlView {...props} control={data.control} actor={data.actor} today={today} />
  : <GlanceView {...props} glance={data.glance} />;

createRoot(document.getElementById('root')!).render(
  <ThemeRoot theme="dark" style={{ display: 'flow-root', minHeight: '100vh' }}>
    <RepoHeader owner={data.owner} repo={data.repo} config={data.config} />
    {body}
  </ThemeRoot>
);
