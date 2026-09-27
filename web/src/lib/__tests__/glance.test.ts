import { describe, test } from 'node:test';
import assert from 'node:assert';
import type { AppMap, Feature, Surface, Zone, Decision } from '@appmap/core';
import {
  displayStatus,
  buildGlance,
  buildSurfaceView,
  buildFeatureView,
  buildZoneView,
  type DisplayStatus,
} from '../glance';

const baseConfig = { schema_version: 3, name: 'TestApp', github: 'test/repo', modes: [], description: 'A test app' };

const createFeature = (id: string, surface: string, status: Feature['status'], title: string = id): Feature => ({
  id,
  surface,
  title,
  what: `What is ${id}`,
  status,
  owners: ['alice'],
});

const createSurface = (id: string, title: string = id, status?: Surface['status']): Surface => ({
  id,
  title,
  what: `What is ${id}`,
  owners: ['bob'],
  status,
});

const createZone = (id: string, title: string = id): Zone => ({
  id,
  kind: 'service',
  title,
  paths: [`src/${id}`],
});

describe('displayStatus', () => {
  test('building => in-flight', () => {
    assert.strictEqual(displayStatus('building'), 'in-flight');
  });

  test('shipped => shipped', () => {
    assert.strictEqual(displayStatus('shipped'), 'shipped');
  });

  test('candidate => parked', () => {
    assert.strictEqual(displayStatus('candidate'), 'parked');
  });

  test('deprecated => null', () => {
    assert.strictEqual(displayStatus('deprecated'), null);
  });

  test('unknown status => parked with warning', () => {
    const warnings: string[] = [];
    assert.strictEqual(displayStatus('unknown' as any, warnings), 'parked');
    assert.strictEqual(warnings.length, 1);
    assert.match(warnings[0], /Unknown status "unknown"/);
  });
});

describe('buildGlance', () => {
  test('includes name and description', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [],
      features: [],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    assert.strictEqual(glance.name, 'TestApp');
    assert.strictEqual(glance.description, 'A test app');
  });

  test('counts exclude deprecated features', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
        { file: 'f/2.yaml', data: createFeature('2', 'a', 'building') },
        { file: 'f/3.yaml', data: createFeature('3', 'a', 'candidate') },
        { file: 'f/4.yaml', data: createFeature('4', 'a', 'deprecated') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    assert.strictEqual(glance.totals.features, 3);
    assert.strictEqual(glance.totals.shipped, 1);
    assert.strictEqual(glance.totals.inFlight, 1);
    assert.strictEqual(glance.totals.parked, 1);
    assert.strictEqual(glance.totals.deprecatedHidden, 1);
  });

  test('deprecated surfaces are hidden and their features excluded from totals', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Active') },
        { file: 's/d.yaml', data: createSurface('d', 'Deprecated', 'deprecated') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped', 'Active Feature') },
        { file: 'f/2.yaml', data: createFeature('2', 'd', 'shipped', 'Hidden Feature') },
        { file: 'f/3.yaml', data: createFeature('3', 'd', 'building', 'In Flight Hidden') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    // Surfaces: only active surface is counted
    assert.strictEqual(glance.totals.surfaces, 1);
    assert.strictEqual(glance.surfaces.length, 1);
    assert.strictEqual(glance.surfaces[0].id, 'a');
    // Features: only feature on active surface is counted
    assert.strictEqual(glance.totals.features, 1);
    assert.strictEqual(glance.totals.shipped, 1);
    assert.strictEqual(glance.totals.inFlight, 0);
    assert.strictEqual(glance.totals.deprecatedHidden, 2);
    // In-flight list should not include feature on deprecated surface
    assert.strictEqual(glance.inFlight.length, 0);
  });

  test('in-flight list contains only building features', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'building', 'Feature One') },
        { file: 'f/2.yaml', data: createFeature('2', 'a', 'shipped', 'Feature Two') },
        { file: 'f/3.yaml', data: createFeature('3', 'a', 'building', 'Feature Three') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    assert.strictEqual(glance.inFlight.length, 2);
    assert.strictEqual(glance.inFlight[0].title, 'Feature One');
    assert.strictEqual(glance.inFlight[1].title, 'Feature Three');
  });

  test('features are sorted: in-flight, shipped, parked, then alphabetically', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'candidate', 'Zebra') },
        { file: 'f/2.yaml', data: createFeature('2', 'a', 'shipped', 'Apple') },
        { file: 'f/3.yaml', data: createFeature('3', 'a', 'building', 'Banana') },
        { file: 'f/4.yaml', data: createFeature('4', 'a', 'shipped', 'Cherry') },
        { file: 'f/5.yaml', data: createFeature('5', 'a', 'building', 'Avocado') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    const surface = glance.surfaces[0];
    const titles = surface.features.map(f => f.title);
    // in-flight first (Avocado, Banana), then shipped (Apple, Cherry), then parked (Zebra)
    assert.deepStrictEqual(titles, ['Avocado', 'Banana', 'Apple', 'Cherry', 'Zebra']);
  });

  test('surface counts add up to repo totals', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
        { file: 's/b.yaml', data: createSurface('b', 'Surface B') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
        { file: 'f/2.yaml', data: createFeature('2', 'a', 'building') },
        { file: 'f/3.yaml', data: createFeature('3', 'b', 'candidate') },
        { file: 'f/4.yaml', data: createFeature('4', 'b', 'shipped') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, []);
    
    const surfaceTotals = glance.surfaces.reduce((acc, s) => ({
      total: acc.total + s.counts.total,
      shipped: acc.shipped + s.counts.shipped,
      inFlight: acc.inFlight + s.counts.inFlight,
      parked: acc.parked + s.counts.parked,
    }), { total: 0, shipped: 0, inFlight: 0, parked: 0 });
    
    assert.strictEqual(surfaceTotals.total, glance.totals.features);
    assert.strictEqual(surfaceTotals.shipped, glance.totals.shipped);
    assert.strictEqual(surfaceTotals.inFlight, glance.totals.inFlight);
    assert.strictEqual(surfaceTotals.parked, glance.totals.parked);
  });

  test('merges load warnings and view warnings', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'unknown' as any) },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const glance = buildGlance(map, ['load warning']);
    assert.strictEqual(glance.warnings.length, 2);
    assert.strictEqual(glance.warnings[0], 'load warning');
    assert.match(glance.warnings[1], /Unknown status/);
  });
});

