// The map records names, never secret values. These checks run over every string in every map file.

const PATTERNS: Array<[RegExp, string]> = [
  [/\b[spr]k_(live|test)_[A-Za-z0-9]{10,}/, 'a Stripe key'],
  [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, 'a GitHub token'],
  [/\bxox[abposr]-[A-Za-z0-9-]{10,}/, 'a Slack token'],
  [/\b(AKIA|ASIA)[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./, 'a JWT'],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s:@/]+:[^\s@/]+@/i, 'a URL with a password'],
  [/\b(password|passwd|secret|token|api[_-]?key)\s*[:=]\s*(?![$<{])["']?[^\s"'$]{6,}/i, 'a secret value'],
];

function entropy(s: string): number {
  const counts = new Map<string, number>();
  for (const c of s) counts.set(c, (counts.get(c) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) h -= (n / s.length) * Math.log2(n / s.length);
  return h;
}

/** Long runs of mixed-case letters and digits with high entropy, e.g. an unlabeled token. */
function randomLooking(s: string): boolean {
  for (const token of s.match(/[A-Za-z0-9+/_=-]{32,}/g) ?? []) {
    if (/[a-z]/.test(token) && /[A-Z]/.test(token) && /[0-9]/.test(token) && entropy(token) > 4.2) return true;
  }
  return false;
}

/** What the string looks like (e.g. "a GitHub token"), or null when it looks safe. */
export function credentialKind(value: string): string | null {
  for (const [re, kind] of PATTERNS) if (re.test(value)) return kind;
  return randomLooking(value) ? 'a random-looking token' : null;
}

/** Every string leaf in `data` that looks like a credential, with its dotted path. */
export function findCredentials(data: unknown, path = ''): Array<{ path: string; kind: string }> {
  if (typeof data === 'string') {
    const kind = credentialKind(data);
    return kind ? [{ path, kind }] : [];
  }
  if (Array.isArray(data)) return data.flatMap((v, i) => findCredentials(v, `${path}[${i}]`));
  if (data && typeof data === 'object') {
    return Object.entries(data).flatMap(([k, v]) => findCredentials(v, path ? `${path}.${k}` : k));
  }
  return [];
}

export const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
