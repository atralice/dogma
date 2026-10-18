import type { AppMap, Decision } from './types.js';
import { ARC_KINDS, CONTROL_KINDS, DECIDERS, ENVIRONMENTS, MESSAGE_CHANNELS, NODE_KINDS, PREVIOUS_SCHEMA_VERSION, SOURCE_KINDS, QUESTION_TYPES, REQUIREMENT_KINDS, REVERSE_COSTS, SCHEMA_VERSION, TOOL_KINDS, TOOL_MODES, TOOL_STATUSES, TOOL_USERS } from './types.js';
import { DEFAULT_ALWAYS_ASK } from './control.js';
import { isGap, presentFeatures } from './coverage.js';
import { flowFeatures, flowsOf } from './flows.js';
import { MODEL_ID, promptProblems, STEP_ID } from './prompts.js';
import { answerOptions, contradictionErrors, parseDecisionId } from './decisions.js';
import { globMatcher, pathExists, unmappedFiles } from './paths.js';
import { ENV_NAME, findCredentials } from './secrets.js';
import { steWarnings } from './ste.js';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  /** Code files no module or entry points to. Empty when no file list was given. */
  unmapped: string[];
}

export interface ValidateOptions {
  /** Repo-relative paths of every file in the repo. Without it, pointer and drift checks are skipped. */
  files?: readonly string[];
}

// Fields each kind accepts. Anything else is a warning, with a hint for fields that v3 had.
const FIELDS: Record<string, readonly string[]> = {
  surfaces: ['id', 'title', 'what', 'reach', 'entry', 'appears_in', 'audiences', 'owners', 'deprecated'],
  features: ['id', 'surface', 'title', 'what', 'reach', 'entry', 'modules', 'tests', 'appears_in', 'audiences', 'owners', 'deprecated', 'internal'],
  modules: ['id', 'title', 'paths', 'deps', 'reads', 'writes', 'calls', 'owners'],
  nodes: ['id', 'kind', 'title', 'what', 'surface', 'zone', 'roles', 'error', 'entry', 'feature', 'modules', 'picture', 'door', 'arcs', 'states', 'owner', 'channel'],
  states: ['id', 'title', 'error', 'picture', 'arcs'],
  arcs: ['name', 'to', 'control', 'weight', 'kind', 'inputs', 'menu', 'data'],
  door: ['address', 'schedule', 'main', 'single_use', 'action'],
  sources: ['id', 'kind', 'title', 'what', 'owner', 'requirement'],
  zones: ['id', 'title', 'surface', 'what'],
  flows: ['id', 'title', 'what', 'reach', 'steps', 'tests', 'owners', 'deprecated'],
  decisions: ['uid', 'id', 'title', 'question', 'scope', 'assignee', 'answer', 'proposed', 'supersedes', 'follow_up', 'raised_in', 'options', 'refused'],
};
const V3_HINTS: Record<string, string> = {
  status: 'v4 stores no work status: remove it, or set `deprecated: true`',
  kind: 'modules have no kind: remove it',
  zones: 'v5 calls the areas of the code modules: rename zones to modules (D-40)',
  depends_on: 'v4 drops feature dependencies: remove it',
  journey: 'use `reach` for how a user gets there',
  why: 'the map holds no reasons outside decisions: record a decision with who and when',
  subjects: 'use `scope`',
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isDate = (v: unknown) => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(v));
const isText = (v: unknown) => typeof v === 'string' && v.trim() !== '';

