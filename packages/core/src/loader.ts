import yaml from 'js-yaml';
import type {
  AppMapConfig,
  Surface,
  Feature,
  Module,
  Flow,
  Decision,
  AppNode,
  Source,
  Zone,
  Control,
  ToolCatalog,
  RequirementList,
  LoadedFile,
  LoadError,
  AppMap,
  VirtualFS,
  Workflow
} from './types.js';
import { PREVIOUS_SCHEMA_VERSION } from './types.js';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// JSON_SCHEMA keeps dates such as `2026-10-05` as strings instead of Date objects.
const parse = (content: string) => yaml.load(content, { schema: yaml.JSON_SCHEMA });

export async function loadMap(fs: VirtualFS, basePath: string = ''): Promise<AppMap> {
  const at = (p: string) => (basePath ? `${basePath}/${p}` : p);
  const errors: LoadError[] = [];
  const raw: LoadedFile<unknown>[] = [];

  let config: AppMapConfig | null = null;
  try {
    const content = await fs.readFile(at('appmap.yaml'));
    if (content === null) errors.push({ file: 'appmap.yaml', error: 'file not found', fatal: true });
    else {
      config = parse(content) as AppMapConfig;
      raw.push({ file: 'appmap.yaml', data: config });
    }
  } catch (error) {
    errors.push({ file: 'appmap.yaml', error: message(error), fatal: true });
  }

  const empty = { surfaces: [], features: [], modules: [], flows: [], decisions: [], nodes: [], sources: [], zones: [], control: {}, tools: {}, requirements: [] };
  if (!config || typeof config !== 'object') {
    if (config !== null) errors.push({ file: 'appmap.yaml', error: 'expected a mapping', fatal: true });
    return { config: { schema_version: 0, name: '' }, ...empty, raw, errors };
  }

  // A v4 map keeps its areas of the code in zones/. In v5 they are modules, and zones/ holds the areas of the app map (D-40).
  const v4 = config.schema_version === PREVIOUS_SCHEMA_VERSION;
  // Missing directories and files read as empty. Everything loads in parallel; errors keep file order.
  const [surfaces, features, modules, flows, decisions, nodes, sources, zones, control, tools, requirements, prompts, workflow] = await Promise.all([
    loadYamlDir<Surface>(fs, at('surfaces'), 'surfaces'),
    loadYamlDir<Feature>(fs, at('features'), 'features'),
    v4 ? loadYamlDir<Module>(fs, at('zones'), 'zones') : loadYamlDir<Module>(fs, at('modules'), 'modules'),
    loadYamlDir<Flow>(fs, at('flows'), 'flows'),
    // Decision files are named by uid, so a decision can be renumbered without renaming its file.
    loadYamlDir<Decision>(fs, at('decisions'), 'decisions', 'uid'),
    // The app map. A v4 map has no nodes/ and no sources/, and its zones/ are modules.
    loadYamlDir<AppNode>(fs, at('nodes'), 'nodes'),
    loadYamlDir<Source>(fs, at('sources'), 'sources'),
    v4 ? { items: [], errors: [] } : loadYamlDir<Zone>(fs, at('zones'), 'zones'),
    loadObjectFile<Control>(fs, at('control.yaml'), 'control.yaml'),
    loadObjectFile<ToolCatalog>(fs, at('tools.yaml'), 'tools.yaml'),
    loadObjectFile<RequirementList>(fs, at('requirements.yaml'), 'requirements.yaml'),
    loadPrompts(fs, at('prompts')),
    loadObjectFile<Workflow>(fs, at('workflow.yaml'), 'workflow.yaml'),
  ]);
  errors.push(...prompts.errors);
  for (const r of [surfaces, features, modules, flows, decisions, nodes, sources, zones]) {
    errors.push(...r.errors);
    raw.push(...r.items);
  }
  if (requirements.value.requirements !== undefined && !Array.isArray(requirements.value.requirements)) {
    errors.push({ file: 'requirements.yaml', error: 'requirements must be a list of items', fatal: false });
  }
  for (const r of [control, tools, requirements, workflow]) {
    errors.push(...r.errors);
    if (r.file) raw.push(r.file);
  }

  if (v4) readV4(features.items, control.value, decisions.items);

  return {
    config,
    surfaces: surfaces.items,
    features: features.items,
    modules: modules.items,
    flows: flows.items,
    decisions: decisions.items,
    nodes: nodes.items,
    sources: sources.items,
    zones: zones.items,
    control: control.value,
    tools: tools.value,
    requirements: Array.isArray(requirements.value.requirements) ? requirements.value.requirements : [],
    prompts: prompts.value,
    ...(workflow.file && { workflow: workflow.value }),
    raw,
    errors
  };
}

