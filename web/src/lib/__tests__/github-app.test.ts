import { describe, it } from 'node:test';
import assert from 'node:assert';
import { createPrivateKey, generateKeyPairSync } from 'crypto';
import { SignJWT } from 'jose';

// GitHub App keys come as PKCS#1 (BEGIN RSA PRIVATE KEY) or PKCS#8 (BEGIN PRIVATE KEY), often with
// escaped newlines from env vars. Keys are generated here, never committed.
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pems = {
  pkcs1: privateKey.export({ type: 'pkcs1', format: 'pem' }).toString(),
  pkcs8: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

async function signWith(pem: string) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 540)
    .setIssuer('test-app-id')
    .sign(createPrivateKey(pem.replace(/\\n/g, '\n')));
}

describe('GitHub App JWT creation', () => {
  for (const [format, pem] of Object.entries(pems)) {
    it(`signs an RS256 JWT with a ${format} key`, async () => {
      assert.strictEqual((await signWith(pem)).split('.').length, 3);
    });

    it(`handles escaped newlines in a ${format} key (from env vars)`, async () => {
      assert.strictEqual((await signWith(pem.replace(/\n/g, '\\n'))).split('.').length, 3);
    });
  }
});
