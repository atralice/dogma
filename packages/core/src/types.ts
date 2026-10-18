// Schema v5. See docs/SCHEMA.md. v5 renames the areas of the code from zones to modules (D-40).
// The map is a code index: parts (surfaces, features) and modules help agents find code.
// Control records who decides what. The tool catalog lists what agents can reach, by name only.

export const SCHEMA_VERSION = 5;
/** The schema before modules (D-40). `loadMap` still reads it, so old commits and base maps load; `validate` asks to migrate. */
export const PREVIOUS_SCHEMA_VERSION = 4;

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
  /** The node with a main door where the app map opens. Default: the first main door by title. */
  start?: string;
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
  modules?: string[];
  /** Repo-relative e2e test files that check this feature. Each must exist. */
  tests?: string[];
  /** App ids. Defaults to the surface's. */
  appears_in?: string[];
  /** Audience ids. Defaults to the surface's. */
  audiences?: string[];
  owners?: string[];
  deprecated?: boolean;
  /** `true` for a feature that is not a step of a user flow, such as a database (D-172-2). */
  internal?: boolean;
}

/** An area of the code. */
export interface Module {
  id: string;
  title: string;
  /** Repo-relative globs. Each must match at least one file. */
  paths: string[];
  /** Modules this module uses: the technical arc "uses". */
  deps?: string[];
  /** Data sources (`.map/sources/`, kind data) that this module reads. */
  reads?: string[];
  /** Data sources that this module writes. */
  writes?: string[];
  /** Third-party services (`.map/sources/`, kind service) that this module calls. */
  calls?: string[];
  owners?: string[];
}

/** One step of a flow: a node of the app map (D-42), or `<screen>.<state>`. */
export interface FlowStep {
  node?: string;
  /** Schema v4 only: v4 flows list features. `validate` asks for a node in v5. */
  feature?: string;
  /** A user can skip this step and still reach the goal. */
  optional?: boolean;
}

// The app map (docs/design/APP_MAP.md): places (nodes) and the ways between them (arcs). A person enters by a door.

/** screen: a page with an address. message: an email, chat message, push or SMS that leads back in. third-party: a page that another company owns. cli: a terminal surface. action: all that runs when a control is used. */
export type NodeKind = 'screen' | 'message' | 'third-party' | 'cli' | 'action';
export const NODE_KINDS: readonly NodeKind[] = ['screen', 'message', 'third-party', 'cli', 'action'];

/** The component that holds an arc, by how prominent it is. Its weight sets the width of the arc. */
export type ControlKind = 'cta' | 'button' | 'row' | 'plain' | 'strong-link' | 'link' | 'faint-link';
export const CONTROL_WEIGHTS: Readonly<Record<ControlKind, number>> = {
  cta: 10,
  button: 6,
  row: 5,
  plain: 4,
  'strong-link': 3,
  link: 2,
  'faint-link': 1.5,
};
export const CONTROL_KINDS = Object.keys(CONTROL_WEIGHTS) as ControlKind[];

/** move: the user goes to the node. side-effect: something happens at the node, and the user does not go there. */
export type ArcKind = 'move' | 'side-effect';
export const ARC_KINDS: readonly ArcKind[] = ['move', 'side-effect'];

export type MessageChannel = 'email' | 'slack' | 'push' | 'sms' | 'github' | 'other';
export const MESSAGE_CHANNELS: readonly MessageChannel[] = ['email', 'slack', 'push', 'sms', 'github', 'other'];

/** A way from one node to another. It sits on the node it leaves from, because the control is on that node. */
export interface Arc {
  /** The text of the control. Needed on an arc that a person starts; an arc from an action can have none. */
  name?: string;
  /** A node id, or `<screen>.<state>`. A screen alone lands on its default state. */
  to: string;
  /** The component that holds the arc. No control: the system starts the arc. */
  control?: ControlKind;
  /** A weight that is not on the scale of `control`. */
  weight?: number;
  /** Default: move. A side effect leaves from an action only. */
  kind?: ArcKind;
  /** What the arc needs, with no values: the fields of a form. */
  inputs?: string[];
  /** Set by hand on a menu component: the map hides menu arcs most of the time. */
  menu?: boolean;
  /** Open space for facts that come later, such as how often people use the arc. */
  data?: Record<string, unknown>;
}

/** An arc from outside the map: the way in to a node with no arc inside the app. */
export interface Door {
  /** The URL that opens the node. For a CLI, the command. A `:id` in it is data that the door needs. */
  address?: string;
  /** A clock door: time opens it. Actions only. */
  schedule?: string;
  /** An entry that the product wants. */
  main?: boolean;
  single_use?: boolean;
  /** The dot of the door: the action that checks the lock and fetches the data, and where a failed check goes. */
  action?: string;
}

