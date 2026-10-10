// Dogfood data: AppMap-on-AppMap, from the repo's own .map/ (schema v4, Oct 2026).
// The map stores no work status: a part is present unless deprecated, and deprecated parts are hidden.
// Critical marks are illustrative: control.yaml has `critical: []` until Antonio confirms the
// subjects the v3 map marked critical, which are the ones marked here.
// The module pulse comes from git history; feature sparklines, coverage and pack sizes are illustrative.
import type { PersonData } from '../src/index.js';

// Schema v4 (Oct 2026), from .map/appmap.yaml and .map/decisions/. Agos is the stakeholder from docs/SCHEMA.md's example.
export const people: PersonData[] = [
  { id: 'antonio', name: 'Antonio Tralice', role: 'Developer and product owner' },
  { id: 'claude', name: 'Claude', role: 'Coding agent', agent: true },
  { id: 'agos', name: 'Agos', role: 'Stakeholder' },
];

/** Resolves owner ids to people. An empty list means no owner yet. */
export const ownersOf = (ids: readonly string[]): PersonData[] => ids.map((id) => people.find((p) => p.id === id) ?? { id, name: id });

export interface SurfaceRow {
  id: string;
  title: string;
  reach: string;
  owners: string[];
}

export const surfaces: SurfaceRow[] = [
  { id: 'cli', title: 'Map CLI', reach: 'Run `npx -y github:atralice/appmap <command>` in the repo.', owners: ['antonio'] },
  { id: 'mission-control', title: 'Mission Control', reach: 'Open the AppMap web app and sign in with GitHub.', owners: ['antonio'] },
  { id: 'onboarding', title: 'Onboarding', reach: 'Paste the onboarding prompt into an agent in the repo.', owners: ['antonio'] },
];

export interface FeatureRow {
  id: string;
  title: string;
  surface: string;
  /** How a user gets there, in plain words. */
  reach: string;
  /** Person ids. Empty is normal: no owner yet. */
  owners: string[];
  /** Marked critical in control.yaml. */
  critical: boolean;
  explained: number;
  touched: number;
  total: number;
  modules: string[];
  week: number[];
}

export const features: FeatureRow[] = [
  { id: 'map-validate', title: 'Map Validate', surface: 'cli', reach: 'Run `map validate`.', owners: ['antonio'], critical: true, explained: 0, touched: 1, total: 1, modules: ['cli', 'core'], week: [0, 0, 0, 0, 2, 1, 0] },
  { id: 'map-pack', title: 'Map Pack', surface: 'cli', reach: 'Run `map pack`, or `map pack <id>`.', owners: ['antonio'], critical: true, explained: 0, touched: 1, total: 1, modules: ['cli', 'core'], week: [0, 0, 0, 0, 2, 0, 0] },
  { id: 'map-check', title: 'Map Check', surface: 'cli', reach: 'Run `map check <file>...`.', owners: ['antonio'], critical: false, explained: 1, touched: 1, total: 1, modules: ['cli', 'core'], week: [0, 0, 0, 0, 0, 0, 1] },
  { id: 'agents-block', title: 'Agents Block', surface: 'cli', reach: 'Run `map agents --write`.', owners: ['antonio'], critical: false, explained: 1, touched: 1, total: 1, modules: ['cli', 'core'], week: [0, 0, 0, 0, 0, 0, 1] },
  { id: 'proof-template', title: 'Proof Template', surface: 'cli', reach: 'Run `map proof <part>...`.', owners: ['antonio'], critical: false, explained: 0, touched: 0, total: 1, modules: ['cli', 'core'], week: [0, 0, 0, 0, 0, 0, 1] },
  { id: 'repo-glance', title: 'Repo Glance', surface: 'mission-control', reach: 'Sign in, then select a repository.', owners: ['antonio'], critical: false, explained: 1, touched: 2, total: 2, modules: ['web', 'core'], week: [0, 0, 3, 1, 0, 2, 1] },
  { id: 'map-browser', title: 'Map Browser', surface: 'mission-control', reach: 'Select a repository, then select a surface, a feature or a module.', owners: ['antonio'], critical: true, explained: 0, touched: 2, total: 2, modules: ['web', 'core'], week: [0, 0, 2, 1, 0, 4, 1] },
  { id: 'agent-pack', title: 'Agent Pack', surface: 'mission-control', reach: 'Open a feature, then select the pack button.', owners: ['antonio'], critical: true, explained: 0, touched: 1, total: 1, modules: ['web', 'core'], week: [0, 0, 0, 0, 0, 1, 0] },
  { id: 'sign-in', title: 'Sign In', surface: 'mission-control', reach: 'Open the web app and select Sign in with GitHub.', owners: ['antonio'], critical: true, explained: 1, touched: 1, total: 1, modules: ['web'], week: [1, 0, 0, 0, 0, 0, 0] },
  { id: 'preview-sign-in', title: 'Preview Sign In', surface: 'mission-control', reach: 'Open a pull request preview and select Sign in with GitHub.', owners: ['antonio'], critical: false, explained: 1, touched: 1, total: 1, modules: ['web'], week: [0, 2, 1, 0, 0, 0, 0] },
  { id: 'onboard-skill', title: 'Onboarding Skill', surface: 'onboarding', reach: 'Paste the onboarding prompt into an agent in the repo.', owners: ['antonio'], critical: false, explained: 0, touched: 0, total: 1, modules: ['skills'], week: [0, 0, 0, 0, 0, 0, 1] },
];

