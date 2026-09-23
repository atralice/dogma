import { SignJWT } from 'jose';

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

  const now = Math.floor(Date.now() / 1000);
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    Buffer.from(APP_PRIVATE_KEY.replace(/\\n/g, '\n'), 'utf8'),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  return await new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt(now)
    .setExpirationTime(now + 600) // 10 minutes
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

  try {
    const jwt = await createJWT();
    const response = await fetch('https://api.github.com/app/installations', {
      headers: {
        'Authorization': `Bearer ${jwt}`,
        'Accept': 'application/vnd.github.v3+json',
        'User-Agent': 'AppMap/1.0',
      },
    });

    if (!response.ok) {
      return [];
    }

    const installations: Installation[] = await response.json();
    return installations.map(i => ({
      owner: i.account.login,
      installationId: i.id,
    }));
  } catch {
    return [];
  }
}

export async function listInstallationRepos(installationId: number): Promise<Array<{ owner: string; repo: string }>> {
  try {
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
      return [];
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
      return [];
    }

    const reposData = await reposResponse.json();
    return reposData.repositories.map((repo: any) => ({
      owner: repo.owner.login,
      repo: repo.name,
    }));
  } catch {
    return [];
  }
}
