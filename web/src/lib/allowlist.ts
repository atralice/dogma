export function parseAllowedLogins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

/** Throws unless `login` is in ALLOWED_GITHUB_LOGINS (case-insensitive). An empty list denies everyone. */
export function requireAllowedUser(login: string | undefined): void {
  const allowlist = parseAllowedLogins(process.env.ALLOWED_GITHUB_LOGINS).map(l => l.toLowerCase());

  if (allowlist.length === 0) {
    throw new Error('ALLOWED_GITHUB_LOGINS not configured - access denied');
  }
  if (!login) {
    throw new Error('User login not available - access denied');
  }
  if (!allowlist.includes(login.toLowerCase())) {
    throw new Error(`User ${login} not in ALLOWED_GITHUB_LOGINS - access denied`);
  }
}