export interface ModuleRow {
  id: string;
  title: string;
  paths: string[];
  /** The real map names no module owners yet. */
  owners: string[];
  critical: boolean;
}

export const modules: ModuleRow[] = [
  { id: 'cli', title: 'CLI package', paths: ['cli/src/**', 'cli/bin/**', 'cli/scripts/**'], owners: [], critical: true },
  { id: 'core', title: 'Core library', paths: ['packages/core/src/**'], owners: [], critical: true },
  { id: 'web', title: 'Web app', paths: ['web/**'], owners: [], critical: true },
  { id: 'ui', title: 'UI components', paths: ['ui/**'], owners: [], critical: false },
  { id: 'skills', title: 'Agent skills', paths: ['skills/**', '.claude/skills/**'], owners: [], critical: false },
  { id: 'map-files', title: 'Map files', paths: ['.map/**'], owners: [], critical: true },
  { id: 'docs', title: 'Documentation', paths: ['docs/**', 'README.md'], owners: [], critical: false },
  { id: 'ci', title: 'CI workflows', paths: ['.github/**'], owners: [], critical: false },
];

/** Commits per module per day, Sep 12 → Sep 25. */
export const pulse = [
  { label: 'cli', counts: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0] },
  { label: 'map-files', counts: [0, 0, 0, 0, 0, 0, 1, 0, 0, 2, 1, 0, 0, 0] },
  { label: 'docs', counts: [0, 0, 0, 0, 0, 0, 2, 2, 0, 3, 1, 0, 0, 0] },
];
export const pulseAxis = ['12', null, null, '15', null, null, '18', null, null, '21', null, null, null, '25'];

export const packSegments = [
  { label: 'part+reach', tokens: 620 },
  { label: 'decisions', tokens: 540 },
  { label: 'modules+entry', tokens: 710 },
  { label: 'owners+control', tokens: 240 },
];


export const apps = [
  { id: 'cli', title: 'CLI' },
  { id: 'web', title: 'Web' },
  { id: 'agent', title: 'Agent' },
  { id: 'gallery', title: 'Gallery' },
];

/** D-6 from docs/SCHEMA.md: a choice question, with Claude's suggestion. */
export const d6 = {
  id: 'D-6',
  title: 'Where proof goes',
  question: 'Where do a proof bundle and its screenshots go?',
  options: [
    { value: 'pr-branch', label: 'Committed on the pull request branch.' },
    { value: 'gh-attach', label: 'In the pull request description, with screenshots attached by gh --attach.' },
  ],
  suggested: 'gh-attach',
};

export const editPrompt = `Apply these map changes to atralice/appmap, run map validate, and open a pull request:
- feature:map-pack: Reach → map pack <subject> from any shell
- Always ask: before a change that touches sign-in`;

/** Map counts at each map change (illustrative). */
const changes = ['2026-09-18', '2026-09-21', '2026-09-21', '2026-10-02', '2026-10-02', '2026-10-03', '2026-10-03', '2026-10-03'];
export const trends = [
  { label: 'Features', values: [0, 6, 9, 13, 18, 20, 20, 21] },
  { label: 'Decisions', values: [0, 0, 2, 3, 8, 20, 20, 21] },
].map((t) => ({ label: t.label, points: changes.map((at, i) => ({ at, value: t.values[i] })) }));

/** Commits per day for a year (illustrative, deterministic). */
export const activity = Array.from({ length: 364 }, (_, i) => {
  const date = new Date(Date.UTC(2025, 9, 5) + i * 86400000).toISOString().slice(0, 10);
  const weekday = (i + 0) % 7;
  const busy = i > 340 ? 6 : i > 300 ? 2 : 0;
  return { date, count: weekday === 0 || weekday === 6 ? 0 : Math.max(0, ((i * 37) % 11) - 7 + busy) };
});
