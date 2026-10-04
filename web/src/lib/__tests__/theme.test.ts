import { describe, test } from 'node:test';
import assert from 'node:assert';
import { parseTheme, themeCookie, THEME_COOKIE } from '../theme';

describe('theme cookie', () => {
  test('light only when the cookie says light; dark otherwise', () => {
    assert.strictEqual(parseTheme('light'), 'light');
    assert.strictEqual(parseTheme('dark'), 'dark');
    assert.strictEqual(parseTheme(undefined), 'dark');
    assert.strictEqual(parseTheme('purple'), 'dark');
  });

  test('the cookie is kept for a year on the whole site', () => {
    const cookie = themeCookie('light');
    assert.ok(cookie.startsWith(`${THEME_COOKIE}=light;`));
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Max-Age=31536000/);
    assert.match(cookie, /SameSite=Lax/);
  });
});
