import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@/app/ThemeProvider';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import type { AppMapConfig } from '@appmap/core';
import type { MapGraphs } from '@/lib/map-graph';
import type { EditActor } from '@/lib/map-edits';
import type { ControlView as ControlViewModel, DecisionsView as DecisionsViewModel, GlanceView as GlanceViewModel } from '@/lib/glance';
import type { ActivityDay, GlanceHistory } from '@/lib/glance-history';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import GlanceView from '@/app/r/[owner]/[repo]/GlanceView';
import MapView from '@/app/r/[owner]/[repo]/map/MapView';
import AppMapView from '@/app/r/[owner]/[repo]/map/AppMapView';
import { ModulesPanel } from '@/app/r/[owner]/[repo]/implementation/ImplementationView';
import type { AppMapView as AppMapViewModel } from '@appmap/ui';
import type { Module } from '@appmap/core';
import DecisionsView from '@/app/r/[owner]/[repo]/decisions/DecisionsView';
import { DecisionPageView, findDecision } from '@/app/r/[owner]/[repo]/decisions/[uid]/DecisionPageView';
import ControlView from '@/app/r/[owner]/[repo]/control/ControlView';
import OverseerView from '@/app/r/[owner]/[repo]/overseer/OverseerView';
import type { OverseerView as OverseerViewModel } from '@/lib/overseer';
import TicketsView from '@/app/r/[owner]/[repo]/tickets/TicketsView';
import E2EDashboardView from '@/app/r/[owner]/[repo]/control/e2e/E2EDashboardView';
import type { E2EDashboard, E2ETabView } from '@/lib/e2e-dashboard';
import E2ETab from '@/app/r/[owner]/[repo]/E2ETab';
import type { Ticket, TicketContext, TicketPull, TicketTemplates } from '@/lib/ticket-prompt';
import type { BranchView } from '@/lib/branch-view';
import type { FeatureView as FeatureViewModel } from '@/lib/glance';
import type { FeatureChanges } from '@/lib/db/feature-changes';
import type { BranchDecisions } from '@/lib/branch-inbox';
import type { WaitingStripView } from '@/lib/waiting';
import type { DashboardView } from '@/lib/dashboard-service';
import type { ImportedNamesView } from '@/app/r/[owner]/[repo]/control/ImportedNames';
import type { Measurement } from '@/lib/measurement';
import MeasureView from '@/app/r/[owner]/[repo]/measure/MeasureView';
import type { FlowView as FlowViewModel, RoleView as RoleViewModel } from '@/lib/flows';
import FeatureView from '@/app/r/[owner]/[repo]/f/[feature]/FeatureView';
import { FlowView, RoleView } from '@/app/r/[owner]/[repo]/GroupView';
import { setPath } from '../screenshots/stubs/navigation';

// Browser entry for the local preview: the same components the app renders, fed from window data.
type Data = {
  owner: string;
  repo: string;
  config: AppMapConfig;
  /** Set when the preview was made with --branch. */
  branch?: BranchView;
  actor: EditActor | null;
  glance: GlanceViewModel;
  history: GlanceHistory | null;
  activity: ActivityDay[] | null;
  graphs: MapGraphs;
  /** The app map, when the repo has .map/nodes/. */
  appMap: AppMapViewModel | null;
  modules: Module[];
  decisions: DecisionsViewModel;
  control: ControlViewModel;
  overseer: OverseerViewModel;
  /** Needs you and What changed for the stakeholder's view. */
  overseerDashboard: DashboardView;
  e2e: E2EDashboard;
  e2eTabs: Record<string, E2ETabView>;
  /** Pages by path: `fl/<id>`, `ro/<id>`, `f/<id>`. */
  flows: Record<string, FlowViewModel>;
  roles: Record<string, RoleViewModel>;
  features: Record<string, FeatureViewModel>;
  /** The feature pages' Changes panel, by path. Null without --sync: no panel. */
  changes: Record<string, FeatureChanges> | null;
  /** The decisions inbox across branches. Null without --sync: no panel. */
  inbox: BranchDecisions[] | null;
  /** Waiting on you. Null without `gh`. */
  waiting: WaitingStripView | null;
  /** Needs you and What changed (What changed is null without --sync). */
  dashboard: DashboardView;
  /** Names from GitHub Actions. Null without --sync: no panel. */
  names: ImportedNamesView | null;
  /** The Measure page. Null without --sync. */
  measure: Measurement | null;
  packs: Record<string, { json: unknown; markdown: string }>;
  tickets: Ticket[] | null | 'failed';
  ticketContexts: Record<number, TicketContext>;
  ticketTemplates: TicketTemplates;
  ticketWorkflow?: string;
  pulls: Record<number, TicketPull> | null;
};
const data = (window as unknown as { __APPMAP_PREVIEW__: Data }).__APPMAP_PREVIEW__;
const base = `/r/${data.owner}/${data.repo}`;
const page = location.pathname.replace(/\/(index\.html)?$/, '').slice(base.length) || '/';
setPath(`${base}${page === '/' ? '' : page}`);
const today = new Date().toISOString().slice(0, 10);
const query = new URLSearchParams(location.search);
const props = { owner: data.owner, repo: data.repo };
// One promise for every render: `use()` reads it.
const history = Promise.resolve(data.history);
const activity = Promise.resolve(data.activity);