export function validate(map: AppMap, options: ValidateOptions = {}): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (file: string, field: string, msg: string) => errors.push(`${file} [${field}]: ${msg}`);
  const warn = (file: string, field: string, msg: string) => warnings.push(`${file} [${field}]: ${msg}`);
  const files = options.files;

  errors.push(...map.errors.map(e => `${e.file}: ${e.error}`));

  const config = map.config;
  if (config.schema_version === 3) {
    err('appmap.yaml', 'schema_version', 'this is a schema v3 map. Migrate it to v5: see "Migrating from v3" in docs/SCHEMA.md');
    return { errors, warnings, unmapped: [] };
  }
  if (config.schema_version === PREVIOUS_SCHEMA_VERSION) {
    // The loader reads a v4 map in v5 words, so the rest of the checks still run and the migration has a full report.
    err('appmap.yaml', 'schema_version', 'this is a schema v4 map. Migrate it to v5: areas of the code are modules now (D-40). See "Migrating from v4" in docs/SCHEMA.md');
  } else if (config.schema_version !== SCHEMA_VERSION) {
    err('appmap.yaml', 'schema_version', `expected ${SCHEMA_VERSION}, got ${config.schema_version ?? 'nothing'}`);
  }
  if (!isText(config.name)) err('appmap.yaml', 'name', 'missing required field');
  if (config.description !== undefined) {
    if (!isText(config.description)) err('appmap.yaml', 'description', 'must be a non-empty string');
    else if (config.description.length > 160) warn('appmap.yaml', 'description', 'longer than 160 characters (should be one sentence)');
  }

  const people = new Set<string>();
  for (const [i, p] of (config.people ?? []).entries()) {
    const field = `people[${i}]`;
    if (!isText(p?.id)) err('appmap.yaml', field, 'missing id');
    else if (people.has(p.id)) err('appmap.yaml', field, `duplicate person "${p.id}"`);
    else people.add(p.id);
    if (!isText(p?.name)) err('appmap.yaml', field, 'missing name');
  }
  /** ids declared in a label list (`apps`, `audiences`). */
  const labelIds = (key: 'apps' | 'audiences') => {
    const ids = new Set<string>();
    for (const [i, l] of (config[key] ?? []).entries()) {
      const field = `${key}[${i}]`;
      if (!isText(l?.id) || !/^[a-z0-9][a-z0-9-]*$/.test(l.id)) err('appmap.yaml', field, 'id must be lowercase letters, digits and dashes');
      else if (ids.has(l.id)) err('appmap.yaml', field, `duplicate id "${l.id}"`);
      else ids.add(l.id);
      if (!isText(l?.title)) err('appmap.yaml', field, 'missing title');
    }
    return ids;
  };
  const appIds = labelIds('apps');
  const audienceIds = labelIds('audiences');
  const checkLabels = (file: string, key: 'appears_in' | 'audiences', value: unknown) => {
    if (value === undefined) return;
    const known = key === 'appears_in' ? appIds : audienceIds;
    const list = key === 'appears_in' ? 'apps' : 'audiences';
    if (!Array.isArray(value)) return err(file, key, `expected a list of ids from ${list} in appmap.yaml`);
    for (const v of value) if (typeof v !== 'string' || !known.has(v)) err(file, key, `unknown ${list === 'apps' ? 'app' : 'audience'} "${String(v)}" (add it to ${list} in appmap.yaml)`);
  };
  const checkPerson = (file: string, field: string, id: unknown, required = true) => {
    if (id === undefined || id === null) {
      if (required) err(file, field, 'missing required field');
    } else if (typeof id !== 'string' || !people.has(id)) {
      err(file, field, `unknown person "${String(id)}" (add them to people in appmap.yaml)`);
    }
  };
  const checkOwners = (file: string, owners: unknown) => {
    if (owners === undefined) return;
    if (!Array.isArray(owners)) return err(file, 'owners', 'expected a list of person ids');
    owners.forEach((o, i) => checkPerson(file, `owners[${i}]`, o));
  };
  const checkFields = (kind: string, file: string, data: object) => {
    for (const key of Object.keys(data)) {
      if (!FIELDS[kind].includes(key)) warn(file, key, `unknown field${V3_HINTS[key] ? `: ${V3_HINTS[key]}` : ''}`);
    }
  };
  const checkSte = (file: string, field: string, text: unknown) => {
    if (typeof text === 'string') for (const w of steWarnings(text)) warn(file, field, w);
  };
  /** `entry` and `tests`: plain repo-relative paths that must exist. */
  const checkPaths = (file: string, field: 'entry' | 'tests', value: unknown, required: boolean) => {
    if (value === undefined || (Array.isArray(value) && value.length === 0)) {
      if (required) err(file, field, 'missing: point to where it starts in the code');
      return;
    }
    if (!Array.isArray(value)) return err(file, field, 'expected a list of paths');
    for (const p of value) {
      if (typeof p !== 'string' || /[*?{}]/.test(p)) err(file, field, `"${String(p)}" must be a plain file or directory path`);
      else if (files && !pathExists(files, p)) err(file, field, `"${p}" does not exist (drift: update or remove the pointer)`);
    }
  };

  /** id → file of the first item with that id; reports missing and duplicate ids. */
  const collectIds = (items: ReadonlyArray<{ file: string; data: { id: string } }>) => {
    const ids = new Map<string, string>();
    for (const { file, data } of items) {
      if (!data.id) err(file, 'id', 'missing required field');
      else if (ids.has(data.id)) err(file, 'id', `duplicate id "${data.id}" (also in ${ids.get(data.id)})`);
      else ids.set(data.id, file);
    }
    return ids;
  };
  const surfaceIds = collectIds(map.surfaces);
  const featureIds = collectIds(map.features);
  const moduleIds = collectIds(map.modules);
  collectIds(map.sources ?? []);
  collectIds(map.zones ?? []);
  const sourceKinds = new Map((map.sources ?? []).map(x => [x.data.id, x.data.kind]));
  const flowIds = collectIds(map.flows);

  /** `surface:x`, `feature:x` or `module:x` that exists; returns an error message or null. */
  const subjectError = (subject: unknown): string | null => {
    const m = typeof subject === 'string' ? subject.match(/^(surface|feature|module):(.+)$/) : null;
    if (!m) return `invalid subject "${String(subject)}", expected surface:<id>, feature:<id> or module:<id>`;
    const ids = m[1] === 'surface' ? surfaceIds : m[1] === 'feature' ? featureIds : moduleIds;
    return ids.has(m[2]) ? null : `unknown ${m[1]} "${m[2]}"`;
  };
  /** A decision scope: a subject, `flow:x` for a flow, or `role:x` for an audience id. Control marks take subjects only. */
  const scopeError = (scope: unknown): string | null => {
    const m = typeof scope === 'string' ? scope.match(/^(flow|role):(.+)$/) : null;
    if (!m) {
      const e = subjectError(scope);
      return e?.startsWith('invalid subject') ? `invalid scope "${String(scope)}", expected surface:<id>, feature:<id>, module:<id>, flow:<id> or role:<id>` : e;
    }
    if (m[1] === 'flow') return flowIds.has(m[2]) ? null : `unknown flow "${m[2]}"`;
    return audienceIds.has(m[2]) ? null : `unknown role "${m[2]}" (a role is an audience id from audiences in appmap.yaml)`;
  };

  for (const { file, data: s } of map.surfaces) {
    checkFields('surfaces', file, s);
    if (!isText(s.title)) err(file, 'title', 'missing required field');
    if (!isText(s.what)) err(file, 'what', 'missing required field');
    if (!s.deprecated && !isText(s.reach)) warn(file, 'reach', 'missing: say how a user gets there');
    checkPaths(file, 'entry', s.entry, false);
    checkLabels(file, 'appears_in', s.appears_in);
    checkLabels(file, 'audiences', s.audiences);
    checkOwners(file, s.owners);
    checkSte(file, 'what', s.what);
    checkSte(file, 'reach', s.reach);
  }

  for (const { file, data: f } of map.features) {
    checkFields('features', file, f);
    if (!isText(f.surface)) err(file, 'surface', 'missing required field');
    else if (!surfaceIds.has(f.surface)) err(file, 'surface', `unknown surface "${f.surface}"`);
    if (!isText(f.title)) err(file, 'title', 'missing required field');
    if (!isText(f.what)) err(file, 'what', 'missing required field');
    if (f.deprecated !== undefined && typeof f.deprecated !== 'boolean') err(file, 'deprecated', 'must be true or false');
    if (f.internal !== undefined && typeof f.internal !== 'boolean') err(file, 'internal', 'must be true or false');
    if (!f.deprecated && !isText(f.reach)) err(file, 'reach', 'missing: say how a user gets there');
    checkPaths(file, 'entry', f.entry, !f.deprecated);
    checkPaths(file, 'tests', f.tests, false);
    if (f.modules !== undefined) {
      if (!Array.isArray(f.modules)) err(file, 'modules', 'expected a list of module ids');
      else for (const z of f.modules) if (!moduleIds.has(z)) err(file, 'modules', `unknown module "${z}"`);
    }
    checkLabels(file, 'appears_in', f.appears_in);
    checkLabels(file, 'audiences', f.audiences);
    checkOwners(file, f.owners);
    checkSte(file, 'what', f.what);
    checkSte(file, 'reach', f.reach);
  }

  for (const { file, data: z } of map.modules) {
    checkFields('modules', file, z);
    if (!isText(z.title)) err(file, 'title', 'missing required field');
    if (!Array.isArray(z.paths) || z.paths.length === 0) err(file, 'paths', 'missing: list the globs this module covers');
    else if (files) {
      for (const g of z.paths) {
        if (!files.some(globMatcher(g))) err(file, 'paths', `"${g}" matches no file (drift: update or remove the pointer)`);
      }
    }
    if (z.deps !== undefined) {
      if (!Array.isArray(z.deps)) err(file, 'deps', 'expected a list of module ids');
      else for (const d of z.deps) if (!moduleIds.has(d)) err(file, 'deps', `unknown module "${d}"`);
    }
    // The technical arcs: a module reads or writes a data source, and calls a third-party service. One arc for each pair.
    for (const [key, want] of [['reads', 'data'], ['writes', 'data'], ['calls', 'service']] as const) {
      const v = (z as unknown as Record<string, unknown>)[key];
      if (v === undefined) continue;
      if (!Array.isArray(v)) { err(file, key, 'expected a list of source ids from .map/sources/'); continue; }
      const seen = new Set<string>();
      for (const id of v) {
        const kind = sourceKinds.get(id);
        if (!kind) err(file, key, `unknown source "${String(id)}" (add it to .map/sources/)`);
        else if (kind !== want && SOURCE_KINDS.includes(kind)) err(file, key, `"${id}" is a ${kind === 'data' ? 'data source' : 'service'}: a module ${want === 'data' ? 'reads and writes data sources' : 'calls services'}`);
        if (seen.has(id)) warn(file, key, `"${id}" is listed twice: one arc for each pair`);
        seen.add(id);
      }
    }
    checkOwners(file, z.owners);
  }

  for (const { file, data: z } of map.zones ?? []) {
    checkFields('zones', file, z);
    if (!isText(z.title)) err(file, 'title', 'missing required field');
    if (!isText(z.surface)) err(file, 'surface', 'missing: a zone is inside one surface');
    else if (!surfaceIds.has(z.surface)) err(file, 'surface', `unknown surface "${z.surface}"`);
    checkSte(file, 'what', z.what);
  }

  for (const { file, data: src } of map.sources ?? []) {
    checkFields('sources', file, src);
    if (!isText(src.title)) err(file, 'title', 'missing required field');
    if (!SOURCE_KINDS.includes(src.kind)) err(file, 'kind', `expected one of: ${SOURCE_KINDS.join(', ')}`);
    if (src.owner !== undefined && src.owner !== 'ours' && src.owner !== 'third-party') err(file, 'owner', 'expected ours or third-party');
    if (src.requirement !== undefined && !(map.requirements ?? []).some(r => r?.id === src.requirement)) err(file, 'requirement', `unknown requirement "${String(src.requirement)}"`);
    checkSte(file, 'what', src.what);
  }

  // The app map (docs/design/APP_MAP.md). Arcs name nodes, so collect every node id first: a node, and `<screen>.<state>`.
  const appNodes = map.nodes ?? [];
  const nodeKinds = new Map<string, string>();
  for (const { file, data: n } of appNodes) {
    if (!isText(n.id)) continue;
    if (n.id.includes('.')) err(file, 'id', 'must not have a dot: a dot joins a screen and its state');
    nodeKinds.set(n.id, n.kind);
    if (Array.isArray(n.states)) for (const st of n.states) if (st && isText(st.id)) nodeKinds.set(`${n.id}.${st.id}`, 'state');
  }
  collectIds(appNodes);
  const zonesById = new Map((map.zones ?? []).map(z => [z.data.id, z.data]));
  /** A list of the arcs on a node or a state. `from` is a node kind: an arc from an action has no name, and only it has side effects. */
  const checkArcs = (file: string, field: string, from: string, arcs: unknown) => {
    if (arcs === undefined) return;
    if (!Array.isArray(arcs)) return err(file, field, 'expected a list of arcs: { name, to, control }');
    arcs.forEach((a: unknown, i: number) => {
      const f = `${field}[${i}]`;
      if (!a || typeof a !== 'object' || Array.isArray(a)) return err(file, f, 'expected { name, to, control }');
      const arc = a as Record<string, unknown>;
      for (const key of Object.keys(arc)) if (!FIELDS.arcs.includes(key)) warn(file, `${f}.${key}`, 'unknown field (quote text that has a comma)');
      if (!isText(arc.to)) err(file, `${f}.to`, 'missing: the node that the arc lands on');
      else if (!nodeKinds.has(arc.to as string)) err(file, `${f}.to`, `unknown node "${arc.to}" (a node id, or <screen>.<state>)`);
      const fromPerson = from !== 'action' && from !== 'third-party';
      if (arc.name !== undefined && !isText(arc.name)) err(file, `${f}.name`, 'expected the text of the control');
      else if (fromPerson && !isText(arc.name)) err(file, `${f}.name`, 'missing: the text of the control that starts the arc');
      if (arc.control !== undefined && !CONTROL_KINDS.includes(arc.control as never)) err(file, `${f}.control`, `expected one of: ${CONTROL_KINDS.join(', ')}`);
      if (arc.weight !== undefined && !(typeof arc.weight === 'number' && arc.weight > 0)) err(file, `${f}.weight`, 'expected a number above 0');
      if (arc.kind !== undefined && !ARC_KINDS.includes(arc.kind as never)) err(file, `${f}.kind`, `expected one of: ${ARC_KINDS.join(', ')}`);
      else if (arc.kind === 'side-effect' && from !== 'action') err(file, `${f}.kind`, 'a side effect leaves from an action');
      if (arc.inputs !== undefined && (!Array.isArray(arc.inputs) || !arc.inputs.every(isText))) err(file, `${f}.inputs`, 'expected a list of input names, with no values');
      if (arc.menu !== undefined && typeof arc.menu !== 'boolean') err(file, `${f}.menu`, 'expected true or false');
      if (arc.data !== undefined && (!arc.data || typeof arc.data !== 'object' || Array.isArray(arc.data))) err(file, `${f}.data`, 'expected a mapping');
    });
  };
  for (const { file, data: n } of appNodes) {
    checkFields('nodes', file, n);
    const kind = n.kind;
    if (!NODE_KINDS.includes(kind)) err(file, 'kind', `expected one of: ${NODE_KINDS.join(', ')}`);
    if (!isText(n.title)) err(file, 'title', 'missing required field');
    if (n.surface !== undefined && !surfaceIds.has(n.surface)) err(file, 'surface', `unknown surface "${String(n.surface)}"`);
    else if (n.surface === undefined && (kind === 'screen' || kind === 'cli')) err(file, 'surface', 'missing: a screen or a CLI is in a surface');
    if (n.zone !== undefined) {
      const z = zonesById.get(n.zone);
      if (!z) err(file, 'zone', `unknown zone "${String(n.zone)}" (add it to .map/zones/)`);
      else if (z.surface !== n.surface) err(file, 'zone', `zone "${n.zone}" is in surface "${z.surface}", not in "${String(n.surface)}"`);
    }
    if (n.roles !== undefined) {
      if (!Array.isArray(n.roles)) err(file, 'roles', 'expected a list of audience ids from appmap.yaml');
      else for (const r of n.roles) if (!audienceIds.has(r)) err(file, 'roles', `unknown role "${String(r)}" (a role is an audience id from audiences in appmap.yaml)`);
    }
    if (n.error !== undefined && typeof n.error !== 'boolean') err(file, 'error', 'expected true or false');
    checkPaths(file, 'entry', n.entry, false);
    if (n.feature !== undefined && !featureIds.has(n.feature)) err(file, 'feature', `unknown feature "${String(n.feature)}"`);
    if (n.modules !== undefined) {
      if (!Array.isArray(n.modules)) err(file, 'modules', 'expected a list of module ids');
      else for (const m of n.modules) if (!moduleIds.has(m)) err(file, 'modules', `unknown module "${m}"`);
    }
    if (n.picture !== undefined && (!isText(n.picture) || (files && !pathExists(files, n.picture)))) err(file, 'picture', `"${String(n.picture)}" does not exist`);
    if (kind === 'third-party' && !isText(n.owner)) err(file, 'owner', 'missing: the company that owns the page');
    if (n.owner !== undefined && kind !== 'third-party') warn(file, 'owner', 'only a third-party page has an owner');
    if (n.channel !== undefined && (kind !== 'message' || !MESSAGE_CHANNELS.includes(n.channel))) err(file, 'channel', `a message has one of: ${MESSAGE_CHANNELS.join(', ')}`);
    checkSte(file, 'what', n.what);

    const d = n.door as unknown;
    if (d !== undefined) {
      if (!d || typeof d !== 'object' || Array.isArray(d)) err(file, 'door', 'expected { address, main, single_use, action } or { schedule }');
      else {
        const door = d as Record<string, unknown>;
        for (const key of Object.keys(door)) if (!FIELDS.door.includes(key)) warn(file, `door.${key}`, 'unknown field');
        const hasAddress = isText(door.address), hasSchedule = isText(door.schedule);
        if (hasAddress === hasSchedule) err(file, 'door', 'a door has an address, or a schedule for a clock door, not both');
        if (hasSchedule && kind !== 'action') err(file, 'door.schedule', 'a clock door opens an action that no person starts');
        for (const key of ['main', 'single_use']) if (door[key] !== undefined && typeof door[key] !== 'boolean') err(file, `door.${key}`, 'expected true or false');
        if (door.action !== undefined && nodeKinds.get(door.action as string) !== 'action') err(file, 'door.action', `"${String(door.action)}" is not an action. door.action names the action that checks the door before the place opens`);
      }
    }
    checkArcs(file, 'arcs', kind, n.arcs);
    if (n.states !== undefined) {
      if (kind !== 'screen') err(file, 'states', 'only a screen has states');
      if (!Array.isArray(n.states)) err(file, 'states', 'expected a list of { id, title }');
      else {
        if (n.states.length && n.error === true) err(file, 'error', 'a screen with states is not an error: its default state is good. Make the error a state');
        const seen = new Set<string>();
        n.states.forEach((st: unknown, i: number) => {
          const f = `states[${i}]`;
          if (!st || typeof st !== 'object' || Array.isArray(st)) return err(file, f, 'expected { id, title }');
          const state = st as Record<string, unknown>;
          if ('door' in state) err(file, `${f}.door`, 'a state has no door: it is reached only by walking');
          for (const key of Object.keys(state)) if (!FIELDS.states.includes(key) && key !== 'door') warn(file, `${f}.${key}`, 'unknown field');
          if (!isText(state.id) || !/^[a-z0-9][a-z0-9-]*$/.test(state.id as string)) err(file, `${f}.id`, 'id must be lowercase letters, digits and dashes');
          else if (seen.has(state.id as string)) err(file, `${f}.id`, `duplicate state "${state.id}"`);
          else seen.add(state.id as string);
          if (!isText(state.title)) err(file, `${f}.title`, 'missing required field');
          if (state.error !== undefined && typeof state.error !== 'boolean') err(file, `${f}.error`, 'expected true or false');
          if (state.picture !== undefined && (!isText(state.picture) || (files && !pathExists(files, state.picture as string)))) err(file, `${f}.picture`, `"${String(state.picture)}" does not exist`);
          checkArcs(file, `${f}.arcs`, 'state', state.arcs);
        });
      }
    }
  }
  if (config.start !== undefined) {
    const n = appNodes.find(x => x.data.id === config.start)?.data;
    if (!n) err('appmap.yaml', 'start', `unknown node "${String(config.start)}"`);
    else if (n.door?.main !== true) err('appmap.yaml', 'start', `"${config.start}" has no main door: the map opens at a main door`);
  }

  const featuresById = new Map(map.features.map(f => [f.data.id, f.data]));
  for (const { file, data: flow } of map.flows) {
    checkFields('flows', file, flow);
    if (!isText(flow.title)) err(file, 'title', 'missing required field');
    if (!isText(flow.what)) err(file, 'what', 'missing required field');
    if (flow.deprecated !== undefined && typeof flow.deprecated !== 'boolean') err(file, 'deprecated', 'expected true or false');
    if (!Array.isArray(flow.steps) || flow.steps.length === 0) {
      err(file, 'steps', 'missing: list the nodes of the flow, in order');
    } else {
      const seen = new Set<string>();
      flow.steps.forEach((step: unknown, i: number) => {
        const field = `steps[${i}]`;
        if (!step || typeof step !== 'object' || Array.isArray(step)) return err(file, field, 'expected { node: <id> }');
        const s = step as Record<string, unknown>;
        for (const key of Object.keys(s)) if (key !== 'node' && key !== 'feature' && key !== 'optional') warn(file, `${field}.${key}`, 'unknown field');
        if (s.optional !== undefined && typeof s.optional !== 'boolean') err(file, `${field}.optional`, 'expected true or false');
        if (isText(s.node)) {
          const id = s.node as string;
          if (!nodeKinds.has(id)) err(file, `${field}.node`, `unknown node "${id}" (a node id, or <screen>.<state>)`);
          const feature = featuresById.get(appNodes.find(n => n.data.id === id.split('.')[0])?.data.feature ?? '');
          if (feature?.deprecated && flow.deprecated !== true) warn(file, `${field}.node`, `the feature of node "${id}" is deprecated: remove the step`);
          if (seen.has(id)) warn(file, `${field}.node`, `node "${id}" is already a step of this flow`);
          seen.add(id);
          return;
        }
        if (!isText(s.feature)) return err(file, `${field}.node`, 'missing: a step names a node of the app map (D-42)');
        // v4 flows list features. In v5 a step names a node (D-42); the loader still reads a v4 flow, for history.
        if (config.schema_version !== PREVIOUS_SCHEMA_VERSION) err(file, `${field}.feature`, 'a step names a node of the app map (D-42): replace the feature with the node of the step');
        const id = s.feature as string;
        const feature = featuresById.get(id);
        if (!feature) err(file, `${field}.feature`, `unknown feature "${id}"`);
        else if (feature.deprecated && flow.deprecated !== true) warn(file, `${field}.feature`, `feature "${id}" is deprecated: remove the step`);
        if (seen.has(id)) warn(file, `${field}.feature`, `feature "${id}" is already a step of this flow`);
        seen.add(id);
      });
    }
    checkPaths(file, 'tests', flow.tests, false);
    checkOwners(file, flow.owners);
    checkSte(file, 'what', flow.what);
    checkSte(file, 'reach', flow.reach);
  }

  // Each present feature is a step of a flow, or is internal (D-172-2). A map with no present flow has no flow view
  // yet, so the check starts with its first flow (D-148-1).
  const flows = flowsOf(map);
  if (flows.length) {
    const inFlow = new Set(flows.flatMap(flow => flowFeatures(map, flow).map(s => s.feature.id)));
    const files = new Map(map.features.map(f => [f.data.id, f.file]));
    for (const f of presentFeatures(map)) {
      if (f.internal !== true && !inFlow.has(f.id)) err(files.get(f.id)!, 'internal', 'the feature is in no flow: make a node of it a step of a flow, or set `internal: true`');
    }
  }

  const control = map.control;
  // Only the global owner confirms app-wide decisions: the stakeholder, or the developer when there is none.
  const globalOwner = control.stakeholder ?? control.developer;
  const decisionsByUid = new Map<string, Decision>();
  const displayIds = new Map<string, string>();
  for (const { file, data: d } of map.decisions) {
    if (!isText(d.uid) || !UUID.test(d.uid)) err(file, 'uid', 'missing, or not a UUID');
    else if (decisionsByUid.has(d.uid)) err(file, 'uid', `duplicate uid "${d.uid}"`);
    else decisionsByUid.set(d.uid, d);
    if (!parseDecisionId(d.id)) err(file, 'id', 'missing, or not like D-12, D-43-1 (ticket 43) or D-ENG-123-1 (tracker key ENG-123)');
    else if (displayIds.has(d.id)) err(file, 'id', `duplicate id "${d.id}" (also in ${displayIds.get(d.id)}); renumber one, its uid keeps links working`);
    else displayIds.set(d.id, file);
  }
  const replacedBy = new Map<string, string>();
  const isAgent = (id: unknown) => config.people?.some(p => p.id === id && p.agent === true) ?? false;
  const checkValue = (file: string, field: string, d: Decision, value: unknown) => {
    const options = answerOptions(d);
    if (options.length && !options.some(o => String(o.value) === String(value))) {
      err(file, field, `"${String(value)}" is not an answer to this question (expected one of: ${options.map(o => o.value).join(', ')})`);
    }
  };
  for (const { file, data: d } of map.decisions) {
    checkFields('decisions', file, d);
    if (!isText(d.title)) err(file, 'title', 'missing required field');
    const q = d.question;
    if (!q || typeof q !== 'object') err(file, 'question', 'missing: a decision is a question (type, instructions, criteria)');
    else {
      if (!QUESTION_TYPES.includes(q.type)) err(file, 'question.type', `expected one of: ${QUESTION_TYPES.join(', ')}`);
      if (!isText(q.instructions)) err(file, 'question.instructions', 'missing required field');
      if (q.type === 'choice' && (!q.criteria || typeof q.criteria !== 'object' || Array.isArray(q.criteria) || Object.keys(q.criteria).length < 2)) {
        err(file, 'question.criteria', 'a choice needs at least two options: option id → description');
      }
      if (q.type === 'score' && (!Array.isArray(q.criteria) || q.criteria.length < 2)) err(file, 'question.criteria', 'a score needs at least two levels, lowest first');
      if (q.type === 'noul' && q.criteria !== undefined && typeof q.criteria !== 'string') err(file, 'question.criteria', 'for a yes/no question, criteria is optional text');
      checkSte(file, 'question.instructions', q.instructions);
    }
    if (d.scope === 'global') {
      if (globalOwner && d.answer && d.answer.by !== globalOwner && d.answer.by !== 'jev') err(file, 'answer.by', `only the global owner (${globalOwner}) answers global decisions`);
    } else {
      const e = d.scope === undefined ? 'missing required field' : scopeError(d.scope);
      if (e) err(file, 'scope', e === 'missing required field' ? e : `${e} (or use "global")`);
    }
    checkPerson(file, 'assignee', d.assignee, false);
    if (d.answer !== undefined) {
      const a = d.answer;
      if (a.by === 'jev') {
        // Jev-ready: a Jev answer may carry its distribution. Nothing calls Jev yet.
      } else if (isAgent(a.by)) err(file, 'answer.by', `${a.by} is an agent: an agent can only propose an answer (proposed), never give one`);
      else checkPerson(file, 'answer.by', a.by);
      if (!isDate(a.at)) err(file, 'answer.at', 'missing or not a YYYY-MM-DD date');
      checkValue(file, 'answer.value', d, a.value);
      checkPerson(file, 'answer.recorded_by', a.recorded_by, false);
      if (a.said !== undefined && (!isText(a.said?.lang) || !isText(a.said?.text))) err(file, 'answer.said', 'needs lang and text');
      if (a.why !== undefined && !isText(a.why)) err(file, 'answer.why', 'must be text, or leave it out');
      checkSte(file, 'answer.why', a.why);
    }
    if (d.proposed !== undefined) {
      checkPerson(file, 'proposed.by', d.proposed.by);
      if (!isDate(d.proposed.at)) err(file, 'proposed.at', 'missing or not a YYYY-MM-DD date');
      checkValue(file, 'proposed.value', d, d.proposed.value);
    }
    if (d.follow_up !== undefined) {
      if (!isText(d.follow_up) || !/^https?:\/\/\S+$/.test(d.follow_up)) err(file, 'follow_up', 'must be the URL of the ticket for the code change');
      else if (!d.answer) warn(file, 'follow_up', 'an open question has no code change to follow up yet');
    }
    // Decision card (spec 6c): each option with gain, cost, when to pick it, an example and the cost to reverse.
    if (d.options !== undefined) {
      if (!d.options || typeof d.options !== 'object' || Array.isArray(d.options)) err(file, 'options', 'expected option value → { gain, cost, when, example, reverse }');
      else {
        const values = answerOptions(d).map(o => String(o.value));
        for (const [value, card] of Object.entries(d.options)) {
          const field = `options.${value}`;
          if (values.length && !values.includes(value)) err(file, field, `"${value}" is not an option of this question (expected one of: ${values.join(', ')})`);
          if (!card || typeof card !== 'object') { err(file, field, 'expected { gain, cost, when, example, reverse }'); continue; }
          for (const key of ['gain', 'cost', 'when', 'example'] as const) {
            if (!isText(card[key])) err(file, `${field}.${key}`, 'missing required field');
            else checkSte(file, `${field}.${key}`, card[key]);
          }
          // A comma in a YAML flow mapping ({ why: a, b }) splits the text into a new key: report it.
          for (const key of Object.keys(card)) if (!['gain', 'cost', 'when', 'example', 'reverse'].includes(key)) warn(file, `${field}.${key}`, 'unknown field (quote text that has a comma)');
          for (const key of Object.keys(card.reverse ?? {})) if (key !== 'cost' && key !== 'why') warn(file, `${field}.reverse.${key}`, 'unknown field (quote text that has a comma)');
          if (!REVERSE_COSTS.includes(card.reverse?.cost)) err(file, `${field}.reverse.cost`, `expected one of: ${REVERSE_COSTS.join(', ')}`);
          if (!isText(card.reverse?.why)) err(file, `${field}.reverse.why`, 'missing: one line on why');
        }
        for (const v of values) if (!(v in d.options)) warn(file, 'options', `no card for option "${v}": give every option, also the ones not proposed`);
      }
    } else if (d.proposed && isAgent(d.proposed.by) && !d.answer) {
      warn(file, 'options', 'an agent proposal has no decision card: add options with gain, cost, when, example and reverse for each option');
    }
    if (d.refused !== undefined) {
      if (!Array.isArray(d.refused)) err(file, 'refused', 'expected a list of { value, why, by, at }');
      else d.refused.forEach((r, i) => {
        const field = `refused[${i}]`;
        checkValue(file, `${field}.value`, d, r?.value);
        if (d.answer && String(d.answer.value) === String(r?.value)) err(file, `${field}.value`, 'the answer cannot be a refused option');
        if (!isText(r?.why)) err(file, `${field}.why`, 'missing: the reason the person gave');
        if (isAgent(r?.by)) err(file, `${field}.by`, `${r.by} is an agent: only a person refuses an option`);
        else checkPerson(file, `${field}.by`, r?.by);
        checkPerson(file, `${field}.recorded_by`, r?.recorded_by, false);
        if (!isDate(r?.at)) err(file, `${field}.at`, 'missing or not a YYYY-MM-DD date');
      });
    }
    const ticket = parseDecisionId(d.id)?.ticket;
    if (d.raised_in !== undefined) {
      if (!isText(d.raised_in) || !/^https?:\/\/\S+$/.test(d.raised_in)) err(file, 'raised_in', 'must be the URL of the ticket that raised the decision');
    } else if (ticket) warn(file, 'raised_in', `missing: ${d.id} was raised in ticket ${ticket}; add the URL of the ticket`);
    if (d.supersedes !== undefined) {
      const prev = decisionsByUid.get(d.supersedes);
      if (d.supersedes === d.uid) err(file, 'supersedes', 'a decision cannot replace itself');
      else if (!prev) err(file, 'supersedes', `unknown decision uid "${d.supersedes}"`);
      else if (replacedBy.has(d.supersedes)) err(file, 'supersedes', `${prev.id} is already replaced by ${decisionsByUid.get(replacedBy.get(d.supersedes)!)?.id} (a chain cannot fork)`);
      else {
        replacedBy.set(d.supersedes, d.uid);
        const before = prev.answer?.at, after = d.answer?.at;
        if (isDate(before) && isDate(after) && after! < before!) err(file, 'answer.at', `is before the answer it replaces (${prev.id}, ${before})`);
      }
    }
  }
  for (const start of replacedBy.keys()) {
    const seen = new Set<string>();
    for (let id: string | undefined = start; id; id = replacedBy.get(id)) {
      if (seen.has(id)) {
        errors.push(`decisions: the supersedes links loop through ${decisionsByUid.get(start)?.id ?? start}`);
        break;
      }
      seen.add(id);
    }
  }
  errors.push(...contradictionErrors(map));

  if (!control.developer && !control.critical?.length && !control.always_ask?.length) {
    warnings.push('control.yaml: no control recorded yet. Run the first round of control (onboarding step 4)');
  } else {
    checkPerson('control.yaml', 'developer', control.developer);
    checkPerson('control.yaml', 'stakeholder', control.stakeholder, false);
  }
  /** Owners of an existing `surface:x`, `feature:x` or `module:x`. */
  const ownersOf = (subject: string): unknown => {
    const [kind, id] = subject.split(':', 2);
    const items = kind === 'surface' ? map.surfaces : kind === 'feature' ? map.features : map.modules;
    return items.find(i => i.data.id === id)?.data.owners;
  };
  const marked = new Set<string>();
  for (const [i, m] of (control.critical ?? []).entries()) {
    const field = `critical[${i}]`;
    const e = subjectError(m?.subject);
    if (e) err('control.yaml', field, e);
    else if (marked.has(m.subject)) err('control.yaml', field, `"${m.subject}" is marked twice`);
    else {
      marked.add(m.subject);
      // No owner is normal, except in a critical area: the spec lists it as a risk.
      const owners = ownersOf(m.subject);
      if (!Array.isArray(owners) || owners.length === 0) warn('control.yaml', field, `"${m.subject}" is critical but has no owner yet`);
      if (isGap(map, m.subject)) warn('control.yaml', field, `"${m.subject}" is critical but has no e2e tests (list them in the tests of a feature, or of a flow it is a step of)`);
    }
    if (!DECIDERS.includes(m?.decides)) err('control.yaml', `${field}.decides`, `expected one of: ${DECIDERS.join(', ')}`);
    if (m?.decides === 'stakeholder' && !control.stakeholder) err('control.yaml', `${field}.decides`, 'no stakeholder recorded in control.yaml');
    checkPerson('control.yaml', `${field}.by`, m?.by);
    checkPerson('control.yaml', `${field}.recorded_by`, m?.recorded_by, false);
    if (!isDate(m?.at)) err('control.yaml', `${field}.at`, 'missing or not a YYYY-MM-DD date');
  }
  const askIds = new Set<string>(DEFAULT_ALWAYS_ASK.map(a => a.id));
  for (const [i, a] of (control.always_ask ?? []).entries()) {
    const field = `always_ask[${i}]`;
    if (!isText(a?.id)) err('control.yaml', field, 'missing id');
    else if (DEFAULT_ALWAYS_ASK.some(d => d.id === a.id)) err('control.yaml', field, `"${a.id}" is a built-in item; it is always on and can't be changed`);
    else if (askIds.has(a.id)) err('control.yaml', field, `duplicate id "${a.id}"`);
    else askIds.add(a.id);
    if (!isText(a?.text)) err('control.yaml', `${field}.text`, 'missing required field');
    checkPerson('control.yaml', `${field}.by`, a?.by);
    checkPerson('control.yaml', `${field}.recorded_by`, a?.recorded_by, false);
    if (!isDate(a?.at)) err('control.yaml', `${field}.at`, 'missing or not a YYYY-MM-DD date');
    checkSte('control.yaml', `${field}.text`, a?.text);
  }

  const toolIds = new Set<string>();
  for (const [i, t] of (map.tools.tools ?? []).entries()) {
    const field = `tools[${i}]`;
    if (!isText(t?.id)) err('tools.yaml', field, 'missing id');
    else if (toolIds.has(t.id)) err('tools.yaml', field, `duplicate id "${t.id}"`);
    else toolIds.add(t.id);
    for (const key of ['name', 'reaches', 'how'] as const) if (!isText(t?.[key])) err('tools.yaml', `${field}.${key}`, 'missing required field');
    const enums = [['kind', TOOL_KINDS], ['mode', TOOL_MODES], ['who', TOOL_USERS], ['status', TOOL_STATUSES]] as const;
    for (const [key, values] of enums) {
      if (!(values as readonly unknown[]).includes(t?.[key])) err('tools.yaml', `${field}.${key}`, `expected one of: ${values.join(', ')}`);
    }
    if (t?.env !== undefined) {
      if (!Array.isArray(t.env)) err('tools.yaml', `${field}.env`, 'expected a list of variable names');
      else for (const v of t.env) if (typeof v !== 'string' || !ENV_NAME.test(v)) err('tools.yaml', `${field}.env`, `"${String(v)}" is not a variable name (names only, never values)`);
    }
    if (t?.requires !== undefined) {
      if (!Array.isArray(t.requires)) err('tools.yaml', `${field}.requires`, 'expected a list of command names');
      else for (const c of t.requires) if (typeof c !== 'string' || !/^[A-Za-z0-9._-]+$/.test(c)) err('tools.yaml', `${field}.requires`, `"${String(c)}" is not a command name`);
    }
    checkPerson('tools.yaml', `${field}.granted_by`, t?.granted_by, false);
    if (t?.granted_at !== undefined && !isDate(t.granted_at)) err('tools.yaml', `${field}.granted_at`, 'not a YYYY-MM-DD date');
  }
  const proof = map.tools.proof;
  if (proof?.tests !== undefined && !(isText(proof.tests) || (Array.isArray(proof.tests) && proof.tests.every(isText)))) {
    err('tools.yaml', 'proof.tests', 'expected a command, or a list of commands');
  }
  for (const key of ['preview', 'screenshots'] as const) {
    if (proof?.[key] !== undefined && !toolIds.has(proof[key]!)) err('tools.yaml', `proof.${key}`, `unknown tool "${proof[key]}"`);
  }

  // Environment requirements (spec 5e): names and descriptions only, never values, examples or partial values.
  const reqIds = new Set<string>();
  const REQ_FIELDS = ['id', 'kind', 'name', 'description', 'required', 'get', 'check', 'owner', 'tool', 'environments', 'secret', 'engine', 'version', 'install'];
  for (const [i, r] of (map.requirements ?? []).entries()) {
    const f = 'requirements.yaml', field = `requirements[${i}]`;
    if (!r || typeof r !== 'object') { err(f, field, 'expected a requirement'); continue; }
    for (const key of Object.keys(r)) if (!REQ_FIELDS.includes(key)) warn(f, `${field}.${key}`, 'unknown field');
    if (!isText(r.id) || !/^[a-z0-9][a-z0-9-]*$/.test(r.id)) err(f, `${field}.id`, 'id must be lowercase letters, digits and dashes');
    else if (reqIds.has(r.id)) err(f, `${field}.id`, `duplicate id "${r.id}"`);
    else reqIds.add(r.id);
    if (!REQUIREMENT_KINDS.includes(r.kind)) err(f, `${field}.kind`, `expected one of: ${REQUIREMENT_KINDS.join(', ')}`);
    for (const key of ['name', 'description', 'get'] as const) if (!isText(r[key])) err(f, `${field}.${key}`, 'missing required field');
    if (typeof r.required !== 'boolean') err(f, `${field}.required`, 'expected true (required) or false (optional)');
    if (r.kind === 'env') {
      if (isText(r.name) && !ENV_NAME.test(r.name)) err(f, `${field}.name`, `"${r.name}" is not a variable name (names only, never values)`);
      if (typeof r.secret !== 'boolean') err(f, `${field}.secret`, 'say if the value is a secret: true or false');
      if (!Array.isArray(r.environments) || r.environments.length === 0) err(f, `${field}.environments`, `list where it is used: ${ENVIRONMENTS.join(', ')}`);
      else for (const e of r.environments) if (!ENVIRONMENTS.includes(e)) err(f, `${field}.environments`, `"${String(e)}" is not one of: ${ENVIRONMENTS.join(', ')}`);
    } else if (r.secret !== undefined || r.environments !== undefined) warn(f, field, 'secret and environments are for env variables');
    if (r.kind === 'cli') {
      if (!isText(r.install)) err(f, `${field}.install`, 'missing: the install command');
      if (!isText(r.check)) err(f, `${field}.check`, 'missing: the command that checks it, e.g. `node --version`');
    }
    if (r.kind === 'database' && !isText(r.engine)) err(f, `${field}.engine`, 'missing: the engine, e.g. Postgres');
    checkPerson(f, `${field}.owner`, r.owner, false);
    if (r.tool !== undefined && !toolIds.has(r.tool)) err(f, `${field}.tool`, `unknown tool "${r.tool}"`);
    // A hint at a secret value ("starts with sk_") is a partial value.
    if (r.secret) {
      for (const key of ['description', 'get'] as const) {
        if (typeof r[key] === 'string' && /\b(starts|begins|ends) with\b|\bprefix(ed)?\b|\blooks like\b/i.test(r[key])) err(f, `${field}.${key}`, 'describes the value of a secret. Record names and where to get them only, never values or parts of them');
      }
    }
    checkSte(f, `${field}.description`, r.description);
  }

  // Prompt templates (D-145-5): a known name, its required placeholders, and no unknown ones (D-149-3).
  for (const [name, text] of Object.entries(map.prompts ?? {})) {
    const file = `prompts/${name}.md`;
    for (const [field, msg] of promptProblems(name, text)) err(file, field, msg);
    for (const c of findCredentials(text)) err(file, 'text', `looks like ${c.kind}. Record environment variable names only, never values`);
  }

  // The agent workflow (D-107-1): steps in order, each with an id, and a model and after-steps when it has them.
  if (map.workflow) {
    const file = 'workflow.yaml';
    const steps = map.workflow.steps;
    for (const key of Object.keys(map.workflow)) if (key !== 'steps') warn(file, key, 'unknown field');
    if (!Array.isArray(steps) || steps.length === 0) err(file, 'steps', 'missing: list the steps, in order, such as plan, build and review');
    else {
      const seen = new Set<string>();
      steps.forEach((s: any, i: number) => {
        const field = `steps[${i}]`;
        if (!s || typeof s !== 'object') return err(file, field, 'expected { id, model?, run? }');
        if (typeof s.id !== 'string' || !STEP_ID.test(s.id)) err(file, `${field}.id`, 'expected a short id in lower case, such as plan');
        else if (seen.has(s.id)) err(file, `${field}.id`, `duplicate step "${s.id}"`);
        else seen.add(s.id);
        if (s.model !== undefined && (typeof s.model !== 'string' || !MODEL_ID.test(s.model))) err(file, `${field}.model`, 'expected a model id, as the harness names it');
        if (s.run !== undefined && (!Array.isArray(s.run) || s.run.some((r: unknown) => typeof r !== 'string' || !r.trim()))) err(file, `${field}.run`, 'expected a list of the passes to run');
        for (const key of Object.keys(s)) if (!['id', 'model', 'run'].includes(key)) warn(file, `${field}.${key}`, 'unknown field');
      });
    }
  }

  for (const { file, data } of map.raw) {
    for (const c of findCredentials(data)) {
      err(file, c.path || 'value', `looks like ${c.kind}. Record environment variable names only, never values`);
    }
  }

  return { errors, warnings, unmapped: files ? unmappedFiles(map, files) : [] };
}
