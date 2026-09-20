import { MapLoader } from '../src/lib/map-loader.js';
import type { Ownership, Criticality, CLI } from '../src/types.js';
import * as path from 'path';

const testRepoPath = path.join(process.cwd(), '__tests__', 'fixtures', 'test-repo');

describe('MapLoader', () => {
  let loader: MapLoader;

  beforeEach(() => {
    loader = new MapLoader(testRepoPath);
  });

  describe('exists', () => {
    it('should return true for valid map directory', () => {
      expect(loader.exists()).toBe(true);
    });

    it('should return false for non-existent directory', () => {
      const invalidLoader = new MapLoader('/nonexistent');
      expect(invalidLoader.exists()).toBe(false);
    });
  });

  describe('load', () => {
    it('should load all map data', () => {
      const data = loader.load();

      expect(data.config).toBeDefined();
      expect(data.config.name).toBe('test-example');
      expect(data.config.version).toBe(1);

      expect(data.flows.size).toBeGreaterThan(0);
      expect(data.regions.size).toBeGreaterThan(0);
      expect(data.ownership.length).toBeGreaterThan(0);
      expect(data.criticality.length).toBeGreaterThan(0);
    });

    it('should load flow data correctly', () => {
      const data = loader.load();
      const flow = data.flows.get('checkout');

      expect(flow).toBeDefined();
      expect(flow?.title).toBe('Checkout');
      expect(flow?.what).toContain('order');
      expect(flow?.regions).toContain('orders-svc');
    });

    it('should load region data correctly', () => {
      const data = loader.load();
      const region = data.regions.get('orders-svc');

      expect(region).toBeDefined();
      expect(region?.kind).toBe('service');
      expect(region?.title).toBe('Orders service');
    });

    it('should load ownership correctly', () => {
      const data = loader.load();
      const ownership = data.ownership.find((o: Ownership) => o.subject === 'flow:checkout');

      expect(ownership).toBeDefined();
      expect(ownership?.owners).toContain('atralice');
    });

    it('should load criticality correctly', () => {
      const data = loader.load();
      const crit = data.criticality.find((c: Criticality) => c.subject === 'flow:checkout');

      expect(crit).toBeDefined();
      expect(crit?.level).toBe('critical');
    });

    it('should load capability config', () => {
      const data = loader.load();

      expect(data.caps.roles).toBeDefined();
      expect(data.caps.roles.senior).toContain('db:write');
      expect(data.caps.roles.product).toContain('flows:read');
    });

    it('should load CLI declarations', () => {
      const data = loader.load();

      expect(data.clis.length).toBeGreaterThan(0);
      const ghCLI = data.clis.find((c: CLI) => c.name === 'gh');
      expect(ghCLI).toBeDefined();
      expect(ghCLI?.kind).toBe('cli');
    });
  });

  describe('findOwnership', () => {
    it('should find ownership for a subject', () => {
      const data = loader.load();
      const ownership = loader.findOwnership('flow:checkout', data);

      expect(ownership).toBeDefined();
      expect(ownership?.owners).toContain('atralice');
    });

    it('should return undefined for non-existent subject', () => {
      const data = loader.load();
      const ownership = loader.findOwnership('flow:nonexistent', data);

      expect(ownership).toBeUndefined();
    });
  });

  describe('findCriticality', () => {
    it('should find criticality for a subject', () => {
      const data = loader.load();
      const crit = loader.findCriticality('flow:checkout', data);

      expect(crit).toBeDefined();
      expect(crit?.level).toBe('critical');
    });

    it('should return undefined for non-existent subject', () => {
      const data = loader.load();
      const crit = loader.findCriticality('flow:nonexistent', data);

      expect(crit).toBeUndefined();
    });
  });

  describe('getRoleCaps', () => {
    it('should return capabilities for a role', () => {
      const data = loader.load();
      const caps = loader.getRoleCaps('senior', data);

      expect(caps).toContain('db:write');
      expect(caps).toContain('flows:read');
    });

    it('should return undefined for non-existent role', () => {
      const data = loader.load();
      const caps = loader.getRoleCaps('nonexistent', data);

      expect(caps).toBeUndefined();
    });
  });

  describe('loadStats', () => {
    it('should reset counters on each load() call', () => {
      const brokenRepoPath = path.join(process.cwd(), '__tests__', 'fixtures', 'broken-repo');
      const brokenLoader = new MapLoader(brokenRepoPath);

      // First load
      brokenLoader.load();
      const firstFailed = brokenLoader.loadStats.flows.failed;
      const firstDuplicates = brokenLoader.loadStats.flows.duplicates;
      const firstMissingIds = brokenLoader.loadStats.flows.missingIds;

      expect(firstFailed).toBeGreaterThan(0);
      expect(firstDuplicates).toBeGreaterThan(0);
      expect(firstMissingIds).toBeGreaterThan(0);

      // Second load - stats should be the same, not doubled
      brokenLoader.load();
      expect(brokenLoader.loadStats.flows.failed).toBe(firstFailed);
      expect(brokenLoader.loadStats.flows.duplicates).toBe(firstDuplicates);
      expect(brokenLoader.loadStats.flows.missingIds).toBe(firstMissingIds);
    });
  });
});