describe('buildSurfaceView', () => {
  test('returns null for deprecated surface', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/d.yaml', data: createSurface('d', 'Deprecated', 'deprecated') },
      ],
      features: [],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildSurfaceView(map, 'd', [], []);
    assert.strictEqual(view, null);
  });

  test('empty surface has zero features', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/empty.yaml', data: createSurface('empty', 'Empty Surface') },
      ],
      features: [],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildSurfaceView(map, 'empty', [], []);
    assert.strictEqual(view!.features.length, 0);
    assert.strictEqual(view!.title, 'Empty Surface');
  });

  test('includes criticality', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [
        { subject: 'feature:1', level: 'critical' },
      ],
      errors: [],
    };
    const view = buildSurfaceView(map, 'a', map.criticality, map.ownership);
    assert.strictEqual(view!.features[0].criticality, 'critical');
  });

  test('resolves feature owners from ownership.yaml with fallback', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
        { file: 'f/2.yaml', data: createFeature('2', 'a', 'building') },
      ],
      zones: [],
      decisions: [],
      ownership: [
        { subject: 'feature:1', owners: ['bob', 'charlie'] },
      ],
      criticality: [],
      errors: [],
    };
    const view = buildSurfaceView(map, 'a', map.criticality, map.ownership);
    assert.deepStrictEqual(view!.features.find(f => f.id === '1')!.owners, ['bob', 'charlie']);
    assert.deepStrictEqual(view!.features.find(f => f.id === '2')!.owners, ['alice']);
  });
});

