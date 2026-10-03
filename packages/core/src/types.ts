// Schema v4 (Phase 1 subset). See docs/SCHEMA.md.
// The map is a code index: parts (surfaces, features) and zones help agents find code.
// Control records who decides what. The tool catalog lists what agents can reach, by name only.

export const SCHEMA_VERSION = 4;

/** A person who makes calls on the project. Owners and every `by` field reference a person id. */
export interface Person {
  id: string;
  name: string;
  /** Plain role, e.g. "Developer" or "Head of Payments". */
  role?: string;
  /** GitHub login, so the web app can tell who is signed in. Never used as an owner. */
  github?: string;
  /** A coding agent. An agent can propose decisions, never make them. */
  agent?: boolean;
}

/** A named group the map refers to by id: an app (`web`, `admin`) or an audience (`trainer`). */
export interface Label {
  id: string;
  title: string;
}

export interface AppMapConfig {
  schema_version: number;
  name: string;
  github?: string | null;
  description?: string;
  people?: Person[];
  /** The apps or clients the product has, e.g. web, admin, mobile, cli. */
  apps?: Label[];
  /** The kinds of users who see the product, e.g. trainer, athlete, admin. Not the people who decide. */
  audiences?: Label[];
}

/** A product area a user enters. Surfaces group features. */
export interface Surface {
  id: string;
  title: string;
  what: string;
  /** How a user gets there, in plain words ("Trainer app, then Payments"). */
  reach?: string;
  /** Repo-relative files or directories where the surface starts in code. */
  entry?: string[];
  /** App ids from `apps` in appmap.yaml. */
  appears_in?: string[];
  /** Audience ids from `audiences` in appmap.yaml. */
  audiences?: string[];
  owners?: string[];
  /** Being phased out. Hidden from views, kept for agents. */
  deprecated?: boolean;
}

/** A capability a user sees. Present in the code unless `deprecated`. */
export interface Feature {
  id: string;
  surface: string;
  title: string;
  what: string;
  /** How a user gets there, in plain words. Required unless deprecated. */
  reach?: string;
  /** Repo-relative files or directories where the feature starts in code. Required unless deprecated. */
  entry?: string[];
  zones?: string[];
  /** App ids. Defaults to the surface's. */
  appears_in?: string[];
  /** Audience ids. Defaults to the surface's. */
  audiences?: string[];
  owners?: string[];
  deprecated?: boolean;
}

/** An area of the code. */
export interface Zone {
  id: string;
  title: string;
  /** Repo-relative globs. Each must match at least one file. */
  paths: string[];
  /** Zones this zone depends on. */
  deps?: string[];
  owners?: string[];
}

/** `global`, or `surface:<id>`, `feature:<id>`, `zone:<id>`. */
export type DecisionScope = string;

/** Something a person decided or confirmed. Agents never write one without a person behind it. */
export interface Decision {
  id: string;
  /** The behavior or rule, in STE English. */
  what: string;
  /** The reason the person gave. Absent means a confirmation without a reason. */
  why?: string;
  /** Person id of who decided. */
  who: string;
  /** YYYY-MM-DD. */
  when: string;
  scope: DecisionScope;
  /** Person id of who wrote it down, when that is not `who`. */
  recorded_by?: string;
  /** The person's own words, in their language. */
  said?: { lang: string; text: string };
  /** The id of the decision this one replaces. Decisions form chains: each replaces at most one, and is replaced at most once. */
  supersedes?: string;
  /** `proposed`: written by an agent, or not yet confirmed by a person. Agents and packs treat it as a question, not a rule. */
  status?: 'proposed';
}

export type Decider = 'stakeholder' | 'developer' | 'off-limits';
export const DECIDERS: readonly Decider[] = ['stakeholder', 'developer', 'off-limits'];

/** Who made a call, who wrote it down, and when. */
export interface Attribution {
  by: string;
  recorded_by?: string;
  /** YYYY-MM-DD. */
  at: string;
}

export interface CriticalMark extends Attribution {
  /** `surface:<id>`, `feature:<id>` or `zone:<id>`. */
  subject: string;
  decides: Decider;
}

export interface AlwaysAskItem extends Partial<Attribution> {
  id: string;
  text: string;
  /** True for the three built-in items, which nobody can remove. */
  default?: boolean;
}

export interface Control {
  /** Person id of the developer. Decides everything not kept by the stakeholder. */
  developer?: string;
  /** Person id of the stakeholder. Absent until onboarding records one. */
  stakeholder?: string;
  critical?: CriticalMark[];
  /** The stakeholder's own items. The defaults are built in. */
  always_ask?: AlwaysAskItem[];
}

/**
 * `plugin`: an MCP server or agent plugin. `setup`: a script that prepares a fresh clone or worktree.
 */
export type ToolKind = 'database' | 'environment' | 'deploy' | 'review' | 'screenshot' | 'plugin' | 'setup' | 'other';
export const TOOL_KINDS: readonly ToolKind[] = ['database', 'environment', 'deploy', 'review', 'screenshot', 'plugin', 'setup', 'other'];
export type ToolMode = 'read' | 'write' | 'read-write';
export const TOOL_MODES: readonly ToolMode[] = ['read', 'write', 'read-write'];
/** `agents`: agents and the developer may use it. `developer`: only the developer. */
export type ToolUser = 'agents' | 'developer';
export const TOOL_USERS: readonly ToolUser[] = ['agents', 'developer'];
export type ToolStatus = 'granted' | 'missing';
export const TOOL_STATUSES: readonly ToolStatus[] = ['granted', 'missing'];

/** Something agents or the developer can connect to. Names only, never secret values. */
export interface Tool {
  id: string;
  name: string;
  kind: ToolKind;
  /** What it reaches, in plain words. */
  reaches: string;
  mode: ToolMode;
  who: ToolUser;
  /** How an agent uses it. Commands reference env vars by name only. */
  how: string;
  /** Environment variable names it needs. */
  env?: string[];
  /** Commands it needs on the PATH, e.g. `gh` or `railway`. `map doctor` checks them. */
  requires?: string[];
  status: ToolStatus;
  granted_by?: string;
  granted_at?: string;
}

/** How a change produces proof in this project. */
export interface ProofConfig {
  /** The command, or commands, that run the tests. */
  tests?: string | string[];
  /** Tool id of the preview or test environment. */
  preview?: string;
  /** Tool id of the screenshot tool. */
  screenshots?: string;
}

export interface ToolCatalog {
  tools?: Tool[];
  proof?: ProofConfig;
}

export interface LoadedFile<T> {
  file: string;
  data: T;
}

export interface LoadError {
  file: string;
  error: string;
  fatal: boolean;
}

export interface AppMap {
  config: AppMapConfig;
  surfaces: LoadedFile<Surface>[];
  features: LoadedFile<Feature>[];
  zones: LoadedFile<Zone>[];
  decisions: LoadedFile<Decision>[];
  control: Control;
  tools: ToolCatalog;
  /** Raw parsed content of every file, for checks that scan all values (credentials). */
  raw: LoadedFile<unknown>[];
  errors: LoadError[];
}

export interface VirtualFS {
  readFile(path: string): Promise<string | null>;
  exists(path: string): Promise<boolean>;
  readDir(path: string): Promise<string[]>;
}
