import yaml from 'js-yaml';
import type {
  AppMapConfig,
  Surface,
  Feature,
  Zone,
  Flow,
  Decision,
  Control,
  ToolCatalog,
  RequirementList,
  LoadedFile,
  LoadError,
  AppMap,
  VirtualFS
} from './types.js';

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

  const empty = { surfaces: [], features: [], zones: [], flows: [], decisions: [], control: {}, tools: {}, requirements: [] };
  if (!config || typeof config !== 'object') {
    if (config !== null) errors.push({ file: 'appmap.yaml', error: 'expected a mapping', fatal: true });
    return { config: { schema_version: 0, name: '' }, ...empty, raw, errors };
  }

  // Missing directories and files read as empty. Everything loads in parallel; errors keep file order.
  const [surfaces, features, zones, flows, decisions, control, tools, requirements] = await Promise.all([
    loadYamlDir<Surface>(fs, at('surfaces'), 'surfaces'),
    loadYamlDir<Feature>(fs, at('features'), 'features'),
    loadYamlDir<Zone>(fs, at('zones'), 'zones'),
    loadYamlDir<Flow>(fs, at('flows'), 'flows'),
    // Decision files are named by uid, so a decision can be renumbered without renaming its file.
    loadYamlDir<Decision>(fs, at('decisions'), 'decisions', 'uid'),
    loadObjectFile<Control>(fs, at('control.yaml'), 'control.yaml'),
    loadObjectFile<ToolCatalog>(fs, at('tools.yaml'), 'tools.yaml'),
    loadObjectFile<RequirementList>(fs, at('requirements.yaml'), 'requirements.yaml'),
  ]);
  for (const r of [surfaces, features, zones, flows, decisions]) {
    errors.push(...r.errors);
    raw.push(...r.items);
  }
  if (requirements.value.requirements !== undefined && !Array.isArray(requirements.value.requirements)) {
    errors.push({ file: 'requirements.yaml', error: 'requirements must be a list of items', fatal: false });
  }
  for (const r of [control, tools, requirements]) {
    errors.push(...r.errors);
    if (r.file) raw.push(r.file);
  }

  return {
    config,
    surfaces: surfaces.items,
    features: features.items,
    zones: zones.items,
    flows: flows.items,
    decisions: decisions.items,
    control: control.value,
    tools: tools.value,
    requirements: Array.isArray(requirements.value.requirements) ? requirements.value.requirements : [],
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
