// The browser side of `map connect` (spec 5j, docs/design/MAP_CONNECT.md). The page talks to the companion on this
// machine at 127.0.0.1; the AppMap server never does. The pairing token stays in this browser.

export const COMPANION = 'http://127.0.0.1:47820';
const TOKEN_KEY = 'appmap:connect:token';

const token = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const t = token();
  const res = await fetch(`${COMPANION}${path}`, {
    method,
    headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(t && { Authorization: `Bearer ${t}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    // A pairing waits for the terminal, the checks run commands, and a hand-off status may ask `gh` (up to 10 s).
    signal: AbortSignal.timeout(path === '/checks' || path === '/pair' ? 120_000 : path.startsWith('/handoff/') ? 15_000 : 3000),
    // Chrome asks the person before a page reaches the local network.
    targetAddressSpace: 'loopback',
  } as RequestInit);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `The companion answered ${res.status}.`);
  return data as T;
}

export interface Hello {
  app: string;
  version: string;
  repo?: string;
  paired: boolean;
}

/** The companion, or null when none runs (or the browser does not let the page reach it). */
export async function hello(): Promise<(Hello & { mine: boolean }) | null> {
  try {
    const h = await call<Hello>('GET', '/hello');
    // `paired` says the companion has a pairing; `mine` says this browser has its token.
    return h.app === 'appmap-connect' ? { ...h, mine: !!token() && h.paired } : null;
  } catch {
    return null;
  }
}

export async function pair(code: string): Promise<void> {
  const { token: t } = await call<{ token: string }>('POST', '/pair', { code });
  try {
    localStorage.setItem(TOKEN_KEY, t);
  } catch {}
}

export interface HandoffStatus {
  status: 'opened' | 'replaced';
  tool?: string;
  branch?: string;
  pr?: number;
}

export const handoff = (prompt: string, ticket?: number) => call<{ id: string; status: 'opened' }>('POST', '/handoff', { prompt, ...(ticket && { ticket }) });
export const handoffStatus = (id: string) => call<HandoffStatus>('GET', `/handoff/${id}`);
export const runLocalChecks = () => call<{ machine: string; at: string; results: Array<{ id: string; status: string }> }>('POST', '/checks');
