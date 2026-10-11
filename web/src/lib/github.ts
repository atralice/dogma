import 'server-only';

/** How long one GitHub API call may take. A GitHub outage then fails the page instead of hanging it. */
export const GITHUB_TIMEOUT_MS = 15_000;

/** `/repos/{owner}/{repo}`, encoded: the names come from the URL, so they must not change the API path. */
export const repoPath = (owner: string, repo: string) => `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

/** GitHub is down or slow (a timeout, a network failure or a 5xx), so our config is not the cause. */
export class GitHubUnavailableError extends Error {}

/**
 * GET/POST against the GitHub REST API. `path` starts with `/`. Rejects with a readable error after
 * `timeoutMs`; a caller's own `init.signal` still aborts the call too.
 */
export async function github(path: string, token: string, init?: RequestInit, timeoutMs = GITHUB_TIMEOUT_MS): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    return await fetch(`https://api.github.com${path}`, {
      ...init,
      signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'AppMap/1.0',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        // A caller can ask for another media type (the raw bytes of a file); the token is always ours.
        ...(init?.headers as Record<string, string> | undefined),
        Authorization: `Bearer ${token}`,
      },
    });
  } catch (error) {
    // A caller's own abort passes through; our timeout and network failures get the GitHub wording.
    if (init?.signal?.aborted) throw error;
    const where = path.split('?')[0];
    throw new GitHubUnavailableError(
      timeout.aborted
        ? `GitHub did not answer in ${timeoutMs / 1000} s (${where}). GitHub may be down; try again later.`
        : `Could not reach GitHub (${where}). GitHub may be down; try again later.`,
      { cause: error },
    );
  }
}

/** Parses the response body, or throws with GitHub's error message (pages can show it, so it is kept short). */
export async function json<T = any>(response: Response, what: string): Promise<T> {
  if (!response.ok) {
    const text = await response.text().catch(() => response.statusText);
    let detail = text;
    try {
      detail = JSON.parse(text).message ?? text;
    } catch {}
    const ErrorType = response.status >= 500 ? GitHubUnavailableError : Error;
    throw new ErrorType(`${what} (${response.status}): ${String(detail).slice(0, 200)}`);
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
