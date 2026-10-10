// Small example maps for the gallery, made the way the Map page makes a repo's map: core's buildGraph derives the arcs,
// the weights, the locks, the doors and the flow lines, and layoutAppMap places them. Each example lists only the places
// it needs: core drops an arc to a place that is not in the example, so the places below can be shared. The gallery imports the graph
// from core's source, because core's package entry also loads files from disk, which a browser cannot do.
import { buildGraph, flowLine, technicalSide } from '../../packages/core/src/graph.js';
import type { AppMap as CoreMap, AppNode, Module, Source } from '../../packages/core/src/types.js';
import { layoutAppMap, type AppMapView, type NodeDetails } from '../src/index.js';

export interface ExampleSpec {
  surfaces: Array<{ id: string; title: string }>;
  zones?: Array<{ id: string; title: string; surface: string }>;
  nodes: AppNode[];
  flows?: Array<{ id: string; title: string; steps: string[] }>;
  roles?: Array<{ id: string; title: string }>;
  modules?: Array<Omit<Module, 'paths'>>;
  sources?: Source[];
  start?: string;
}

const file = <T,>(kind: string, data: T & { id: string }) => ({ file: `.map/${kind}/${data.id}.yaml`, data });

/** The view model of an example map, by the same rules as a repo's map. */
export function exampleView(spec: ExampleSpec): AppMapView {
  const map: CoreMap = {
    config: { schema_version: 5, name: 'example', audiences: spec.roles, start: spec.start },
    surfaces: spec.surfaces.map(s => file('surfaces', { ...s, what: s.title })),
    features: [],
    modules: (spec.modules ?? []).map(m => file('modules', { ...m, paths: [`src/${m.id}/**`] })),
    flows: [],
    decisions: [],
    nodes: spec.nodes.map(n => file('nodes', n)),
    sources: (spec.sources ?? []).map(s => file('sources', s)),
    zones: (spec.zones ?? []).map(z => file('zones', z)),
    control: {},
    tools: {},
    raw: [],
    errors: [],
  };
  const graph = buildGraph(map);
  const titles = new Map(graph.modules.map(m => [m.id, m.title]));
  const details: Record<string, NodeDetails> = Object.fromEntries(
    graph.nodes.map(n => [n.id, { entry: n.entry, modules: n.modules.map(id => ({ id, title: titles.get(id) ?? id })) }]),
  );
  return layoutAppMap({
    ...graph,
    surfaces: spec.surfaces,
    zones: spec.zones ?? [],
    flows: (spec.flows ?? []).map(f => ({ ...f, segments: flowLine(graph, f.steps) })),
    roles: spec.roles ?? [],
    modules: graph.modules.map(m => ({ id: m.id, title: m.title })),
    sources: graph.sources.map(x => ({ id: x.id, kind: x.kind, title: x.title, what: x.what, owner: x.owner ?? (x.kind === 'data' ? 'ours' : 'third-party') })),
    details,
    tech: Object.fromEntries(graph.nodes.map(n => [n.id, technicalSide(graph, [n.id])])),
  });
}

// ------------------------------------------------------------------- the places of a small invoicing app

/** A place at the edge of an example: it is there, with its door, but leads nowhere and is not a main door. */
const stub = (n: AppNode): AppNode => ({ ...n, arcs: [], states: [], door: n.door && { ...n.door, main: false, action: undefined } });
/** A place where an example opens. */
const mainDoor = (n: AppNode): AppNode => ({ ...n, door: { ...n.door, main: true } });

const WEB = { id: 'web', title: 'Web app' };
const SITE = { id: 'site', title: 'Website' };
const ADMIN = { id: 'admin', title: 'Admin' };
const ROLES = [
  { id: 'member', title: 'Member' },
  { id: 'owner', title: 'Owner' },
];

