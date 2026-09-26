/** GET/POST against the GitHub REST API. `path` starts with `/`. */
export function github(path: string, token: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'AppMap/1.0',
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
