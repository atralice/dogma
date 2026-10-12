import 'server-only';

/**
 * The production address of AppMap. A preview signs in through production (AUTH_BASE_URL), so a link that a prompt
 * carries points there and keeps working after the preview is gone. Null when neither is set (local).
 */
export function appmapOrigin(): string | null {
  const url = process.env.AUTH_BASE_URL || process.env.NEXTAUTH_URL;
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}
