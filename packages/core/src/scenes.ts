// The scenes of an app (D-72): story files in .map/scenes, in the standard story format (CSF). AppMap reads them as
// text, with no build: map dev lists them, and map validate checks their map tags. A story is an `export const X: Story`
// that ends at the first line that ends with "};".

/** One story of a scene file. */
export interface SceneStory {
  /** `<file>--<story in kebab case>`, as Storybook makes it. */
  id: string;
  /** The `title` of the file, for example "Workout/Día". */
  title: string;
  /** Its `name`, else the export name. */
  name: string;
  tags: string[];
  /** The map states it shows: the ids of its `map:<id>` tags. */
  states: string[];
  /** The component file, from the import of `component` with the app alias "@/": ./src/<path>.tsx. */
  componentPath?: string;
}

export interface SceneFile {
  /** The file name in .map/scenes, for example athlete-day.stories.tsx. */
  file: string;
  stories: SceneStory[];
}

export const SCENES_DIR = 'scenes';
export const isSceneFile = (f: string) => f.endsWith('.stories.tsx');

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

export function parseScene(file: string, text: string): SceneFile {
  const base = file.replace(/\.stories\.tsx$/, '');
  const title = text.match(/title:\s*"([^"]+)"/)?.[1] ?? base;
  const component = text.match(/component:\s*(\w+)/)?.[1];
  const from = component && text.match(new RegExp(`import\\s+${component}\\s+from\\s+"@/([^"]+)"`))?.[1];
  const stories: SceneStory[] = [];
  for (const m of text.matchAll(/^export const (\w+): Story = \{([\s\S]*?)\};\s*$/gm)) {
    const tags = [...(m[2].match(/tags:\s*\[([^\]]*)\]/)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(t => t[1]);
    stories.push({
      id: `${base}--${kebab(m[1])}`,
      title,
      name: m[2].match(/name:\s*"([^"]+)"/)?.[1] ?? m[1],
      tags,
      states: tags.filter(t => t.startsWith('map:')).map(t => t.slice(4)),
      componentPath: from ? `./src/${from}.tsx` : undefined,
    });
  }
  return { file, stories };
}
