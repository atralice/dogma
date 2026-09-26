import { SignJWT } from 'jose';
import { createPrivateKey } from 'crypto';

const AUTH_MODE = process.env.GITHUB_AUTH_MODE || 'app';
const APP_ID = process.env.GITHUB_APP_ID;
const APP_PRIVATE_KEY = process.env.GITHUB_APP_PRIVATE_KEY;
const APP_INSTALLATION_ID = process.env.GITHUB_APP_INSTALLATION_ID;

// Installation token cache (~50min TTL)
interface CachedToken {
  token: string;
  expiresAt: number;
}
const tokenCache = new Map<string, CachedToken>();
const TOKEN_CACHE_TTL = 50 * 60 * 1000; // 50 minutes

export function isAppMode(): boolean {
  return AUTH_MODE === 'app' && !!APP_ID && !!APP_PRIVATE_KEY;
}

export function isOAuthRepoMode(): boolean {
  return AUTH_MODE === 'oauth_repo' || !isAppMode();
}

async function createJWT(): Promise<string> {
  if (!APP_ID || !APP_PRIVATE_KEY) {
    throw new Error('GitHub App credentials not configured');
  }

  // Handle PKCS#1 (BEGIN RSA PRIVATE KEY) or PKCS#8 PEM formats
  // Replace escaped newlines from env vars
  const pem = APP_PRIVATE_KEY.replace(/\\n/g, '\n');
  
  // createPrivateKey handles both PKCS#1 and PKCS#8 automatically
  const privateKey = createPrivateKey(pem);

  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt(now - 60) // Backdate to handle clock skew
    .setExpirationTime(now + 540) // 9 minutes (iat + 600s total)
    .setIssuer(APP_ID)
    .sign(privateKey);
}

interface Installation {
  id: number;
  account: {
    login: string;
  };
}

export async function createAppInstallationToken(owner: string, repo: string): Promise<string> {
  if (!isAppMode()) {
    throw new Error('Not in GitHub App mode');
  }

  let installationId: string | undefined | null = APP_INSTALLATION_ID;

  if (!installationId) {
    installationId = await findInstallationId(owner);
  }

  if (!installationId) {
    throw new Error(`No GitHub App installation found for ${owner}`);
  }

  // Check cache (~50min TTL)
  const cacheKey = `install-${installationId}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.token;
  }

  const jwt = await createJWT();
  const response = await fetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jwt}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AppMap/1.0',
      },
    }
  );

  if (!response.ok) {
    throw new Error(`Failed to get installation token: ${response.statusText}`);
  }

  const data = await response.json();
  const token = data.token;

  // Cache with 50min TTL
  tokenCache.set(cacheKey, {
    token,
    expiresAt: Date.now() + TOKEN_CACHE_TTL,
  });

  return token;
}

// Alias for backwards compatibility
export const getInstallationToken = createAppInstallationToken;

async function findInstallationId(owner: string): Promise<string | null> {
  const jwt = await createJWT();
  const response = await fetch('https://api.github.com/app/installations', {
    headers: {
      'Authorization': `Bearer ${jwt}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!response.ok) {
    return null;
  }

  const installations: Installation[] = await response.json();
  const installation = installations.find(i => i.account.login === owner);
  return installation ? String(installation.id) : null;
}

export async function listAppInstallations(): Promise<Array<{ owner: string; installationId: number }>> {
  if (!isAppMode()) {
    return [];
  }

  // Do NOT catch JWT/API errors - let them bubble up to surface config issues
  const jwt = await createJWT();
  const response = await fetch('https://api.github.com/app/installations', {
    headers: {
      'Authorization': `Bearer ${jwt}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`GitHub App API error (${response.status}): ${errorText}`);
  }

  const installations: Installation[] = await response.json();
  // Empty array only when API truly returns zero installations
  return installations.map(i => ({
    owner: i.account.login,
    installationId: i.id,
  }));
}

export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string }>> {
  // Do NOT catch errors - let them bubble up to surface config issues
  const jwt = await createJWT();
  const response = await fetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jwt}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AppMap/1.0',
      },
    }
  );

  if (!response.ok) {
    const errorText = await response.text().catch(() => response.statusText);
    throw new Error(`GitHub App installation token error (${response.status}): ${errorText}`);
  }

  const tokenData = await response.json();
  const token = tokenData.token;

  const reposResponse = await fetch('https://api.github.com/installation/repositories', {
    headers: {
      'Authorization': `token ${token}`,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'AppMap/1.0',
    },
  });

  if (!reposResponse.ok) {
    const errorText = await reposResponse.text().catch(() => reposResponse.statusText);
    throw new Error(`GitHub App repos list error (${reposResponse.status}): ${errorText}`);
  }

  const reposData = await reposResponse.json();
  // Empty array only when API truly returns zero repos
  return reposData.repositories.map((repo: any) => ({
    owner: repo.owner.login,
    repo: repo.name,
  }));
}

export async function isRepoInInstallation(owner: string, repo: string): Promise<boolean> {
  if (!isAppMode()) {
    return true; // OAuth mode - no installation check
  }

  const installations = await listAppInstallations();
  const ownerInstallation = installations.find(i => i.owner.toLowerCase() === owner.toLowerCase());
  
  if (!ownerInstallation) {
    return false;
  }

  const repos = await listInstallationRepos(ownerInstallation.installationId);
  return repos.some(r => 
    r.owner.toLowerCase() === owner.toLowerCase() && 
    r.repo.toLowerCase() === repo.toLowerCase()
  );
}
