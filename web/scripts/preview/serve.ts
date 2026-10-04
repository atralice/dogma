import { createServer, type Server } from 'http';
import { existsSync, readdirSync, readFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import type { AddressInfo } from 'net';

/** Serves the local preview (web/.preview, written by `npm run preview:map`) on a free port. */
export async function servePreview(): Promise<{ base: string; owner: string; repo: string; server: Server }> {
  const root = join(resolve(__dirname, '..', '..'), '.preview');
  const server = createServer((req, res) => {
    let path = join(root, decodeURIComponent((req.url ?? '/').split('?')[0]));
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html');
    if (!path.startsWith(root) || !existsSync(path)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'text/html' }).end(readFileSync(path));
  });
  await new Promise<void>(done => server.listen(0, done));
  const [owner] = readdirSync(join(root, 'r'));
  const [repo] = readdirSync(join(root, 'r', owner));
  return { base: `http://localhost:${(server.address() as AddressInfo).port}`, owner, repo, server };
}
