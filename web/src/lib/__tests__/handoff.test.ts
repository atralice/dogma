import { describe, test, before } from 'node:test';
import assert from 'node:assert';
import { SignJWT } from 'jose';
import { authHostFor, createHandoffCode, isAllowedPreviewOrigin, redeemHandoffCode } from '../handoff';

const PREVIEW = 'https://web-appmap-pr-13.up.railway.app';
const ALLOW = 'web-appmap-pr-*.up.railway.app,localhost:3000';

before(() => {
  process.env.HANDOFF_SECRET = 'test-handoff-secret-at-least-32-bytes!!';
  process.env.PREVIEW_RETURN_ALLOWLIST = ALLOW;
  process.env.AUTH_BASE_URL = 'https://web-production-c47e8.up.railway.app';
});

describe('isAllowedPreviewOrigin', () => {
  test('accepts our preview origins', () => {
    assert.ok(isAllowedPreviewOrigin(PREVIEW, ALLOW));
    assert.ok(isAllowedPreviewOrigin('https://web-appmap-pr-7.up.railway.app', ALLOW));
    assert.ok(isAllowedPreviewOrigin('http://localhost:3000', ALLOW));
  });

  test('rejects other Railway apps, look-alikes, paths and plain http', () => {
    for (const origin of [
      'https://evil.up.railway.app',
      'https://web-appmap-pr-13.up.railway.app.evil.com',
      'https://evil.web-appmap-pr-13.up.railway.app',
      'https://web-appmap-pr-13.up.railway.app/steal',
      'http://web-appmap-pr-13.up.railway.app',
      'javascript:alert(1)',
      '',
    ]) {
      assert.equal(isAllowedPreviewOrigin(origin, ALLOW), false, origin);
    }
  });

  test('ignores patterns that cover a whole shared domain', () => {
    const legacy = '*.up.railway.app,localhost:3000';
    assert.equal(isAllowedPreviewOrigin('https://evil.up.railway.app', legacy), false);
    assert.equal(isAllowedPreviewOrigin(PREVIEW, legacy), false);
    assert.ok(isAllowedPreviewOrigin('http://localhost:3000', legacy));
  });

  test('an empty allowlist allows nothing', () => {
    assert.equal(isAllowedPreviewOrigin(PREVIEW, ''), false);
  });
});

describe('authHostFor', () => {
  test('is production on a preview, null on production itself', () => {
    assert.equal(authHostFor(PREVIEW), 'https://web-production-c47e8.up.railway.app');
    assert.equal(authHostFor('https://web-production-c47e8.up.railway.app'), null);
  });
});

describe('handoff codes', () => {
  test('redeem once, on the addressed preview only', async () => {
    const code = await createHandoffCode({ login: 'atralice', name: 'Toni' }, PREVIEW);
    await assert.rejects(redeemHandoffCode(code, 'https://web-appmap-pr-7.up.railway.app'));
    assert.deepStrictEqual(await redeemHandoffCode(code, PREVIEW), { login: 'atralice', name: 'Toni' });
    await assert.rejects(redeemHandoffCode(code, PREVIEW), /already used/);
  });

  test('refuses to mint for a disallowed origin', async () => {
    await assert.rejects(createHandoffCode({ login: 'atralice' }, 'https://evil.up.railway.app'), /not allowed/);
  });

  test('rejects expired and forged codes', async () => {
    const sign = (secret: string, exp: number) =>
      new SignJWT({ login: 'atralice' })
        .setProtectedHeader({ alg: 'HS256' })
        .setAudience(PREVIEW)
        .setJti(crypto.randomUUID())
        .setExpirationTime(exp)
        .sign(new TextEncoder().encode(secret));
    const now = Math.floor(Date.now() / 1000);
    await assert.rejects(redeemHandoffCode(await sign(process.env.HANDOFF_SECRET!, now - 10), PREVIEW));
    await assert.rejects(redeemHandoffCode(await sign('some-other-secret-at-least-32-bytes!!', now + 60), PREVIEW));
  });

  test('the auth host takes no code', async () => {
    const PROD = 'https://web-production-c47e8.up.railway.app';
    const code = await new SignJWT({ login: 'atralice' })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience(PROD)
      .setJti(crypto.randomUUID())
      .setExpirationTime(Math.floor(Date.now() / 1000) + 60)
      .sign(new TextEncoder().encode(process.env.HANDOFF_SECRET!));
    await assert.rejects(redeemHandoffCode(code, PROD), /auth host/);
  });

  test('a deploy with no AUTH_BASE_URL takes no code', async () => {
    const saved = process.env.AUTH_BASE_URL;
    try {
      const code = await createHandoffCode({ login: 'atralice' }, PREVIEW);
      delete process.env.AUTH_BASE_URL;
      await assert.rejects(redeemHandoffCode(code, PREVIEW), /auth host/);
    } finally {
      process.env.AUTH_BASE_URL = saved;
    }
  });

  test('fails closed without HANDOFF_SECRET', async () => {
    const saved = process.env.HANDOFF_SECRET;
    delete process.env.HANDOFF_SECRET;
    await assert.rejects(createHandoffCode({ login: 'atralice' }, PREVIEW), /HANDOFF_SECRET not configured/);
    process.env.HANDOFF_SECRET = saved;
  });
});
