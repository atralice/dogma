import 'server-only';
import { SignJWT } from 'jose';
import { createPrivateKey, type KeyObject } from 'crypto';
import { github, githubAll, json } from './github';

const AUTH_MODE = process.env.GITHUB_AUTH_MODE || 'app';
const APP_ID = process.env.GITHUB_APP_ID;
const APP_PRIVATE_KEY = process.env.GITHUB_APP_PRIVATE_KEY;
const APP_INSTALLATION_ID = process.env.GITHUB_APP_INSTALLATION_ID;

// Installation tokens live 60 min; reuse them for 50. Keyed by installation (+ repo when narrowed).
const tokenCache = new Map<string, { token: string; expiresAt: number }>();
const TOKEN_CACHE_TTL = 50 * 60 * 1000;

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

const READ_CODE: Record<string, 'read'> = { contents: 'read', metadata: 'read' };

/**
 * A read-only installation token (contents + metadata, or `permissions`). With `repo`, it's also limited to
 * that one repository, and GitHub refuses to mint it (422) for a repo outside the installation, or with a
 * permission the App does not have.
 */
export async function installationToken(installationId: number, repo?: string, permissions: Record<string, 'read'> = READ_CODE): Promise<string> {
  const key = `${repo ? `${installationId}/${repo.toLowerCase()}` : installationId}:${Object.keys(permissions).sort().join(',')}`;
  const cached = tokenCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.token;

  const res = await github(`/app/installations/${installationId}/access_tokens`, await createJWT(), {
    method: 'POST',
    body: JSON.stringify({
      permissions,
      ...(repo && { repositories: [repo] }),
    }),
  });
  const { token } = await json<{ token: string }>(res, 'GitHub App installation token error');
  tokenCache.set(key, { token, expiresAt: Date.now() + TOKEN_CACHE_TTL });
  return token;
}

/** Installations of the App (errors surface config problems, so they aren't caught). */
export async function listAppInstallations(): Promise<Array<{ owner: string; installationId: number }>> {
  if (!isAppMode()) return [];
  const installations = await githubAll<{ id: number; account: { login: string } }>('/app/installations', await createJWT(), 'GitHub App API error');
  return installations.map((i) => ({ owner: i.account.login, installationId: i.id }));
}

export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string; private: boolean }>> {
  const repos = await githubAll<any>('/installation/repositories', await installationToken(installationId), 'GitHub App repos list error', 'repositories');
  return repos.map((repo) => ({ owner: repo.owner.login, repo: repo.name, private: repo.private }));
}

// A login's read access to a repo. A yes is kept 5 min and a no 1 min, so a new collaborator waits a minute at most.
const accessCache = new Map<string, { canRead: boolean; expiresAt: number }>();
const ACCESS_TTL = { yes: 5 * 60 * 1000, no: 60 * 1000 };

/**
 * True when `login` can read `owner/repo` on GitHub: any role from a repo, team, org or enterprise grant, or
 * anyone when the repo is public. `token` is an installation token for the repo (Metadata: read). Pass
 * `isPrivate` when it is known, to skip the repo lookup for a login with no role.
 */
export async function canUserRead(owner: string, repo: string, login: string, token: string, isPrivate?: boolean): Promise<boolean> {
  const key = `${owner}/${repo}:${login}`.toLowerCase();
  const cached = accessCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.canRead;

  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  // GitHub answers 404 for a login that is not a collaborator.
  const res = await github(`${path}/collaborators/${encodeURIComponent(login)}/permission`, token);
  const permission = res.status === 404 ? 'none' : (await json<{ permission: string }>(res, 'GitHub permission check error')).permission;
  const canRead = permission !== 'none' || !(isPrivate ?? (await json<{ private: boolean }>(await github(path, token), 'Failed to get repo info')).private);

  accessCache.set(key, { canRead, expiresAt: Date.now() + (canRead ? ACCESS_TTL.yes : ACCESS_TTL.no) });
  if (accessCache.size > 1000) accessCache.delete(accessCache.keys().next().value!); // Map keeps insertion order: oldest first
  return canRead;
}

async function findInstallation(owner: string) {
  const installations = await listAppInstallations();
  return installations.find((i) => i.owner.toLowerCase() === owner.toLowerCase());
}

/** A read-only token for `owner/repo` from `owner`'s installation (or the pinned GITHUB_APP_INSTALLATION_ID). */
export async function createAppInstallationToken(owner: string, repo: string, permissions?: Record<string, 'read'>): Promise<string> {
  if (!isAppMode()) throw new Error('Not in GitHub App mode');
  const id = APP_INSTALLATION_ID ? Number(APP_INSTALLATION_ID) : (await findInstallation(owner))?.installationId;
  if (!id) throw new Error(`No GitHub App installation found for ${owner}`);
  return installationToken(id, repo, permissions);
}

export async function isRepoInInstallation(owner: string, repo: string): Promise<boolean> {
  if (!isAppMode()) return true; // OAuth mode: GitHub enforces access
  const installation = await findInstallation(owner);
  if (!installation) return false;
  const repos = await listInstallationRepos(installation.installationId);
  return repos.some((r) => r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase());
}
