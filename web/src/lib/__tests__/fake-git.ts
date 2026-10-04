import { createHash } from 'crypto';

/**
 * A fake of the GitHub Git data API for one repo at one commit: the top tree, the `.map` tree and the blobs.
 * `files` maps paths under `.map/` (e.g. `surfaces/web.yaml`) to their text. Returns the API paths asked for.
 */
export function fakeGitRepo(owner: string, repo: string, ref: string, files: Record<string, string> | null) {
  const sha = (text: string) => createHash('sha1').update(text).digest('hex');
  const base = `/repos/${owner}/${repo}/git`;
  const routes = new Map<string, [number, unknown]>();
  if (files) {
    routes.set(`${base}/trees/${ref}`, [200, { tree: [{ path: '.map', type: 'tree', sha: `map-${ref}` }, { path: 'src', type: 'tree', sha: 'src' }] }]);
    routes.set(`${base}/trees/map-${ref}?recursive=1`, [200, {
      truncated: false,
      tree: Object.entries(files).map(([path, text]) => ({ path, type: 'blob', sha: sha(text) })),
    }]);
    for (const text of Object.values(files)) routes.set(`${base}/blobs/${sha(text)}`, [200, { content: Buffer.from(text).toString('base64') }]);
  } else {
    routes.set(`${base}/trees/${ref}`, [200, { tree: [{ path: 'src', type: 'tree', sha: 'src' }] }]);
  }

  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    const path = url.replace('https://api.github.com', '');
    calls.push(path);
    const [status, body] = routes.get(path) ?? [404, { message: 'Not Found' }];
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return calls;
}