describe('buildFeatureView', () => {
  test('returns null for deprecated feature', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [],
      features: [
        { file: 'f/d.yaml', data: createFeature('d', 'a', 'deprecated') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildFeatureView(map, 'd', [], [], []);
    assert.strictEqual(view, null);
  });

  test('includes zones with titles', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: { ...createFeature('1', 'a', 'shipped'), zones: ['api', 'db'] } },
      ],
      zones: [
        { file: 'z/api.yaml', data: createZone('api', 'API Service') },
        { file: 'z/db.yaml', data: createZone('db', 'Database') },
      ],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildFeatureView(map, '1', [], [], []);
    assert.strictEqual(view!.zones.length, 2);
    assert.strictEqual(view!.zones[0].title, 'API Service');
    assert.strictEqual(view!.zones[1].title, 'Database');
  });

  test('filters decisions by feature subject', () => {
    const decisions: Decision[] = [
      {
        id: 'd1',
        subjects: ['feature:1', 'zone:api'],
        status: 'confirmed',
        chosen: 'REST',
        rejected: 'GraphQL',
        why_chosen: 'Simpler',
        why_rejected: 'Too complex',
      },
      {
        id: 'd2',
        subjects: ['feature:2'],
        status: 'confirmed',
        chosen: 'SQL',
        rejected: 'NoSQL',
        why_chosen: 'ACID',
        why_rejected: 'Eventual consistency',
      },
    ];
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
      ],
      zones: [],
      decisions: decisions.map((d, i) => ({ file: `d/${i}.yaml`, data: d })),
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildFeatureView(map, '1', [], [], decisions);
    assert.strictEqual(view!.decisions.length, 1);
    assert.strictEqual(view!.decisions[0].id, 'd1');
  });

  test('resolves owners from ownership.yaml', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
      ],
      zones: [],
      decisions: [],
      ownership: [
        { subject: 'feature:1', owners: ['bob', 'charlie'] },
      ],
      criticality: [],
      errors: [],
    };
    const view = buildFeatureView(map, '1', map.ownership, [], []);
    assert.deepStrictEqual(view!.owners, ['bob', 'charlie']);
  });

  test('falls back to feature file owners when not in ownership.yaml', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: createFeature('1', 'a', 'shipped') },
      ],
      zones: [],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildFeatureView(map, '1', [], [], []);
    assert.deepStrictEqual(view!.owners, ['alice']);
  });
});

describe('buildZoneView', () => {
  test('lists features using the zone', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: { ...createFeature('1', 'a', 'shipped', 'Feature One'), zones: ['api'] } },
        { file: 'f/2.yaml', data: { ...createFeature('2', 'a', 'building', 'Feature Two'), zones: ['api', 'db'] } },
        { file: 'f/3.yaml', data: { ...createFeature('3', 'a', 'shipped', 'Feature Three'), zones: ['db'] } },
      ],
      zones: [
        { file: 'z/api.yaml', data: createZone('api', 'API Service') },
      ],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildZoneView(map, 'api');
    assert.strictEqual(view!.usedByFeatures.length, 2);
    assert.strictEqual(view!.usedByFeatures[0].title, 'Feature One');
    assert.strictEqual(view!.usedByFeatures[1].title, 'Feature Two');
  });

  test('excludes deprecated features from used-by list', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/a.yaml', data: createSurface('a', 'Surface A') },
      ],
      features: [
        { file: 'f/1.yaml', data: { ...createFeature('1', 'a', 'shipped'), zones: ['api'] } },
        { file: 'f/2.yaml', data: { ...createFeature('2', 'a', 'deprecated'), zones: ['api'] } },
      ],
      zones: [
        { file: 'z/api.yaml', data: createZone('api', 'API Service') },
      ],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildZoneView(map, 'api');
    assert.strictEqual(view!.usedByFeatures.length, 1);
    assert.strictEqual(view!.usedByFeatures[0].id, '1');
  });

  test('excludes features on deprecated surfaces from used-by list', () => {
    const map: AppMap = {
      config: baseConfig,
      surfaces: [
        { file: 's/active.yaml', data: createSurface('active', 'Active Surface') },
        { file: 's/deprecated.yaml', data: { ...createSurface('deprecated', 'Deprecated Surface'), status: 'deprecated' } },
      ],
      features: [
        { file: 'f/1.yaml', data: { ...createFeature('1', 'active', 'shipped'), zones: ['api'] } },
        { file: 'f/2.yaml', data: { ...createFeature('2', 'deprecated', 'shipped'), zones: ['api'] } },
      ],
      zones: [
        { file: 'z/api.yaml', data: createZone('api', 'API Service') },
      ],
      decisions: [],
      ownership: [],
      criticality: [],
      errors: [],
    };
    const view = buildZoneView(map, 'api');
    assert.strictEqual(view!.usedByFeatures.length, 1);
    assert.strictEqual(view!.usedByFeatures[0].id, '1');
  });
});