const landing: AppNode = {
  id: 'landing',
  kind: 'screen',
  title: 'Landing',
  surface: 'site',
  door: { address: '/', main: true },
  arcs: [
    { name: 'Start free', to: 'sign-up', control: 'cta' },
    { name: 'Pricing', to: 'pricing', control: 'link' },
    { name: 'Log in', to: 'log-in', control: 'faint-link' },
  ],
};
const pricing: AppNode = { id: 'pricing', kind: 'screen', title: 'Pricing', surface: 'site', door: { address: '/pricing' }, arcs: [{ name: 'Choose Team', to: 'sign-up', control: 'button' }] };
const signUp: AppNode = {
  id: 'sign-up',
  kind: 'screen',
  title: 'Sign up',
  surface: 'web',
  door: { address: '/signup' },
  arcs: [{ name: 'Create account', to: 'create-account', control: 'cta', inputs: ['name', 'email', 'password'] }],
  states: [
    { id: 'check-email', title: 'Check your email' },
    { id: 'email-in-use', title: 'Email already in use', error: true, arcs: [{ name: 'Log in instead', to: 'log-in', control: 'link' }] },
  ],
};
const createAccount: AppNode = {
  id: 'create-account',
  kind: 'action',
  title: 'Create account',
  modules: ['accounts'],
  arcs: [
    { to: 'sign-up.check-email' },
    { to: 'sign-up.email-in-use' },
    { to: 'confirm-email', kind: 'side-effect' },
  ],
};
const confirmEmail: AppNode = { id: 'confirm-email', kind: 'message', title: 'Email: confirm', channel: 'email', arcs: [{ name: 'Confirm', to: 'dashboard', control: 'button' }] };
const logIn: AppNode = {
  id: 'log-in',
  kind: 'screen',
  title: 'Log in',
  surface: 'web',
  door: { address: '/login', main: true },
  arcs: [{ name: 'Log in', to: 'log-in-action', control: 'cta', inputs: ['email', 'password'] }],
  states: [{ id: 'wrong-password', title: 'Wrong password', error: true, arcs: [{ name: 'Try again', to: 'log-in-action', control: 'button', inputs: ['password'] }] }],
};
const logInAction: AppNode = { id: 'log-in-action', kind: 'action', title: 'Log in', modules: ['auth', 'session'], arcs: [{ to: 'dashboard' }, { to: 'log-in.wrong-password' }] };
const dashboard: AppNode = {
  id: 'dashboard',
  kind: 'screen',
  title: 'Dashboard',
  surface: 'web',
  door: { address: '/app' },
  modules: ['dashboard'],
  arcs: [
    { name: 'Invoices', to: 'invoices', control: 'button' },
    { name: 'New project', to: 'projects', control: 'link' },
    { name: 'Settings', to: 'settings', control: 'faint-link', menu: true },
  ],
};
const invoices: AppNode = { id: 'invoices', kind: 'screen', title: 'Invoices', surface: 'web', zone: 'billing', door: { address: '/app/invoices' }, arcs: [{ name: 'Invoice row', to: 'invoice', control: 'row' }, { name: 'Change plan', to: 'plans', control: 'link' }] };
const invoice: AppNode = {
  id: 'invoice',
  kind: 'screen',
  title: 'Invoice',
  surface: 'web',
  zone: 'billing',
  roles: ['member', 'owner'],
  door: { address: '/app/invoices/:id', action: 'open-invoice' },
  arcs: [{ name: 'Pay now', to: 'stripe-checkout', control: 'cta' }],
};
const openInvoice: AppNode = { id: 'open-invoice', kind: 'action', title: 'Check access and fetch', modules: ['billing'], arcs: [{ to: 'invoice' }, { to: 'log-in' }, { to: 'not-found' }] };
const notFound: AppNode = { id: 'not-found', kind: 'screen', title: 'Not found', surface: 'web', error: true, arcs: [{ name: 'Back to the app', to: 'dashboard', control: 'link' }] };
const stripe: AppNode = { id: 'stripe-checkout', kind: 'third-party', title: 'Stripe Checkout', owner: 'Stripe', arcs: [{ to: 'invoice' }] };
const plans: AppNode = { id: 'plans', kind: 'screen', title: 'Plans', surface: 'web', zone: 'billing', roles: ['owner'], door: { address: '/app/plans' }, arcs: [{ name: 'Back to invoices', to: 'invoices', control: 'link' }] };
const projects: AppNode = { id: 'projects', kind: 'screen', title: 'Projects', surface: 'web', zone: 'work', door: { address: '/app/projects' }, arcs: [{ name: 'Project row', to: 'project', control: 'row' }] };
const project: AppNode = { id: 'project', kind: 'screen', title: 'Project', surface: 'web', zone: 'work', door: { address: '/app/projects/:id' }, arcs: [{ name: 'Bill this project', to: 'invoices', control: 'button' }] };
const settings: AppNode = {
  id: 'settings',
  kind: 'screen',
  title: 'Settings',
  surface: 'web',
  door: { address: '/app/settings' },
  arcs: [
    { name: 'Billing', to: 'billing-settings', control: 'row' },
    { name: 'Team', to: 'team', control: 'row' },
    { name: 'Profile', to: 'profile', control: 'row' },
  ],
};
const billingSettings: AppNode = { id: 'billing-settings', kind: 'screen', title: 'Billing settings', surface: 'web', roles: ['owner'], door: { address: '/app/settings/billing' } };
const team: AppNode = { id: 'team', kind: 'screen', title: 'Team', surface: 'web', roles: ['owner', 'member'], door: { address: '/app/settings/team' }, arcs: [{ name: 'Invite', to: 'send-invite', control: 'button', inputs: ['email'] }] };
const profile: AppNode = { id: 'profile', kind: 'screen', title: 'Profile', surface: 'web', door: { address: '/app/settings/profile' } };
const sendInvite: AppNode = { id: 'send-invite', kind: 'action', title: 'Send invite', modules: ['accounts', 'email'], arcs: [{ to: 'team' }, { to: 'invite-email', kind: 'side-effect' }] };
const inviteEmail: AppNode = { id: 'invite-email', kind: 'message', title: 'Email: invitation', channel: 'email', arcs: [{ name: 'Join the team', to: 'join', control: 'button' }] };
const join: AppNode = { id: 'join', kind: 'screen', title: 'Join', surface: 'web', door: { address: '/join/:token', single_use: true, action: 'accept-invite' }, arcs: [{ name: 'Join', to: 'dashboard', control: 'cta' }] };
const acceptInvite: AppNode = { id: 'accept-invite', kind: 'action', title: 'Check the token', modules: ['accounts'], arcs: [{ to: 'join' }] };
const adminHome: AppNode = { id: 'admin-home', kind: 'screen', title: 'Accounts', surface: 'admin', door: { address: '/admin', main: true }, arcs: [{ name: 'Account row', to: 'admin-account', control: 'row' }] };
const adminAccount: AppNode = { id: 'admin-account', kind: 'screen', title: 'Account', surface: 'admin', door: { address: '/admin/accounts/:id' } };
const nightly: AppNode = { id: 'nightly-invoices', kind: 'action', title: 'Make the monthly invoices', door: { schedule: '0 2 1 * *' }, modules: ['billing'], arcs: [{ to: 'invoice-email', kind: 'side-effect' }] };
const invoiceEmail: AppNode = { id: 'invoice-email', kind: 'message', title: 'Email: new invoice', channel: 'email', arcs: [{ name: 'See the invoice', to: 'invoice', control: 'button' }] };