// The preview has no database: picks and step-ins show their buttons and record nothing.
const previewEvents = { pick: async () => ({ recorded: false }), stepIn: async () => ({ recorded: false }) };
// The preview has no GitHub App: an answer cannot be posted from here.
const answerOnBranch = async () => ({ ok: false as const, error: 'The local preview cannot post answers. Open the web app to answer.' });
// Nor send control changes: the stakeholder sees the buttons, and Send says why it cannot.
const sendControl = async () => ({ ok: false as const, error: 'The local preview cannot send changes. Open the web app to send them.' });

const e2eTab = data.e2eTabs[page.slice(1)];
const flow = data.flows[page.slice(1)];
const role = data.roles[page.slice(1)];
const feature = data.features[page.slice(1)];

const body =
  e2eTab ? <E2ETab {...props} view={e2eTab} appName={data.config.name} />
  : flow ? <FlowView {...props} flow={flow} appName={data.config.name} />
  : role ? <RoleView {...props} role={role} appName={data.config.name} />
  : feature ? <FeatureView {...props} feature={feature} appName={data.config.name} actor={data.actor} today={today} changes={data.changes?.[page.slice(1)]} />
  : page === '/map' ? (data.appMap ? <AppMapView {...props} view={data.appMap} pictureBase="/pictures/" initialSelected={query.get('node') ?? undefined} initialView={query.get('view') ?? undefined} /> : <MapView {...props} graphs={data.graphs} actor={data.actor} today={today} />)
  : page === '/implementation' ? <MapView {...props} graphs={data.graphs} actor={data.actor} today={today} title="Implementation"><ModulesPanel {...props} modules={data.modules} /></MapView>
  : page.startsWith('/decisions/') ? <DecisionPageView {...props} uid={page.slice('/decisions/'.length)} found={findDecision(data.decisions.all, page.slice('/decisions/'.length))} shown="main" />
  : page === '/decisions' ? <DecisionsView {...props} decisions={data.decisions} actor={data.actor} today={today} inbox={data.inbox ?? undefined} answerOnBranch={answerOnBranch} />
  : page === '/tickets' ? <TicketsView {...props} tickets={data.tickets} contexts={data.ticketContexts} pulls={data.pulls} templates={data.ticketTemplates} workflow={data.ticketWorkflow} events={previewEvents} />
  : page === '/measure' ? <MeasureView m={data.measure} />
  : page === '/control/e2e' ? <E2EDashboardView {...props} e2e={data.e2e} />
  : page === '/overseer' ? <OverseerView {...props} view={data.overseer} isStakeholder /* the preview shows the page as the stakeholder sees it */ dashboard={Promise.resolve(data.overseerDashboard)} answer={answerOnBranch} send={sendControl} pending={null} />
  : page === '/control' ? <ControlView {...props} control={data.control} actor={data.actor} today={today} names={data.names ?? undefined} />
  : <GlanceView {...props} glance={data.glance} history={history} activity={activity} waiting={data.waiting ? Promise.resolve(data.waiting) : undefined} dashboard={Promise.resolve(data.dashboard)} answer={answerOnBranch} />;

// The theme toggle keeps its cookie here too, as in the app.
const theme = parseTheme(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`))?.[1]);
document.documentElement.style.colorScheme = theme;

createRoot(document.getElementById('root')!).render(
  <ThemeProvider initial={theme}>
    <RepoHeader owner={data.owner} repo={data.repo} config={data.config} branch={data.branch} overseer />
    {body}
  </ThemeProvider>
);
