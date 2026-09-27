import { describe, it, mock } from 'node:test';
import assert from 'node:assert';
import { GitHubFS } from '../github-fs';

describe('GitHubFS', () => {
  it('should detect directories as existing', async () => {
    // Mock fetch to return directory listing (array response)
    const originalFetch = global.fetch;
    global.fetch = mock.fn(async (url: string) => {
      if (url.includes('/contents/.map/surfaces')) {
        return {
          ok: true,
          json: async () => [
            { name: 'core.yaml', type: 'file' },
            { name: 'api.yaml', type: 'file' },
          ],
        } as Response;
      }
      return { ok: false, status: 404 } as Response;
    }) as typeof fetch;

    try {
      const fs = new GitHubFS({
        owner: 'test',
        repo: 'test',
        ref: 'main',
        token: 'test-token',
      });

      // Directory should exist (returns 200)
      const dirExists = await fs.exists('.map/surfaces');
      assert.ok(dirExists, 'Directory should exist');

      // Should be able to read directory contents
      const files = await fs.readDir('.map/surfaces');
      assert.strictEqual(files.length, 2, 'Should return 2 yaml files');
      assert.ok(files.includes('core.yaml'), 'Should include core.yaml');
      assert.ok(files.includes('api.yaml'), 'Should include api.yaml');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('should detect files as existing', async () => {
    const originalFetch = global.fetch;
    global.fetch = mock.fn(async (url: string) => {
      if (url.includes('/contents/.map/appmap.yaml')) {
        return {
          ok: true,
          json: async () => ({
            type: 'file',
            content: Buffer.from('schema_version: 3').toString('base64'),
          }),
        } as Response;
      }
      return { ok: false, status: 404 } as Response;
    }) as typeof fetch;

    try {
      const fs = new GitHubFS({
        owner: 'test',
        repo: 'test',
        ref: 'main',
        token: 'test-token',
      });

      // File should exist
      const fileExists = await fs.exists('.map/appmap.yaml');
      assert.ok(fileExists, 'File should exist');

      // Should be able to read file content
      const content = await fs.readFile('.map/appmap.yaml');
      assert.strictEqual(content, 'schema_version: 3', 'Should return file content');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('should return false for non-existent paths', async () => {
    const originalFetch = global.fetch;
    global.fetch = mock.fn(async () => {
      return { ok: false, status: 404 } as Response;
    }) as typeof fetch;

    try {
      const fs = new GitHubFS({
        owner: 'test',
        repo: 'test',
        ref: 'main',
        token: 'test-token',
      });

      const exists = await fs.exists('.map/nonexistent');
      assert.strictEqual(exists, false, 'Non-existent path should not exist');
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('throws on errors other than 404 instead of reading them as missing', async () => {
    const originalFetch = global.fetch;
    global.fetch = mock.fn(async () => ({ ok: false, status: 401, text: async () => 'Bad credentials' }) as Response) as typeof fetch;
    try {
      const fs = new GitHubFS({ owner: 'test', repo: 'test', ref: 'abc123', token: 'expired' });
      await assert.rejects(fs.readFile('.map/appmap.yaml'), /GitHub 401 reading \.map\/appmap\.yaml/);
      await assert.rejects(fs.readDir('.map/features'), /401/);
    } finally {
      global.fetch = originalFetch;
    }
  });
});
