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

export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string }>> {
  const repos = await githubAll<any>('/installation/repositories', await installationToken(installationId), 'GitHub App repos list error', 'repositories');
  return repos.map((repo) => ({ owner: repo.owner.login, repo: repo.name }));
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