/** One condition of a screen other than its default: a step, a variant by data, or an error. It has no door and no address. */
export interface NodeState {
  /** Unique in its screen. Its node id is `<screen>.<state>`. */
  id: string;
  title: string;
  error?: boolean;
  picture?: string;
  arcs?: Arc[];
}

/** A place where a person sees something, or where something happens. `.map/nodes/<id>.yaml`. */
export interface AppNode {
  id: string;
  kind: NodeKind;
  title: string;
  what?: string;
  surface?: string;
  /** The area of the app map it is in (`.map/zones/`), or none. */
  zone?: string;
  /** Audience ids: the users that have this node. None: everyone has it. Doors and arcs read their lock from it. */
  roles?: string[];
  /** A node that shows a failure. A screen with states is never an error: its default state is good. */
  error?: boolean;
  /** The code that builds it. Each path must exist. */
  entry?: string[];
  /** Its feature: control, decisions and e2e coverage come from it. */
  feature?: string;
  /** The modules that build it, or that it runs through. Default: the feature's. */
  modules?: string[];
  /** A screenshot, repo-relative. */
  picture?: string;
  door?: Door;
  arcs?: Arc[];
  /** Screens only. The screen itself is the default state. */
  states?: NodeState[];
  /** third-party: the company that owns the page. */
  owner?: string;
  /** message: how it is sent. */
  channel?: MessageChannel;
}

/** A technical node that is not code: where data lives, or a service of another company. `.map/sources/<id>.yaml`. */
export interface Source {
  id: string;
  /** data: a module reads or writes it. service: a module calls it. */
  kind: 'data' | 'service';
  title: string;
  what?: string;
  /** Default: data is ours, a service is a third party's. */
  owner?: 'ours' | 'third-party';
  /** The item in requirements.yaml. */
  requirement?: string;
}
export const SOURCE_KINDS = ['data', 'service'] as const;

/** An area of the app map: a named group of nodes about one subject, inside one surface. `.map/zones/<id>.yaml`. */
export interface Zone {
  id: string;
  title: string;
  surface: string;
  what?: string;
}

/** An ordered path a user follows to a goal. It groups features and can cross surfaces. */
export interface Flow {
  id: string;
  title: string;
  what: string;
  /** How a user starts the flow, in plain words. */
  reach?: string;
  /** Features in the order a user meets them. */
  steps: FlowStep[];
  /** Repo-relative e2e test files that walk the flow. They check each feature in it (D-25). Each must exist. */
  tests?: string[];
  owners?: string[];
  /** Being phased out. Hidden from views, kept for agents. */
  deprecated?: boolean;
}

/**
 * `global`, or `surface:<id>`, `feature:<id>`, `module:<id>`, `flow:<id>`, or `role:<id>`.
 * A role is an audience id from `audiences` in appmap.yaml.
 */
export type DecisionScope = string;

/**
 * A decision is a question with an answer, in the same shape as a TypeSafe Jev question, so a person
 * or (later) Jev can answer it. `noul`: yes or no. `choice`: one of named options. `score`: a level.
 */
export type QuestionType = 'noul' | 'choice' | 'score';
export const QUESTION_TYPES: readonly QuestionType[] = ['noul', 'choice', 'score'];

export interface Question {
  type: QuestionType;
  /** The question, complete enough to answer on its own. */
  instructions: string;
  /** noul: optional text. choice: option id → description. score: ordered levels, lowest first. */
  criteria?: string | Record<string, string> | string[];
}

/** `yes`/`no` for noul, an option id for choice, a 1-based level for score. */
export type AnswerValue = string | number;

export interface Answer {
  value: AnswerValue;
  /** A person id, or `jev`. Never an agent: agents only propose. */
  by: string;
  /** YYYY-MM-DD. */
  at: string;
  /** The reason the person gave. */
  why?: string;
  /** The person's own words, in their language. */
  said?: { lang: string; text: string };
  /** Person id of who wrote it down, when that is not `by`. */
  recorded_by?: string;
  /** Jev answers: the distribution over answers, and how peaked it is. */
  probabilities?: Record<string, number>;
  confidence?: number;
}

/** A suggested answer, usually from an agent. It is never the answer. */
export interface Proposal {
  value: AnswerValue;
  by: string;
  at: string;
  why?: string;
}

/** How hard it is to undo an option once it is in the code. */
export type ReverseCost = 'easy' | 'some-work' | 'hard';
export const REVERSE_COSTS: readonly ReverseCost[] = ['easy', 'some-work', 'hard'];

/**
 * One option of a decision card (spec 6c): its tradeoffs, so a person can pick without reading code.
 * The tradeoffs explain the option. They are never the reason for a behavior: only the answer is.
 */
