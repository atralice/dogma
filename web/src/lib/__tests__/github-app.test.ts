import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createPrivateKey } from 'crypto';
import { SignJWT } from 'jose';

// Test with PKCS#8 format (BEGIN PRIVATE KEY) - what openssl genrsa outputs by default
// GitHub App keys can be either PKCS#1 or PKCS#8; createPrivateKey handles both
const TEST_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCdTkn47GmHEPza
Tql0YFwlh3PGXXSGSsqzoJv+qlzGHuZRd+DMuN53TxMcdLOltM215pt1G+bjvlAq
YTyYHdQG1nflPdSIANLVv6Z38ZpEwjl+NNh5GOmd4boqqpViJDCbnJ0Q367T6qsQ
hkOMdvcHOx70M82W83VcK16swnwyA9aHvwuc4Ou4zc0zjqccOtSG7r5N6+l3ht7D
vdr+fNGh7N5Vmc4h7lln8oCN3EJC7rkaQ9fXGxBxyxjLyoWee7MqjKr9ulPtCzzc
l1pBQq3YFIo2VuBHYxm2gupNDIL/mh/n02UDjzQOz51zVWoFdYiNEqySADMl7D2q
Qq7ddv9dAgMBAAECggEABXjhkjhogWDXaEwVPAMAIZ7BKco60VMiaGDyxvIBO957
pPjhHUNkcHe+kp5YA4XdzsagwNBW1gmwUJEaYlujR8DyjHXRV2aD7xigKgsBvVju
Vr7FiwzmpO3jI98pnC+QcKa1lg6Eo+2axCk6NKriHrfGn2MlSJYxOSLEbokYze/j
RX5GJ3PDgq18nxCGY/q2zQFzdSx2qh8NQFP2SjwhcChFAHXy/VtFUqlDPchEE4jz
G2IGfz/4/j1ENc9o5LV+05ajBdSuKlQhd/4QNvj9dl+sqaLTAUAfMpH0Y6nFULrj
Q0CQQ3PxfMAMPcaMXQnBP9kWUltaiePjc+NKnFvssQKBgQDQI94YB+lDstcYk+7l
YMxZJizwayXxZ6vXnFip1BNKwdAkgTghpayDssBJNIgOjJoak7W5qXgzkeDbjrso
9+WnEu+W/whSbyWkD9kCuaRHYxSSJPaz7oxkUBedBoVFE4H8SG4akog29xdK4AuM
mPaZyK03K4bE/7Bg9HbwYYkABQKBgQDBehHDDDVwKohis/gm4qCbL+unmZtyyMCd
7xiKqBKKJ9ds/4ZSrRLXKA7f9uNeFhKYnJ+vlIidtQKckC2B4UA3k3jtY86yMjMZ
VomBZAmf7UPAADc1mjuWWW7Exm0UuxhFXlM15AtH8uw4PqV1V0wgiXtRMYKrHRJe
zaE+LVeZeQKBgGrCKvWqgSQfRCKwJjXzG32SjjRW0SRsZ4D1Cak6RRbwKGHBAdiI
UN9QPT6POkY0Kgr9vpVXbncNGQekwyz1Ug8LMGcDsvINXoIzOr0iGTgggvmfCgcq
kUoWprX9FThkFCUhxY/Nnx6KSKE4H9Ri1QH2I5qLsdmzyHVCjwsnDA09AoGBAIGf
yy6mi1bu6BlZAjTrOTc/z96mJ2Or5IDro8GiAWnWb5pzSAc0NZ85E14yBvsORr9A
kCwOk8k1cN58KkEOLPwPLcG+UMlKoLmlJNMvttMTH4UPn+2lu65rlK75UjPFdelj
3NQKSRSXSHQWZLxNFI/oDFrFlQoXnCswEYuazUnhAoGADHrhoM9Yz2+5RJnhRTFH
eXg1IwD81tOSZhKkX/Xwg76amxqIaWpxAbn+NAfg+PaGbCEoLXWUWBBl2aTy1t2L
IH0HOwI+3FCG+VfZg6lUzwWEMEIciGc50WEruN7LGc3wYWWZAb1c2Fva54QlLHPF
k7wwfdMcyAadICnpEkoAXLg=
-----END PRIVATE KEY-----`;

describe('GitHub App JWT creation', () => {
  it('should create JWT with RSA private key', async () => {
    // createPrivateKey handles both PKCS#1 (BEGIN RSA PRIVATE KEY) and PKCS#8 (BEGIN PRIVATE KEY)
    const privateKey = createPrivateKey(TEST_PRIVATE_KEY);
    assert.ok(privateKey, 'Should create private key from PEM');

    // Verify SignJWT can sign with the key (same flow as github-app.ts)
    const now = Math.floor(Date.now() / 1000);
    const jwt = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt(now)
      .setExpirationTime(now + 600)
      .setIssuer('test-app-id')
      .sign(privateKey);

    assert.ok(jwt, 'Should create JWT');
    assert.strictEqual(typeof jwt, 'string', 'JWT should be a string');
    assert.strictEqual(jwt.split('.').length, 3, 'JWT should have 3 parts (header.payload.signature)');
  });

  it('should handle escaped newlines in PEM (from env vars)', async () => {
    // Railway/env vars often have \n escaped as \\n
    const escapedPem = TEST_PRIVATE_KEY.replace(/\n/g, '\\n');
    const unescapedPem = escapedPem.replace(/\\n/g, '\n');
    
    const privateKey = createPrivateKey(unescapedPem);
    assert.ok(privateKey, 'Should handle escaped newlines');

    const now = Math.floor(Date.now() / 1000);
    const jwt = await new SignJWT({})
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt(now)
      .setExpirationTime(now + 600)
      .setIssuer('test-app-id')
      .sign(privateKey);

    assert.ok(jwt, 'Should create JWT from unescaped PEM');
    assert.strictEqual(jwt.split('.').length, 3, 'JWT should be valid');
  });
});
