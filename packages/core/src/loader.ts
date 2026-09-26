import yaml from 'js-yaml';
import type {
  AppMapConfig,
  Surface,
  Feature,
  Zone,
  Decision,
  OwnershipEntry,
  CriticalityEntry,
  LoadedFile,
  LoadError,
  AppMap,
  VirtualFS
} from './types.js';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function loadMap(fs: VirtualFS, basePath: string = ''): Promise<AppMap> {
  const at = (p: string) => (basePath ? `${basePath}/${p}` : p);
  const errors: LoadError[] = [];

  let config: AppMapConfig | null = null;
  try {
    const content = await fs.readFile(at('appmap.yaml'));
    if (content === null) errors.push({ file: '.map/appmap.yaml', error: 'file not found', fatal: true });
    else config = yaml.load(content) as AppMapConfig;
  } catch (error) {
    errors.push({ file: '.map/appmap.yaml', error: message(error), fatal: true });
  }

  if (!config) {
    return {
      config: { schema_version: 0, name: '', github: null, modes: [] },
      surfaces: [],
      features: [],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors
    };
  }

  // Missing directories and files read as empty. Everything loads in parallel; errors keep file order.
  const [surfaces, features, zones, decisions, ownership, criticality] = await Promise.all([
    loadYamlDir<Surface>(fs, at('surfaces'), 'surfaces'),
    loadYamlDir<Feature>(fs, at('features'), 'features'),
    loadYamlDir<Zone>(fs, at('zones'), 'zones'),
    loadYamlDir<Decision>(fs, at('decisions'), 'decisions'),
    loadListFile<OwnershipEntry>(fs, at('ownership.yaml'), 'ownership.yaml'),
    loadListFile<CriticalityEntry>(fs, at('criticality.yaml'), 'criticality.yaml'),
  ]);
  for (const r of [surfaces, features, zones, decisions, ownership, criticality]) errors.push(...r.errors);

  return {
    config,
    surfaces: surfaces.items,
    features: features.items,
    zones: zones.items,
    decisions: decisions.items,
    ownership: ownership.items,
    criticality: criticality.items,
    errors
  };
}

type Loaded<T> = { items: T[]; errors: LoadError[] };

async function loadYamlDir<T extends { id: string }>(fs: VirtualFS, dir: string, subdir: string): Promise<Loaded<LoadedFile<T>>> {
  const files = (await fs.readDir(dir)).filter(f => /\.ya?ml$/.test(f)).sort();
  const results = await Promise.all(
    files.map(async (file): Promise<Loaded<LoadedFile<T>>> => {
      const relPath = `${subdir}/${file}`;
      try {
        const content = await fs.readFile(`${dir}/${file}`);
        const data = content ? (yaml.load(content) as T) : null;
        if (!data) return { items: [], errors: [{ file: relPath, error: 'empty or invalid YAML', fatal: true }] };
        const expectedId = file.replace(/\.ya?ml$/, '');
        const errors: LoadError[] =
          data.id && data.id !== expectedId
            ? [{ file: relPath, error: `id "${data.id}" does not match filename "${expectedId}"`, fatal: false }]
            : [];
        return { items: [{ file: relPath, data }], errors };
      } catch (error) {
        return { items: [], errors: [{ file: relPath, error: message(error), fatal: true }] };
      }
    })
  );
  return { items: results.flatMap(r => r.items), errors: results.flatMap(r => r.errors) };
}

async function loadListFile<T>(fs: VirtualFS, filePath: string, fileName: string): Promise<Loaded<T>> {
  try {
    const content = await fs.readFile(filePath);
    const parsed = content ? yaml.load(content) : null;
    if (!parsed) return { items: [], errors: [] };
    if (!Array.isArray(parsed)) {
      return { items: [], errors: [{ file: fileName, error: 'expected array, got ' + typeof parsed, fatal: false }] };
    }
    return { items: parsed as T[], errors: [] };
  } catch (error) {
    return { items: [], errors: [{ file: fileName, error: message(error), fatal: true }] };
  }
}
