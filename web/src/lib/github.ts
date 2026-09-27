/** GET/POST against the GitHub REST API. `path` starts with `/`. */
export function github(path: string, token: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'AppMap/1.0',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
}

/** Parses the response body, or throws with GitHub's error text. */
export async function json<T = any>(response: Response, what: string): Promise<T> {
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    throw new Error(`${what} (${response.status}): ${text}`);
  }
  return response.json();
}

/**
 * Every page of a GitHub list endpoint, following `Link: rel="next"`. `key` picks the array out of
 * wrapped responses such as `{ repositories: [...] }`.
 */
export async function githubAll<T>(path: string, token: string, what: string, key?: string): Promise<T[]> {
  const items: T[] = [];
  let next: string | null = `${path}${path.includes('?') ? '&' : '?'}per_page=100`;
  while (next) {
    const res = await github(next, token, { cache: 'no-store' });
    const body = await json(res, what);
    items.push(...(key ? body[key] : body));
    const link = res.headers.get('link')?.match(/<https:\/\/api\.github\.com([^>]+)>;\s*rel="next"/);
    next = link ? link[1] : null;
  }
  return items;
}
