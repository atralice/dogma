import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

const CLI_PATH = path.join(process.cwd(), 'dist', 'cli.js');
const TEST_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'test-repo');
const MISSING_CLI_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'missing-cli-repo');
const BROKEN_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'broken-repo');
const BAD_OWNERSHIP_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'bad-ownership-repo');
const NULL_ROLES_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'null-roles-repo');
const INVALID_YAML_OWNERSHIP_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'invalid-yaml-ownership-repo');
const ROLES_AS_LIST_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'roles-as-list-repo');
const EVIL_REPO = path.join(process.cwd(), '__tests__', 'fixtures', 'evil-repo');
const MARKER_FILE = '/tmp/appmap-test-PWNED';

describe('CLI Commands', () => {
  beforeAll(() => {
    // Ensure dist is built
    if (!fs.existsSync(CLI_PATH)) {
      throw new Error('CLI not built. Run `npm run build` first.');
    }
  });

  beforeEach(() => {
    // Clean up any marker files
    if (fs.existsSync(MARKER_FILE)) {
      fs.unlinkSync(MARKER_FILE);
    }
  });

  afterAll(() => {
    // Clean up marker file and evil repo
    if (fs.existsSync(MARKER_FILE)) {
      fs.unlinkSync(MARKER_FILE);
    }
    if (fs.existsSync(EVIL_REPO)) {
      fs.rmSync(EVIL_REPO, { recursive: true, force: true });
    }
  });

  describe('map doctor', () => {
    it('should exit 1 when CLIs are missing', () => {
      expect.assertions(3);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', MISSING_CLI_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('missing');
        expect(error.stdout).toContain('this-cli-definitely-does-not-exist-xyz123');
      }
    });

    it('should exit 1 on broken map files', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', BROKEN_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('file load issue');
      }
    });

    it('should exit 1 on bad ownership.yaml', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', BAD_OWNERSHIP_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('file load issue');
      }
    });

    it('should exit 1 on caps.yaml with null roles', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', NULL_ROLES_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('file load issue');
      }
    });

    it('should exit 1 on invalid YAML in ownership.yaml', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', INVALID_YAML_OWNERSHIP_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('file load issue');
      }
    });

    it('should exit 1 on caps.yaml with roles as list', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', ROLES_AS_LIST_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stdout).toContain('file load issue');
      }
    });

    it('should not execute shell commands from CLI names (injection test)', () => {
      // Create evil repo with malicious CLI name
      const evilMapDir = path.join(EVIL_REPO, '.map');
      const evilToolingDir = path.join(evilMapDir, 'tooling');

      if (!fs.existsSync(evilToolingDir)) {
        fs.mkdirSync(evilToolingDir, { recursive: true });
      }

      // Copy minimal config
      fs.copyFileSync(
        path.join(TEST_REPO, '.map', 'appmap.yaml'),
        path.join(evilMapDir, 'appmap.yaml')
      );

      // Create malicious clis.yaml
      const maliciousCLIs = [
        {
          name: `gh; touch ${MARKER_FILE}`,
          kind: 'cli',
          requires_caps: [],
          install_hint: 'Evil CLI',
        },
      ];
      fs.writeFileSync(
        path.join(evilToolingDir, 'clis.yaml'),
        JSON.stringify(maliciousCLIs)
      );
      fs.writeFileSync(
        path.join(evilToolingDir, 'caps.yaml'),
        'roles: {}'
      );

      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', EVIL_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch {
        // Expected to fail since CLI won't be found
      }

      // Verify the marker file was NOT created (shell command was not executed)
      expect(fs.existsSync(MARKER_FILE)).toBe(false);

      // Clean up
      fs.rmSync(EVIL_REPO, { recursive: true, force: true });
    });

    it('should exit 1 on missing .map directory', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'doctor', '-p', '/nonexistent'], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stderr).toContain('.map');
      }
    });
  });

  describe('map pack', () => {
    it('should generate pack for flow', () => {
      const result = execFileSync('node', [CLI_PATH, 'pack', 'checkout', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('AppMap Context Pack: Checkout');
      expect(result).toContain('## Flow: Checkout');
      expect(result).toContain('User places an order');
    });

    it('should generate pack for region', () => {
      const result = execFileSync('node', [CLI_PATH, 'pack', 'region:orders-svc', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('AppMap Context Pack: Orders service');
      expect(result).toContain('## Region: orders-svc');
    });

    it('should include role capabilities when --role specified', () => {
      const result = execFileSync('node', [CLI_PATH, 'pack', 'checkout', '--role', 'senior', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('Allowed Tools for Role: senior');
      expect(result).toContain('Capabilities:');
      expect(result).toContain('db:write');
    });

    it('should exit 1 on unknown role', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'pack', 'checkout', '--role', 'bogusrole', '-p', TEST_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stderr).toContain('Unknown role: bogusrole');
      }
    });

    it('should exit 1 on unknown target', () => {
      expect.assertions(2);
      try {
        execFileSync('node', [CLI_PATH, 'pack', 'nonexistent', '-p', TEST_REPO], {
          encoding: 'utf8',
          stdio: ['pipe', 'pipe', 'pipe'],
        });
      } catch (error: any) {
        expect(error.status).toBe(1);
        expect(error.stderr).toContain('Target not found');
      }
    });
  });

  describe('map whoowns', () => {
    it('should list all ownership when no subject specified', () => {
      const result = execFileSync('node', [CLI_PATH, 'whoowns', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('Ownership Overview');
      expect(result).toContain('flow:checkout');
      expect(result).toContain('atralice');
    });

    it('should show ownership for specific flow', () => {
      const result = execFileSync('node', [CLI_PATH, 'whoowns', 'flow:checkout', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('Ownership: flow:checkout');
      expect(result).toContain('Owners: atralice');
      expect(result).toContain('Criticality: critical');
    });

    it('should show ownership for specific region', () => {
      const result = execFileSync('node', [CLI_PATH, 'whoowns', 'region:orders-svc', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('Ownership: region:orders-svc');
      expect(result).toContain('Orders service');
    });

    it('should infer type when prefix omitted', () => {
      const result = execFileSync('node', [CLI_PATH, 'whoowns', 'checkout', '-p', TEST_REPO], {
        encoding: 'utf8',
      });

      expect(result).toContain('Ownership: flow:checkout');
    });
  });
});