export interface OptionCard {
  /** What you get. */
  gain: string;
  /** What you give up. */
  cost: string;
  /** The situation where this option is right. */
  when: string;
  /** What it looks like in this app, in plain words. */
  example: string;
  reverse: { cost: ReverseCost; why: string };
}

/** An option that a person refused, with their reason, so agents do not propose it again. */
export interface Refusal {
  value: AnswerValue;
  /** The reason the person gave. */
  why: string;
  by: string;
  at: string;
  recorded_by?: string;
}

/** A question about the product, its answer, and its place in the log. */
export interface Decision {
  /** Stable internal id (a UUID). Links use it, so `id` can be renumbered. */
  uid: string;
  /** The id people use: `D-12`, or `D-{ticket}-{n}` for a decision raised during a ticket (`D-43-1`, `D-ENG-123-1`). */
  id: string;
  /** A short name. */
  title: string;
  question: Question;
  scope: DecisionScope;
  /** Person id of who must answer. Default: whoever decides the scope in control.yaml. */
  assignee?: string;
  /** Absent while the question is open. */
  answer?: Answer;
  proposed?: Proposal;
  /** The `uid` of the decision this one replaces. Each decision replaces at most one, and is replaced at most once. */
  supersedes?: string;
  /**
   * The ticket (a GitHub issue, or the client's tracker) for the code change this answer needs. Only a link:
   * whether the code follows the answer comes from the ticket being open or closed, never from the map.
   */
  follow_up?: string;
  /** Decision card: the tradeoffs of each option, keyed by option value. Agents add it when they propose. */
  options?: Record<string, OptionCard>;
  /** Options a person refused, with the reason. */
  refused?: Refusal[];
  /** The URL of the ticket that raised the decision. A `D-{ticket}-{n}` id names that ticket. */
  raised_in?: string;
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
  /** `surface:<id>`, `feature:<id>` or `module:<id>`. */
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

/**
 * Environment requirements (spec 5e): what a working setup needs. Names and descriptions only, never values,
 * examples of values, or partial values. `.map/requirements.yaml`.
 */
export type RequirementKind = 'env' | 'database' | 'cli' | 'service';
export const REQUIREMENT_KINDS: readonly RequirementKind[] = ['env', 'database', 'cli', 'service'];
export type Environment = 'local' | 'preview' | 'production';
export const ENVIRONMENTS: readonly Environment[] = ['local', 'preview', 'production'];

export interface Requirement {
  id: string;
  kind: RequirementKind;
  /** The variable name (env), the database, the command (cli), or the service. */
  name: string;
  description: string;
  /** False for an optional item. */
  required: boolean;
  /** Where to get it, or how to set it up: "Stripe dashboard, test keys", a seed or a migration command. */
  get: string;
  /** A command that checks it. It never prints a value. */
  check?: string;
  /** Person id of who to ask. */
  owner?: string;
  /** Tool id in tools.yaml, when the catalog has an entry for it. */
  tool?: string;
  /** env: where it is used. */
  environments?: Environment[];
  /** env: the value is a secret. */
  secret?: boolean;
  /** database: engine, e.g. Postgres. */
  engine?: string;
  /** database: engine version. cli: minimum version. */
  version?: string;
  /** cli: the install command. */
  install?: string;
}

export interface RequirementList {
  requirements?: Requirement[];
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
  modules: LoadedFile<Module>[];
  flows: LoadedFile<Flow>[];
  decisions: LoadedFile<Decision>[];
  /** The app map. Empty when the map has none. */
  nodes?: LoadedFile<AppNode>[];
  sources?: LoadedFile<Source>[];
  /** Areas of the app map (D-40). */
  zones?: LoadedFile<Zone>[];
  control: Control;
  tools: ToolCatalog;
  /** Environment requirements. Empty when there is no requirements.yaml. */
  requirements?: Requirement[];
  /** The steps of the agent workflow, with a model for each (D-107-1). None when there is no workflow.yaml. */
  workflow?: Workflow;
  /** The repo's own prompt templates, by file name without `.md` (D-145-5). AppMap's defaults fill the rest. */
  prompts?: Record<string, string>;
  /** Raw parsed content of every file, for checks that scan all values (credentials). */
  raw: LoadedFile<unknown>[];
  errors: LoadError[];
}

/** One step of the agent workflow: plan, build, review, or after-steps (#107). */
export interface WorkflowStep {
  id: string;
  /** The model that runs the step, as the harness names it. None: the agent keeps its model. */
  model?: string;
  /** After-steps: the names of the passes the agent runs, such as a cleanup pass. */
  run?: string[];
}

/** `.map/workflow.yaml` (D-107-1). */
export interface Workflow {
  steps?: WorkflowStep[];
}

export interface VirtualFS {
  readFile(path: string): Promise<string | null>;
  exists(path: string): Promise<boolean>;
  readDir(path: string): Promise<string[]>;
}
