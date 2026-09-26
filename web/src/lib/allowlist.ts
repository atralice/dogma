export function parseAllowedLogins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

export function requireAllowedUser(login: string | undefined): void {
  const allowedLogins = parseAllowedLogins(process.env.ALLOWED_GITHUB_LOGINS);
  
  if (allowedLogins.length === 0) {
    throw new Error('ALLOWED_GITHUB_LOGINS not configured - access denied');
  }
  
  if (!login) {
    throw new Error('User login not available - access denied');
  }
  
  const normalizedLogin = login.toLowerCase();
  const allowlist = allowedLogins.map(l => l.toLowerCase());
  
  if (!allowlist.includes(normalizedLogin)) {
    throw new Error(`User ${login} not in ALLOWED_GITHUB_LOGINS - access denied`);
  }
}
