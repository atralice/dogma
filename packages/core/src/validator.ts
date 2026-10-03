import type { AppMap } from './types.js';
import { DECIDERS, SCHEMA_VERSION, TOOL_KINDS, TOOL_MODES, TOOL_STATUSES, TOOL_USERS } from './types.js';
import { DEFAULT_ALWAYS_ASK } from './control.js';
import { globMatcher, pathExists, unmappedFiles } from './paths.js';
import { ENV_NAME, findCredentials } from './secrets.js';
import { steWarnings } from './ste.js';

export interface ValidationResult {
  errors: string[];
  warnings: string[];
  /** Code files no zone or entry points to. Empty when no file list was given. */
  unmapped: string[];
}

export interface ValidateOptions {
  /** Repo-relative paths of every file in the repo. Without it, pointer and drift checks are skipped. */
  files?: readonly string[];
}

// Fields each kind accepts. Anything else is a warning, with a hint for fields that v3 had.
const FIELDS: Record<string, readonly string[]> = {
  surfaces: ['id', 'title', 'what', 'reach', 'entry', 'appears_in', 'audiences', 'owners', 'deprecated'],
  features: ['id', 'surface', 'title', 'what', 'reach', 'entry', 'zones', 'appears_in', 'audiences', 'owners', 'deprecated'],
  zones: ['id', 'title', 'paths', 'deps', 'owners'],
  decisions: ['id', 'what', 'why', 'who', 'when', 'scope', 'recorded_by', 'said', 'supersedes', 'status'],
};
const V3_HINTS: Record<string, string> = {
  status: 'v4 stores no work status: remove it, or set `deprecated: true`',
  kind: 'v4 zones have no kind: remove it',
  depends_on: 'v4 drops feature dependencies: remove it',
  journey: 'use `reach` for how a user gets there',
  why: 'the map holds no reasons outside decisions: record a decision with who and when',
  subjects: 'use `scope`',
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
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
    err('appmap.yaml', 'schema_version', 'this is a schema v3 map. Migrate it to v4: see "Migrating from v3" in docs/SCHEMA.md');
    return { errors, warnings, unmapped: [] };
  }
  if (config.schema_version !== SCHEMA_VERSION) {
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
  const checkEntry = (file: string, entry: unknown, required: boolean) => {
    if (entry === undefined || (Array.isArray(entry) && entry.length === 0)) {
      if (required) err(file, 'entry', 'missing: point to where it starts in the code');
      return;
    }
    if (!Array.isArray(entry)) return err(file, 'entry', 'expected a list of paths');
    for (const p of entry) {
      if (typeof p !== 'string' || /[*?{}]/.test(p)) err(file, 'entry', `"${String(p)}" must be a plain file or directory path`);
      else if (files && !pathExists(files, p)) err(file, 'entry', `"${p}" does not exist (drift: update or remove the pointer)`);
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
  const zoneIds = collectIds(map.zones);
  collectIds(map.decisions);

  /** `surface:x`, `feature:x` or `zone:x` that exists; returns an error message or null. */
  const subjectError = (subject: unknown): string | null => {
    const m = typeof subject === 'string' ? subject.match(/^(surface|feature|zone):(.+)$/) : null;
    if (!m) return `invalid subject "${String(subject)}", expected surface:<id>, feature:<id> or zone:<id>`;
    const ids = m[1] === 'surface' ? surfaceIds : m[1] === 'feature' ? featureIds : zoneIds;
    return ids.has(m[2]) ? null : `unknown ${m[1]} "${m[2]}"`;
  };

  for (const { file, data: s } of map.surfaces) {
    checkFields('surfaces', file, s);
    if (!isText(s.title)) err(file, 'title', 'missing required field');
    if (!isText(s.what)) err(file, 'what', 'missing required field');
    if (!s.deprecated && !isText(s.reach)) warn(file, 'reach', 'missing: say how a user gets there');
    checkEntry(file, s.entry, false);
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
    if (!f.deprecated && !isText(f.reach)) err(file, 'reach', 'missing: say how a user gets there');
    checkEntry(file, f.entry, !f.deprecated);
    if (f.zones !== undefined) {
      if (!Array.isArray(f.zones)) err(file, 'zones', 'expected a list of zone ids');
      else for (const z of f.zones) if (!zoneIds.has(z)) err(file, 'zones', `unknown zone "${z}"`);
    }
    checkLabels(file, 'appears_in', f.appears_in);
    checkLabels(file, 'audiences', f.audiences);
    checkOwners(file, f.owners);
    checkSte(file, 'what', f.what);
    checkSte(file, 'reach', f.reach);
  }

  for (const { file, data: z } of map.zones) {
    checkFields('zones', file, z);
    if (!isText(z.title)) err(file, 'title', 'missing required field');
    if (!Array.isArray(z.paths) || z.paths.length === 0) err(file, 'paths', 'missing: list the globs this zone covers');
    else if (files) {
      for (const g of z.paths) {
        if (!files.some(globMatcher(g))) err(file, 'paths', `"${g}" matches no file (drift: update or remove the pointer)`);
      }
    }
    if (z.deps !== undefined) {
      if (!Array.isArray(z.deps)) err(file, 'deps', 'expected a list of zone ids');
      else for (const d of z.deps) if (!zoneIds.has(d)) err(file, 'deps', `unknown zone "${d}"`);
    }
    checkOwners(file, z.owners);
  }

  const control = map.control;
  // Only the global owner confirms app-wide decisions: the stakeholder, or the developer when there is none.
  const globalOwner = control.stakeholder ?? control.developer;
  const decisionsById = new Map(map.decisions.map(d => [d.data.id, d.data]));
  const replacedBy = new Map<string, string>();
  const isAgent = (id: unknown) => config.people?.some(p => p.id === id && p.agent === true) ?? false;
  for (const { file, data: d } of map.decisions) {
    checkFields('decisions', file, d);
    if (d.status !== undefined && d.status !== 'proposed') err(file, 'status', 'the only status is "proposed"; leave it out for a decision a person made');
    if (isAgent(d.who) && d.status !== 'proposed') err(file, 'status', `${d.who} is an agent: an agent can only propose a decision (status: proposed) until a person confirms it`);
    if (d.supersedes !== undefined) {
      const prev = decisionsById.get(d.supersedes);
      if (d.supersedes === d.id) err(file, 'supersedes', 'a decision cannot replace itself');
      else if (!prev) err(file, 'supersedes', `unknown decision "${d.supersedes}"`);
      else if (replacedBy.has(d.supersedes)) err(file, 'supersedes', `"${d.supersedes}" is already replaced by "${replacedBy.get(d.supersedes)}" (a chain cannot fork)`);
      else {
        replacedBy.set(d.supersedes, d.id);
        if (isDate(prev.when) && isDate(d.when) && d.when < prev.when) err(file, 'when', `is before the decision it replaces (${prev.id}, ${prev.when})`);
      }
    }
    if (!isText(d.what)) err(file, 'what', 'missing required field');
    checkPerson(file, 'who', d.who);
    if (!isDate(d.when)) err(file, 'when', 'missing or not a YYYY-MM-DD date');
    checkPerson(file, 'recorded_by', d.recorded_by, false);
    if (d.scope === 'global') {
      if (globalOwner && d.who !== globalOwner && d.status !== 'proposed') err(file, 'who', `only the global owner (${globalOwner}) confirms global decisions`);
    } else {
      const e = d.scope === undefined ? 'missing required field' : subjectError(d.scope);
      if (e) err(file, 'scope', e === 'missing required field' ? e : `${e} (or use "global")`);
    }
    if (d.said !== undefined && (!isText(d.said?.lang) || !isText(d.said?.text))) err(file, 'said', 'needs lang and text');
    if (d.why !== undefined && !isText(d.why)) err(file, 'why', 'must be text, or leave it out for a confirmation');
    checkSte(file, 'what', d.what);
    checkSte(file, 'why', d.why);
  }

  for (const start of replacedBy.keys()) {
    const seen = new Set<string>();
    for (let id: string | undefined = start; id; id = replacedBy.get(id)) {
      if (seen.has(id)) {
        errors.push(`decisions: the supersedes links loop through "${start}"`);
        break;
      }
      seen.add(id);
    }
  }

  if (!control.developer && !control.critical?.length && !control.always_ask?.length) {
    warnings.push('control.yaml: no control recorded yet. Run the first round of control (onboarding step 4)');
  } else {
    checkPerson('control.yaml', 'developer', control.developer);
    checkPerson('control.yaml', 'stakeholder', control.stakeholder, false);
  }
  const marked = new Set<string>();
  for (const [i, m] of (control.critical ?? []).entries()) {
    const field = `critical[${i}]`;
    const e = subjectError(m?.subject);
    if (e) err('control.yaml', field, e);
    else if (marked.has(m.subject)) err('control.yaml', field, `"${m.subject}" is marked twice`);
    else marked.add(m.subject);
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

  for (const { file, data } of map.raw) {
    for (const c of findCredentials(data)) {
      err(file, c.path || 'value', `looks like ${c.kind}. Record environment variable names only, never values`);
    }
  }

  return { errors, warnings, unmapped: files ? unmappedFiles(map, files) : [] };
}