type Loaded<T> = { items: T[]; errors: LoadError[] };

/** The prompt templates of the repo (D-145-5): `.map/prompts/<name>.md`, by name. Missing: none, so AppMap's defaults. */
async function loadPrompts(fs: VirtualFS, dir: string): Promise<{ value: Record<string, string>; errors: LoadError[] }> {
  const files = (await fs.readDir(dir)).filter(f => f.endsWith('.md')).sort();
  const errors: LoadError[] = [];
  const texts = await Promise.all(
    files.map(f => fs.readFile(`${dir}/${f}`).catch(error => (errors.push({ file: `prompts/${f}`, error: message(error), fatal: false }), null))),
  );
  return { value: Object.fromEntries(files.flatMap((f, i) => (texts[i] === null ? [] : [[f.slice(0, -3), texts[i]!]]))), errors };
}

async function loadYamlDir<T extends object>(fs: VirtualFS, dir: string, subdir: string, key: 'id' | 'uid' = 'id'): Promise<Loaded<LoadedFile<T>>> {
  const files = (await fs.readDir(dir)).filter(f => /\.ya?ml$/.test(f)).sort();
  const results = await Promise.all(
    files.map(async (file): Promise<Loaded<LoadedFile<T>>> => {
      const relPath = `${subdir}/${file}`;
      try {
        const content = await fs.readFile(`${dir}/${file}`);
        const data = content ? (parse(content) as T) : null;
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          return { items: [], errors: [{ file: relPath, error: 'empty or invalid YAML', fatal: true }] };
        }
        const expectedId = file.replace(/\.ya?ml$/, '');
        const value = (data as Record<string, unknown>)[key];
        const errors: LoadError[] =
          value && value !== expectedId
            ? [{ file: relPath, error: `${key} "${String(value)}" does not match filename "${expectedId}"`, fatal: false }]
            : [];
        return { items: [{ file: relPath, data }], errors };
      } catch (error) {
        return { items: [], errors: [{ file: relPath, error: message(error), fatal: true }] };
      }
    })
  );
  return { items: results.flatMap(r => r.items), errors: results.flatMap(r => r.errors) };
}

async function loadObjectFile<T extends object>(
  fs: VirtualFS,
  filePath: string,
  fileName: string
): Promise<{ value: T; file: LoadedFile<unknown> | null; errors: LoadError[] }> {
  try {
    const content = await fs.readFile(filePath);
    const parsed = content ? parse(content) : null;
    if (!parsed) return { value: {} as T, file: null, errors: [] };
    if (typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { value: {} as T, file: null, errors: [{ file: fileName, error: 'expected a mapping', fatal: true }] };
    }
    return { value: parsed as T, file: { file: fileName, data: parsed }, errors: [] };
  } catch (error) {
    return { value: {} as T, file: null, errors: [{ file: fileName, error: message(error), fatal: true }] };
  }
}

const toModule = (id: unknown) => (typeof id === 'string' && id.startsWith('zone:') ? `module:${id.slice(5)}` : id);

/**
 * Reads a v4 map with the words of v5, in memory: a feature's `zones` are its `modules`, and `zone:<id>` in control
 * marks and decision scopes is `module:<id>`. The files do not change. The config keeps `schema_version: 4`, so
 * `validate` still asks for the migration. The history of a repo, a base map and old pull requests stay readable.
 */
function readV4(features: LoadedFile<Feature>[], control: Control, decisions: LoadedFile<Decision>[]) {
  for (const { data } of features) {
    const f = data as Feature & { zones?: string[] };
    if (f.zones !== undefined && f.modules === undefined) f.modules = f.zones;
    delete f.zones;
  }
  for (const m of control.critical ?? []) if (m && typeof m === 'object') m.subject = toModule(m.subject) as string;
  for (const { data } of decisions) data.scope = toModule(data.scope) as string;
}
