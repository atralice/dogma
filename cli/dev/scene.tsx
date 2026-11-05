import { createElement, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

// The scene page: /__scene?id=<file>--<story>. It renders one story of a CSF file in .map/scenes with the app's own
// components, after the decorators of the story, its file and .map/scenes/preview.tsx, then runs its play steps.
const files = import.meta.glob("/.map/scenes/**/*.stories.tsx");
const previews = import.meta.glob("/.map/scenes/preview.tsx", { eager: true });

type Decorator = (Story: ComponentType, context: object) => ReactNode;
type Story = { args?: object; parameters?: Record<string, any>; decorators?: Decorator[]; render?: (args: object) => ReactNode; play?: (context: object) => Promise<void> };

// What a scene does, for the map's Actions panel: a server action, a navigation, or a callback prop. The values are
// shortened text: a function or a promise cannot cross to the map.
const short = (v: unknown) => {
  try {
    const s = JSON.stringify(v, (_, x) => (typeof x === "function" ? "ƒ" : x instanceof Promise ? "Promise" : x)) ?? String(v);
    return s.length > 160 ? `${s.slice(0, 159)}…` : s;
  } catch {
    return String(v);
  }
};
const report = (kind: string, name: string, args: unknown[], result?: unknown) =>
  window.parent !== window &&
  window.parent.postMessage({ type: "appmap:action", kind, name, args: args.map(short), result: result === undefined ? undefined : short(result) }, location.origin);

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const offline = { ok: false, code: "internal", formErrors: ["No se pudo guardar. Probá de nuevo."], fieldErrors: {} };

async function main() {
  const id = new URLSearchParams(location.search).get("id") ?? "";
  const [file, name] = id.split("--");
  const load = files[`/.map/scenes/${file}.stories.tsx`];
  if (!load) throw new Error(`No scene file ${file}`);
  const mod: Record<string, any> = await load();
  const meta = mod.default;
  const story: Story = mod[Object.keys(mod).find((k) => k !== "default" && kebab(k) === name) ?? ""];
  if (!story) throw new Error(`No story ${name} in ${file}`);
  const parameters = { ...meta.parameters, ...story.parameters };
  const args: Record<string, any> = { ...meta.args, ...story.args };
  // A callback prop (onSave, onClose) reports each call, as Storybook's actions do.
  for (const [k, v] of Object.entries(args)) if (typeof v === "function") args[k] = (...a: unknown[]) => (report("callback", k, a), v(...a));

  // What the Next.js stand-ins read: the address of the screen, and a router that tells the map.
  const route = parameters.route ?? { pathname: "/" };
  const tell = (url: string) => {
    report("navigate", url === "back" ? "back" : "push", url === "back" ? [] : [url]);
    if (window.parent !== window) window.parent.postMessage({ type: "appmap:navigate", url }, location.origin);
  };
  globalThis.__scene = {
    route,
    searchParams: new URLSearchParams(route.query ?? {}),
    router: { push: tell, replace: tell, back: () => tell("back"), forward() {}, refresh() {}, prefetch() {} },
  };
  // A server action works, unless the scene is offline or answers it itself.
  globalThis.__storyAction = async (action: string, a: unknown[]) => {
    const result = parameters.serverActions === "offline" ? offline : (parameters.serverActions?.[action]?.(...a) ?? { ok: true, data: undefined });
    report("server", action, a, await result);
    return result;
  };

  const preview: { decorators?: Decorator[] } = Object.values(previews)[0] ?? {};
  let Shown: ComponentType = () => (story.render ? story.render(args) : createElement(meta.component, args));
  for (const decorate of [...(story.decorators ?? []), ...(meta.decorators ?? []), ...(preview.decorators ?? [])]) {
    const Inner = Shown;
    Shown = () => decorate(Inner, { args, parameters });
  }
  const root = document.getElementById("scene-root")!;
  createRoot(root).render(createElement(Shown));
  await story.play?.({ canvasElement: root, args, parameters });
}

main();
