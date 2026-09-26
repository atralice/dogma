import { SignJWT } from 'jose';
import { createPrivateKey } from 'crypto';
import { github, json } from './github';

const AUTH_MODE = process.env.GITHUB_AUTH_MODE || 'app';
const APP_ID = process.env.GITHUB_APP_ID;
const APP_PRIVATE_KEY = process.env.GITHUB_APP_PRIVATE_KEY;
const APP_INSTALLATION_ID = process.env.GITHUB_APP_INSTALLATION_ID;

// Installation tokens live 60 min; reuse them for 50.
const tokenCache = new Map<number, { token: string; expiresAt: number }>();
const TOKEN_CACHE_TTL = 50 * 60 * 1000;

export function isAppMode(): boolean {
  return AUTH_MODE === 'app' && !!APP_ID && !!APP_PRIVATE_KEY;
}

async function createJWT(): Promise<string> {
  if (!APP_ID || !APP_PRIVATE_KEY) {
    throw new Error('GitHub App credentials not configured');
  }
  // Env vars often carry escaped newlines; createPrivateKey takes PKCS#1 or PKCS#8.
  const privateKey = createPrivateKey(APP_PRIVATE_KEY.replace(/\\n/g, '\n'));
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt(now - 60) // clock skew
    .setExpirationTime(now + 540)
    .setIssuer(APP_ID)
    .sign(privateKey);
}

export async function installationToken(installationId: number): Promise<string> {
  const cached = tokenCache.get(installationId);
  if (cached && Date.now() < cached.expiresAt) return cached.token;

  const res = await github(`/app/installations/${installationId}/access_tokens`, await createJWT(), { method: 'POST' });
  const { token } = await json<{ token: string }>(res, 'GitHub App installation token error');
  tokenCache.set(installationId, { token, expiresAt: Date.now() + TOKEN_CACHE_TTL });
  return token;
}

/** Installations of the App (errors surface config problems, so they aren't caught). */
export async function listAppInstallations(): Promise<Array<{ owner: string; installationId: number }>> {
  if (!isAppMode()) return [];
  const res = await github('/app/installations', await createJWT());
  const installations = await json<Array<{ id: number; account: { login: string } }>>(res, 'GitHub App API error');
  return installations.map((i) => ({ owner: i.account.login, installationId: i.id }));
}

export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string }>> {
  const res = await github('/installation/repositories', await installationToken(installationId));
  const data = await json(res, 'GitHub App repos list error');
  return data.repositories.map((repo: any) => ({ owner: repo.owner.login, repo: repo.name }));
}

async function findInstallation(owner: string) {
  const installations = await listAppInstallations();
  return installations.find((i) => i.owner.toLowerCase() === owner.toLowerCase());
}

/** A token for `owner`'s installation (or the pinned GITHUB_APP_INSTALLATION_ID). */
export async function createAppInstallationToken(owner: string): Promise<string> {
  if (!isAppMode()) throw new Error('Not in GitHub App mode');
  const id = APP_INSTALLATION_ID ? Number(APP_INSTALLATION_ID) : (await findInstallation(owner))?.installationId;
  if (!id) throw new Error(`No GitHub App installation found for ${owner}`);
  return installationToken(id);
}

export async function isRepoInInstallation(owner: string, repo: string): Promise<boolean> {
  if (!isAppMode()) return true; // OAuth mode: GitHub enforces access
  const installation = await findInstallation(owner);
  if (!installation) return false;
  const repos = await listInstallationRepos(installation.installationId);
  return repos.some((r) => r.owner.toLowerCase() === owner.toLowerCase() && r.repo.toLowerCase() === repo.toLowerCase());
}
