import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@/app/ThemeProvider';
import { parseTheme, THEME_COOKIE } from '@/lib/theme';
import type { AppMapConfig } from '@appmap/core';
import type { EditActor } from '@/lib/map-edits';
import type { ControlView as ControlViewModel, DecisionsView as DecisionsViewModel } from '@/lib/glance';
import { RepoHeader } from '@/app/r/[owner]/[repo]/RepoHeader';
import { InboxView } from '@/app/r/[owner]/[repo]/inbox/InboxView';
import AppMapView from '@/app/r/[owner]/[repo]/map/AppMapView';
import SystemView from '@/app/r/[owner]/[repo]/system/SystemView';
import type { AppMapView as AppMapViewModel, SystemData } from '@appmap/ui';
import DecisionsView from '@/app/r/[owner]/[repo]/decisions/DecisionsView';
import { DecisionPageView, findDecision } from '@/app/r/[owner]/[repo]/decisions/[uid]/DecisionPageView';
import ControlView from '@/app/r/[owner]/[repo]/control/ControlView';
import TicketsView from '@/app/r/[owner]/[repo]/tickets/TicketsView';
import type { Ticket, TicketContext, TicketPull } from '@/lib/ticket-prompt';
import type { FeatureView as FeatureViewModel } from '@/lib/glance';
import type { BranchDecisions } from '@/lib/branch-inbox';
import type { DashboardView } from '@/lib/dashboard-service';
import FeatureView from '@/app/r/[owner]/[repo]/f/[feature]/FeatureView';
import { NoAppMap } from '@/app/r/[owner]/[repo]/map/NoAppMap';
import { setPath } from '../screenshots/stubs/navigation';
import { RepoLinks } from '@/app/r/[owner]/[repo]/RepoLinks';

// Browser entry for the local preview: the same components the app renders, fed from window data.
type Data = {
  owner: string;
  repo: string;
  config: AppMapConfig;
  actor: EditActor | null;
  /** The app map, when the repo has .map/nodes/. */
  appMap: AppMapViewModel | null;
  /** What the apps run on (D-68). */
  system: SystemData;
  /** Core's onboarding prompt, for the home of a repo with no app map. */
  onboardPrompt: string;
  decisions: DecisionsViewModel;
  control: ControlViewModel;
  /** Feature pages by path: `f/<id>`. */
  features: Record<string, FeatureViewModel>;
  /** The decisions inbox across branches. Null without --sync: no panel. */
  inbox: BranchDecisions[] | null;
  /** Needs you and What changed (What changed is null without --sync). */
  dashboard: DashboardView;
  tickets: Ticket[] | null | 'failed';
  ticketContexts: Record<number, TicketContext>;
  pulls: Record<number, TicketPull> | null;
};
const data = (window as unknown as { __APPMAP_PREVIEW__: Data }).__APPMAP_PREVIEW__;
const base = `/r/${data.owner}/${data.repo}`;
const page = location.pathname.replace(/\/(index\.html)?$/, '').slice(base.length) || '/';
setPath(`${base}${page === '/' ? '' : page}`);
const today = new Date().toISOString().slice(0, 10);
const query = new URLSearchParams(location.search);
const props = { owner: data.owner, repo: data.repo };

// The preview has no GitHub App: an answer cannot be posted from here.
const answerOnBranch = async () => ({ ok: false as const, error: 'The local preview cannot post answers. Open the web app to answer.' });
// Nor send control changes: the stakeholder sees the buttons, and Send says why it cannot.
const sendControl = async () => ({ ok: false as const, error: 'The local preview cannot send changes. Open the web app to send them.' });

const feature = data.features[page.slice(1)];

const body =
  feature ? <FeatureView {...props} feature={feature} appName={data.config.name} />
  : page.startsWith('/decisions/') ? <DecisionPageView {...props} uid={page.slice('/decisions/'.length)} found={findDecision(data.decisions.all, page.slice('/decisions/'.length))} shown="main" />
  : page === '/decisions' ? <DecisionsView {...props} decisions={data.decisions} actor={data.actor} today={today} inbox={data.inbox ?? undefined} answerOnBranch={answerOnBranch} />
  : page === '/inbox' ? <InboxView {...props} dashboard={Promise.resolve(data.dashboard)} answer={answerOnBranch} />
  : page === '/system' ? (
    <main style={{ flex: '1 1 0', minHeight: 0 }}>
      <SystemView {...props} system={data.system} />
    </main>
  )
  : page === '/tickets' ? <TicketsView {...props} tickets={data.tickets} contexts={data.ticketContexts} pulls={data.pulls} />
  // ?as=stakeholder shows the page as the stakeholder sees it: her take back, hand off and Send buttons.
  : page === '/control' ? <ControlView {...props} control={data.control} send={query.get('as') === 'stakeholder' ? sendControl : undefined} pending={null} />
  // The home (and the old /map address): the map, with the whole screen.
  : (
    <main style={{ flex: '1 1 0', minHeight: 0 }}>
      {data.appMap ? <AppMapView {...props} view={data.appMap} pictureBase="/pictures/" initialSelected={query.get('node') ?? undefined} initialView={query.get('view') ?? undefined} /> : <NoAppMap {...props} onboardPrompt={data.onboardPrompt} />}
    </main>
  );
const home = !feature && !['/inbox', '/tickets', '/control', '/decisions'].includes(page) && !page.startsWith('/decisions/');
// The System page is one screen too.
const fill = home || page === '/system';

// The theme toggle keeps its cookie here too, as in the app.
const theme = parseTheme(document.cookie.match(new RegExp(`(?:^|; )${THEME_COOKIE}=([^;]*)`))?.[1]);
document.documentElement.style.colorScheme = theme;

createRoot(document.getElementById('root')!).render(
  <ThemeProvider initial={theme}>
    {/* ?as=invited shows the pages as a person invited with no GitHub account sees them (D-172-1). */}
    <RepoLinks production={null} invited={query.get('as') === 'invited'}>
      {/* As in the app, the home is one screen: the header, then the map fills the rest. */}
      <div style={fill ? { display: 'flex', flexDirection: 'column', height: '100vh' } : undefined}>
        <RepoHeader owner={data.owner} repo={data.repo} config={data.config} />
        {body}
      </div>
    </RepoLinks>
  </ThemeProvider>
);
