import yaml from 'js-yaml';
import { findCredentials, steWarnings } from '@appmap/core';
import type { AppMap, ValidationResult, VirtualFS } from '@appmap/core';

// Checks for `.map/flows/<id>.yaml`: an ordered path a user follows to a goal, across surfaces (#42).
// The core schema does not know flows yet. D-30 answers that it will (#63); until then `loadMap` skips them and the CLI checks them here.
// The web app reads them in web/src/lib/flows.ts.

const FIELDS = ['id', 'title', 'what', 'reach', 'steps', 'owners', 'deprecated'];
const STEP_FIELDS = ['feature', 'optional'];
const isText = (v: unknown) => typeof v === 'string' && v.trim() !== '';

/** Errors and warnings for every flow file, in the format of `validate()` from core. */
export async function validateFlows(fs: VirtualFS, mapDir: string, map: AppMap): Promise<Pick<ValidationResult, 'errors' | 'warnings'>> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const err = (file: string, field: string, msg: string) => errors.push(`${file} [${field}]: ${msg}`);
  const warn = (file: string, field: string, msg: string) => warnings.push(`${file} [${field}]: ${msg}`);
  const features = new Map(map.features.map(f => [f.data.id, f.data]));
  const people = new Set((map.config.people ?? []).map(p => p.id));

  const dir = `${mapDir}/flows`;
  for (const name of (await fs.readDir(dir)).filter(f => /\.ya?ml$/.test(f)).sort()) {
    const file = `flows/${name}`;
    let data: unknown;
    try {
      data = yaml.load((await fs.readFile(`${dir}/${name}`)) ?? '', { schema: yaml.JSON_SCHEMA });
    } catch (error) {
      errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      errors.push(`${file}: empty or invalid YAML`);
      continue;
    }
    const flow = data as Record<string, unknown>;
    for (const c of findCredentials(flow)) err(file, c.path || 'value', `looks like a credential (${c.kind}). Remove it: the map holds names only`);
    for (const key of Object.keys(flow)) if (!FIELDS.includes(key)) warn(file, key, 'unknown field');
    for (const key of ['id', 'title', 'what']) if (!isText(flow[key])) err(file, key, 'missing required field');
    const expected = name.replace(/\.ya?ml$/, '');
    if (isText(flow.id) && flow.id !== expected) err(file, 'id', `id "${String(flow.id)}" does not match filename "${expected}"`);
    if (typeof flow.what === 'string') for (const w of steWarnings(flow.what)) warn(file, 'what', w);
    if (flow.deprecated !== undefined && typeof flow.deprecated !== 'boolean') err(file, 'deprecated', 'expected true or false');

    if (!Array.isArray(flow.steps) || flow.steps.length === 0) {
      err(file, 'steps', 'missing: list the features of the flow, in order');
    } else {
      const seen = new Set<string>();
      flow.steps.forEach((step: unknown, i: number) => {
        const field = `steps[${i}]`;
        if (!step || typeof step !== 'object' || Array.isArray(step)) return err(file, field, 'expected { feature: <id> }');
        const s = step as Record<string, unknown>;
        for (const key of Object.keys(s)) if (!STEP_FIELDS.includes(key)) warn(file, `${field}.${key}`, 'unknown field');
        if (s.optional !== undefined && typeof s.optional !== 'boolean') err(file, `${field}.optional`, 'expected true or false');
        if (!isText(s.feature)) return err(file, `${field}.feature`, 'missing required field');
        const id = s.feature as string;
        const feature = features.get(id);
        if (!feature) err(file, `${field}.feature`, `unknown feature "${id}"`);
        else if (feature.deprecated && flow.deprecated !== true) warn(file, `${field}.feature`, `feature "${id}" is deprecated: remove the step`);
        if (seen.has(id)) warn(file, `${field}.feature`, `feature "${id}" is already a step of this flow`);
        seen.add(id);
      });
    }

    if (flow.owners !== undefined) {
      if (!Array.isArray(flow.owners)) err(file, 'owners', 'expected a list of person ids');
      else flow.owners.forEach((o, i) => {
        if (typeof o !== 'string' || !people.has(o)) err(file, `owners[${i}]`, `unknown person "${String(o)}" (add them to people in appmap.yaml)`);
      });
    }
  }
  return { errors, warnings };
}