const MODULES = [
  { id: 'auth', title: 'Auth', deps: ['session'], reads: ['database'] },
  { id: 'session', title: 'Session', writes: ['database'] },
  { id: 'accounts', title: 'Accounts', deps: ['email'], writes: ['database'] },
  { id: 'email', title: 'Email', calls: ['postmark'] },
  { id: 'billing', title: 'Billing', reads: ['database'], calls: ['stripe'] },
  { id: 'dashboard', title: 'Dashboard', reads: ['database'] },
];
const SOURCES: Source[] = [
  { id: 'database', kind: 'data', title: 'Our database', what: 'accounts, sessions, invoices' },
  { id: 'postmark', kind: 'service', title: 'Postmark', what: 'sends the email' },
  { id: 'stripe', kind: 'service', title: 'Stripe', what: 'takes the payment' },
];

/** The example maps of the gallery, from one place to a whole small app. Each one shows one idea of the map. */
export const EXAMPLES = {
  /** A flow: the steps in order, the heaviest way between each two, through the action dots. */
  flow: exampleView({
    surfaces: [SITE, WEB],
    nodes: [landing, signUp, createAccount, confirmEmail, stub(dashboard)],
    flows: [{ id: 'sign-up', title: 'Sign up', steps: ['landing', 'sign-up', 'sign-up.check-email', 'confirm-email', 'dashboard'] }],
  }),
  /** Zones: areas of one surface. A place in no zone that leads in sits between them. */
  zone: exampleView({
    surfaces: [WEB],
    zones: [
      { id: 'billing', title: 'Billing', surface: 'web' },
      { id: 'work', title: 'Work', surface: 'web' },
    ],
    nodes: [mainDoor({ ...dashboard, arcs: dashboard.arcs!.filter(a => !a.menu) }), invoices, stub(invoice), plans, projects, project],
    roles: ROLES,
  }),
  /** Surfaces: each one is a band with its own main door. */
  surfaces: exampleView({
    surfaces: [SITE, WEB, ADMIN],
    nodes: [landing, pricing, { ...signUp, arcs: [{ name: 'Create account', to: 'dashboard', control: 'cta', inputs: ['name', 'email', 'password'] }], states: [] }, { ...logIn, arcs: [{ name: 'Log in', to: 'dashboard', control: 'cta' }], states: [] }, stub(dashboard), adminHome, adminAccount],
    start: 'landing',
  }),
  /** A branch: the action decides where the person goes. The error layer shows the failure. */
  branch: exampleView({
    surfaces: [WEB],
    nodes: [logIn, logInAction, stub(dashboard)],
    modules: MODULES,
    sources: SOURCES,
  }),
  /** A screen and its states: closed, a deck with a count. At the closest step, or on a double-click, it opens. */
  states: exampleView({
    surfaces: [WEB],
    nodes: [mainDoor(signUp), createAccount, confirmEmail, stub(dashboard), stub(logIn)],
  }),
  /** Doors: open, locked, main, and a clock door that starts an action. Invoice has the dot of a door check in its data; the map does not draw it yet. */
  door: exampleView({
    surfaces: [WEB],
    nodes: [mainDoor({ ...invoice, arcs: [] }), openInvoice, nightly, invoiceEmail],
    roles: ROLES,
  }),
  /** Roles: the pointer has one role, and the arcs to places of other roles are locked. */
  roles: exampleView({
    surfaces: [WEB],
    nodes: [mainDoor(settings), billingSettings, stub(team), profile],
    roles: ROLES,
  }),
  /** A side effect and a message: the action sends an email, and the link in it goes through the dot of the door it opens. */
  message: exampleView({
    surfaces: [WEB],
    nodes: [mainDoor(team), sendInvite, inviteEmail, join, acceptInvite, stub(dashboard)],
    roles: ROLES,
    modules: MODULES,
    sources: SOURCES,
  }),
  /** The whole small app: every idea above in one map. */
  app: exampleView({
    surfaces: [SITE, WEB, ADMIN],
    zones: [
      { id: 'billing', title: 'Billing', surface: 'web' },
      { id: 'work', title: 'Work', surface: 'web' },
    ],
    nodes: [landing, pricing, signUp, createAccount, confirmEmail, logIn, logInAction, dashboard, invoices, invoice, openInvoice, notFound, stripe, plans, projects, project, settings, billingSettings, team, profile, sendInvite, inviteEmail, join, acceptInvite, adminHome, adminAccount, nightly, invoiceEmail],
    flows: [
      { id: 'sign-up', title: 'Sign up', steps: ['landing', 'sign-up', 'sign-up.check-email', 'confirm-email', 'dashboard'] },
      { id: 'pay', title: 'Pay an invoice', steps: ['log-in', 'dashboard', 'invoices', 'invoice', 'stripe-checkout', 'invoice'] },
    ],
    roles: ROLES,
    modules: MODULES,
    sources: SOURCES,
    start: 'landing',
  }),
} satisfies Record<string, AppMapView>;
