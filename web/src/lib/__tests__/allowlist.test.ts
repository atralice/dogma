import { describe, test } from 'node:test';
import assert from 'node:assert';
import { parseAllowedLogins, requireAllowedUser } from '../allowlist';

describe('parseAllowedLogins', () => {
  test('unset returns empty array', () => {
    const result = parseAllowedLogins(undefined);
    assert.deepStrictEqual(result, []);
  });

  test('empty string returns empty array', () => {
    const result = parseAllowedLogins('');
    assert.deepStrictEqual(result, []);
  });

  test('whitespace and trailing comma', () => {
    const result = parseAllowedLogins(' user1 , user2 , ');
    assert.deepStrictEqual(result, ['user1', 'user2']);
  });

  test('single user', () => {
    const result = parseAllowedLogins('alice');
    assert.deepStrictEqual(result, ['alice']);
  });

  test('multiple users', () => {
    const result = parseAllowedLogins('alice,bob,charlie');
    assert.deepStrictEqual(result, ['alice', 'bob', 'charlie']);
  });
});

describe('requireAllowedUser', () => {
  test('unset ALLOWED_GITHUB_LOGINS throws', () => {
    const oldEnv = process.env.ALLOWED_GITHUB_LOGINS;
    delete process.env.ALLOWED_GITHUB_LOGINS;
    
    assert.throws(
      () => requireAllowedUser('alice'),
      /ALLOWED_GITHUB_LOGINS not configured/
    );
    
    if (oldEnv !== undefined) process.env.ALLOWED_GITHUB_LOGINS = oldEnv;
  });

  test('empty ALLOWED_GITHUB_LOGINS throws', () => {
    const oldEnv = process.env.ALLOWED_GITHUB_LOGINS;
    process.env.ALLOWED_GITHUB_LOGINS = '';
    
    assert.throws(
      () => requireAllowedUser('alice'),
      /ALLOWED_GITHUB_LOGINS not configured/
    );
    
    if (oldEnv !== undefined) {
      process.env.ALLOWED_GITHUB_LOGINS = oldEnv;
    } else {
      delete process.env.ALLOWED_GITHUB_LOGINS;
    }
  });

  test('missing login throws', () => {
    const oldEnv = process.env.ALLOWED_GITHUB_LOGINS;
    process.env.ALLOWED_GITHUB_LOGINS = 'alice,bob';
    
    assert.throws(
      () => requireAllowedUser(undefined),
      /User login not available/
    );
    
    if (oldEnv !== undefined) {
      process.env.ALLOWED_GITHUB_LOGINS = oldEnv;
    } else {
      delete process.env.ALLOWED_GITHUB_LOGINS;
    }
  });

  test('allowed user passes', () => {
    const oldEnv = process.env.ALLOWED_GITHUB_LOGINS;
    process.env.ALLOWED_GITHUB_LOGINS = 'alice,bob';
    
    assert.doesNotThrow(() => requireAllowedUser('alice'));
    assert.doesNotThrow(() => requireAllowedUser('bob'));
    assert.doesNotThrow(() => requireAllowedUser('ALICE'));
    
    if (oldEnv !== undefined) {
      process.env.ALLOWED_GITHUB_LOGINS = oldEnv;
    } else {
      delete process.env.ALLOWED_GITHUB_LOGINS;
    }
  });

  test('not-allowed user throws', () => {
    const oldEnv = process.env.ALLOWED_GITHUB_LOGINS;
    process.env.ALLOWED_GITHUB_LOGINS = 'alice,bob';
    
    assert.throws(
      () => requireAllowedUser('charlie'),
      /charlie not in ALLOWED_GITHUB_LOGINS/
    );
    
    if (oldEnv !== undefined) {
      process.env.ALLOWED_GITHUB_LOGINS = oldEnv;
    } else {
      delete process.env.ALLOWED_GITHUB_LOGINS;
    }
  });
});
