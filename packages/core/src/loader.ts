import yaml from 'js-yaml';
import { isSceneFile, parseScene, SCENES_DIR } from './scenes.js';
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
  LoadedFile,
  LoadError,
  AppMap,
  VirtualFS
} from './types.js';
import { PREVIOUS_SCHEMA_VERSION } from './types.js';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

// JSON_SCHEMA keeps dates such as `2026-10-05` as strings instead of Date objects.
const parse = (content: string) => yaml.load(content, { schema: yaml.JSON_SCHEMA });

/**
 * Loads the map under `basePath`. Plans and decisions live apart from the code (D-78): with `blueprint`, the decisions
 * come from the `decisions/` folder of that file system (the blueprint branch), and the map's own folder is not read.
 * A reader that cannot see the branches before the load gives a function: it gets the config and returns the blueprint.
 */
export async function loadMap(fs: VirtualFS, basePath: string = '', source?: VirtualFS | ((config: AppMapConfig) => VirtualFS | undefined)): Promise<AppMap> {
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

  const empty = { surfaces: [], features: [], modules: [], flows: [], decisions: [], nodes: [], sources: [], zones: [], control: {} };
  if (!config || typeof config !== 'object') {
    if (config !== null) errors.push({ file: 'appmap.yaml', error: 'expected a mapping', fatal: true });
    return { config: { schema_version: 0, name: '' }, ...empty, raw, errors };
  }

  const blueprint = typeof source === 'function' ? source(config) : source;
  // A v4 map keeps its areas of the code in zones/. In v5 they are modules, and zones/ holds the areas of the app map (D-40).
  const v4 = config.schema_version === PREVIOUS_SCHEMA_VERSION;
  // Missing directories and files read as empty. Everything loads in parallel; errors keep file order.
  const [surfaces, features, modules, flows, decisions, nodes, sources, zones, control] = await Promise.all([
    loadYamlDir<Surface>(fs, at('surfaces'), 'surfaces'),
    loadYamlDir<Feature>(fs, at('features'), 'features'),
    v4 ? loadYamlDir<Module>(fs, at('zones'), 'zones') : loadYamlDir<Module>(fs, at('modules'), 'modules'),
    loadYamlDir<Flow>(fs, at('flows'), 'flows'),
    // Decision files are named by uid, so a decision can be renumbered without renaming its file.
    blueprint ? loadYamlDir<Decision>(blueprint, 'decisions', 'decisions', 'uid') : loadYamlDir<Decision>(fs, at('decisions'), 'decisions', 'uid'),
    // The app map. A v4 map has no nodes/ and no sources/, and its zones/ are modules.
    loadYamlDir<AppNode>(fs, at('nodes'), 'nodes'),
    loadYamlDir<Source>(fs, at('sources'), 'sources'),
    v4 ? { items: [], errors: [] } : loadYamlDir<Zone>(fs, at('zones'), 'zones'),
    loadObjectFile<Control>(fs, at('control.yaml'), 'control.yaml'),
  ]);
  const scenes = await Promise.all(
    (await fs.readDir(at(SCENES_DIR))).filter(isSceneFile).sort().map(async f => parseScene(f, (await fs.readFile(at(`${SCENES_DIR}/${f}`))) ?? ''))
  );
  for (const r of [surfaces, features, modules, flows, decisions, nodes, sources, zones]) {
    errors.push(...r.errors);
    raw.push(...r.items);
  }
  errors.push(...control.errors);
  if (control.file) raw.push(control.file);
  // A repo that keeps its decisions on the blueprint must not read as a repo with no decisions (D-78).
  if (!blueprint && config.decisions === 'blueprint') {
    errors.push({ file: 'appmap.yaml', error: 'the decisions of this repo live on the blueprint branch, and this copy of the repo does not have it. Run `git fetch origin blueprint:refs/remotes/origin/blueprint`', fatal: true });
  }
  // A blueprint with no decisions folder is not a blueprint: no such branch, or the wrong one.
  if (blueprint && !(await blueprint.exists('decisions'))) {
    errors.push({ file: 'appmap.yaml', error: 'the decisions of this repo live on the blueprint branch, and that branch has no decisions folder', fatal: true });
  }
  // One source for decisions, never a mix: with a blueprint branch, files left in the map are reported and not read.
  if (blueprint) {
    const left = (await fs.readDir(at('decisions'))).filter(f => /\.ya?ml$/.test(f)).length;
    if (left > 0) errors.push({ file: 'decisions', error: `the repo has a blueprint branch, so the ${left} ${left === 1 ? 'file' : 'files'} in the decisions folder of the map ${left === 1 ? 'is' : 'are'} not read. Move ${left === 1 ? 'it' : 'them'} to the blueprint branch`, fatal: false });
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
    scenes,
    control: control.value,
    ...(blueprint ? { blueprint: true } : {}),
    raw,
    errors
  };
}

type Loaded<T> = { items: T[]; errors: LoadError[] };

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
