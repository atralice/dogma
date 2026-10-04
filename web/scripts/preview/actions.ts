// The preview's stand-in for the server actions in src/lib/actions.ts: it reads what map-preview.ts built.
type Packs = Record<string, { json: any; markdown: string }>;

export async function packFeature(_owner: string, _repo: string, target: string) {
  const packs = (window as unknown as { __APPMAP_PREVIEW__: { packs: Packs } }).__APPMAP_PREVIEW__.packs;
  if (!packs[target]) throw new Error(`No pack for ${target}`);
  return packs[target];
}
