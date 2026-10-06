import 'server-only';
import { SignJWT } from 'jose';
import { createPrivateKey, type KeyObject } from 'crypto';
import { github, githubAll, json, repoPath } from './github';
import { MINUTE, ttlCache } from './ttl-cache';

const AUTH_MODE = process.env.GITHUB_AUTH_MODE || 'app';
const APP_ID = process.env.GITHUB_APP_ID;
const APP_PRIVATE_KEY = process.env.GITHUB_APP_PRIVATE_KEY;
const APP_INSTALLATION_ID = process.env.GITHUB_APP_INSTALLATION_ID;


export function isAppMode(): boolean {
  return AUTH_MODE === 'app' && !!APP_ID && !!APP_PRIVATE_KEY;
}

let privateKey: KeyObject | undefined;

async function createJWT(): Promise<string> {
  if (!APP_ID || !APP_PRIVATE_KEY) {
    throw new Error('GitHub App credentials not configured');
  }
  // Env vars often carry escaped newlines; createPrivateKey takes PKCS#1 or PKCS#8. Parsed once.
  privateKey ??= createPrivateKey(APP_PRIVATE_KEY.replace(/\\n/g, '\n'));
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt(now - 60) // clock skew
    .setExpirationTime(now + 540)
    .setIssuer(APP_ID)
    .sign(privateKey);
}

type Permissions = Record<string, 'read' | 'write'>;
const READ_CODE: Permissions = { contents: 'read', metadata: 'read' };

// Installation tokens live 60 min; reuse them for 50. Keyed by installation (+ repo when narrowed).
const tokens = ttlCache<string>();

/**
 * An installation token: read-only (contents + metadata) unless `permissions` asks for more. Only posting an answer
 * on a pull request writes (Pull requests: write); the web app never writes to the repo. With `repo`, it's also limited to
 * that one repository, and GitHub refuses to mint it (422) for a repo outside the installation, or with a
 * permission the App does not have.
 */
export function installationToken(installationId: number, repo?: string, permissions: Permissions = READ_CODE): Promise<string> {
  const key = `${repo ? `${installationId}/${repo.toLowerCase()}` : installationId}:${Object.entries(permissions).map(([k, v]) => `${k}=${v}`).sort().join(',')}`;
  return tokens(key, 50 * MINUTE, async () => {
    const res = await github(`/app/installations/${installationId}/access_tokens`, await createJWT(), {
      method: 'POST',
      body: JSON.stringify({
        permissions,
        ...(repo && { repositories: [repo] }),
      }),
    });
    return (await json<{ token: string }>(res, 'GitHub App installation token error')).token;
  });
}

const installations = ttlCache<Array<{ owner: string; installationId: number }>>(1);

/** Installations of the App, kept 5 min (errors surface config problems, so they aren't caught). */
export async function listAppInstallations(): Promise<Array<{ owner: string; installationId: number }>> {
  if (!isAppMode()) return [];
  return installations('all', 5 * MINUTE, async () => {
    const all = await githubAll<{ id: number; account: { login: string } }>('/app/installations', await createJWT(), 'GitHub App API error');
    return all.map((i) => ({ owner: i.account.login, installationId: i.id }));
  });
}

const installationRepos = ttlCache<Array<{ owner: string; repo: string; private: boolean }>>();

/** The repos of one installation, kept 1 min, so a repo added to the App shows soon. */
export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string; private: boolean }>> {
  return installationRepos(String(installationId), MINUTE, async () => {
    const repos = await githubAll<any>('/installation/repositories', await installationToken(installationId), 'GitHub App repos list error', 'repositories');
    return repos.map((repo) => ({ owner: repo.owner.login, repo: repo.name, private: repo.private }));
  });
}

// A login's read access to a repo. A yes is kept 5 min and a no 1 min, so a new collaborator waits a minute at most.
const access = ttlCache<boolean>(1000);

/**
 * True when `login` can read `owner/repo` on GitHub: any role from a repo, team, org or enterprise grant, or
 * anyone when the repo is public. `token` is an installation token for the repo (Metadata: read). Pass
 * `isPrivate` when it is known, to skip the repo lookup for a login with no role.
 */
export function canUserRead(owner: string, repo: string, login: string, token: string, isPrivate?: boolean): Promise<boolean> {
  return access(`${owner}/${repo}:${login}`.toLowerCase(), (yes) => (yes ? 5 * MINUTE : MINUTE), async () => {
    const path = repoPath(owner, repo);
    // GitHub answers 404 for a login that is not a collaborator.
    const res = await github(`${path}/collaborators/${encodeURIComponent(login)}/permission`, token);
    const permission = res.status === 404 ? 'none' : (await json<{ permission: string }>(res, 'GitHub permission check error')).permission;
    return permission !== 'none' || !(isPrivate ?? (await json<{ private: boolean }>(await github(path, token), 'Failed to get repo info')).private);
  });
}

// The installation of each repo. Kept 10 min, or 1 min when the App is not on the repo.
const repoInstallations = ttlCache<number | null>(1000);

/**
 * The App's installation on `owner/repo`, from one GitHub call; `null` when the App is not on it. With a pinned
 * GITHUB_APP_INSTALLATION_ID, a repo of any other installation is `null` too.
 */
export function repoInstallationId(owner: string, repo: string): Promise<number | null> {
  return repoInstallations(`${owner}/${repo}`.toLowerCase(), (id) => (id ? 10 * MINUTE : MINUTE), async () => {
    const res = await github(`${repoPath(owner, repo)}/installation`, await createJWT());
    if (res.status === 404) return null;
    const { id } = await json<{ id: number }>(res, 'GitHub App installation lookup error');
    return APP_INSTALLATION_ID && Number(APP_INSTALLATION_ID) !== id ? null : id;
  });
}

/** A token for `owner/repo` from the installation on that repo: read-only unless `permissions` asks for more. */
export async function createAppInstallationToken(owner: string, repo: string, permissions?: Permissions): Promise<string> {
  if (!isAppMode()) throw new Error('Not in GitHub App mode');
  const id = await repoInstallationId(owner, repo);
  if (!id) throw new Error(`No GitHub App installation found for ${owner}/${repo}`);
  return installationToken(id, repo, permissions);
}

export async function isRepoInInstallation(owner: string, repo: string): Promise<boolean> {
  if (!isAppMode()) return true; // OAuth mode: GitHub enforces access
  return (await repoInstallationId(owner, repo)) !== null;
}

const slugs = ttlCache<string>(1);

/** The login GitHub shows for the App's own comments: `<app slug>[bot]`. Kept 1 h. */
export function appBotLogin(): Promise<string> {
  return slugs('bot', 60 * MINUTE, async () => `${(await json<{ slug: string }>(await github('/app', await createJWT()), 'GitHub App lookup error')).slug}[bot]`);
}
