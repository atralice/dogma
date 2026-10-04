import type { Theme } from '@appmap/ui';

// The light or dark theme a person picked. A cookie, so the server renders the right theme and the page does not flash.

export const THEME_COOKIE = 'appmap-theme';

/** The theme in the cookie value. Dark, the primary theme, when the cookie is missing or not known. */
export function parseTheme(value: string | undefined): Theme {
  return value === 'light' ? 'light' : 'dark';
}

/** A `document.cookie` value that keeps `theme` for a year on the whole site. */
export function themeCookie(theme: Theme): string {
  return `${THEME_COOKIE}=${theme}; Path=/; Max-Age=${60 * 60 * 24 * 365}; SameSite=Lax`;
}
