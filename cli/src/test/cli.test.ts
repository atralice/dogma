import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { validate } from '../validator.js';
import { pack } from '../packer.js';
import { whoowns } from '../whoowns.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcTestDir = join(__dirname, '..', '..', 'src', 'test');
const fixturesDir = join(srcTestDir, 'fixtures');
const workspaceRoot = join(__dirname, '..', '..', '..');

test('validate - valid fixture passes', () => {
  const validDir = join(fixturesDir, 'valid');
  const errors = validate(validDir);
  assert.equal(errors.length, 0, `Expected no errors, got: ${errors.join('\n')}`);
});

test('validate - bad refs detected', () => {
  const badRefsDir = join(fixturesDir, 'bad-refs');
  const errors = validate(badRefsDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('unknown surface "nonexistent"')), 'Should detect unknown surface');
  assert.ok(errors.some(e => e.includes('unknown zone "missing-zone"')), 'Should detect unknown zone');
  assert.ok(errors.some(e => e.includes('unknown feature "missing-feature"')), 'Should detect unknown feature');
});

test('validate - bad enums detected', () => {
  const badEnumsDir = join(fixturesDir, 'bad-enums');
  const errors = validate(badEnumsDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('invalid value "invalid-status"')), 'Should detect invalid surface status');
  assert.ok(errors.some(e => e.includes('invalid value "invalid-feature-status"')), 'Should detect invalid feature status');
});

test('validate - duplicate IDs detected', () => {
  const duplicatesDir = join(fixturesDir, 'duplicates');
  const errors = validate(duplicatesDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('duplicate id "dup"')), 'Should detect duplicate IDs');
});

test('validate - ID mismatch detected', () => {
  const idMismatchDir = join(fixturesDir, 'id-mismatch');
  const errors = validate(idMismatchDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(
    errors.some(e => e.includes('does not match filename') && e.includes('wrong-id') && e.includes('correct-filename')),
    'Should detect ID/filename mismatch'
  );
});

test('validate - malformed YAML detected', () => {
  const malformedDir = join(fixturesDir, 'malformed');
  const errors = validate(malformedDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('features/bad.yaml')), 'Should report malformed file');
});

test('validate - empty YAML detected', () => {
  const emptyDir = join(fixturesDir, 'empty-yaml');
  const errors = validate(emptyDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('empty or invalid YAML')), 'Should detect empty YAML');
});

test('validate - ownership not array detected', () => {
  const ownershipDir = join(fixturesDir, 'ownership-not-array');
  const errors = validate(ownershipDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('expected array')), 'Should detect non-array ownership');
});

test('validate - pattern refs validated', () => {
  const patternRefDir = join(fixturesDir, 'pattern-ref');
  const errors = validate(patternRefDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('unknown pattern "missing"')), 'Should detect missing pattern');
  assert.ok(!errors.some(e => e.includes('unknown pattern "existing"')), 'Should not error on existing pattern');
});

test('validate - real seed (smoke test)', () => {
  const errors = validate(workspaceRoot);
  assert.equal(errors.length, 0, `Expected no errors in real seed, got: ${errors.join('\n')}`);
});

test('pack - valid fixture feature', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = pack(validDir, 'map-pack');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'feature');
  
  const data = result.data as any;
  assert.equal(data.feature.id, 'map-pack');
  assert.equal(data.surface.id, 'cli');
  assert.ok(Array.isArray(data.zones));
  assert.ok(Array.isArray(data.decisions));
});

test('pack - valid fixture surface', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = pack(validDir, 'surface:cli');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'surface');
  
  const data = result.data as any;
  assert.equal(data.surface.id, 'cli');
  assert.ok(Array.isArray(data.features));
  assert.ok(data.features.length > 0);
});

test('pack - unknown feature throws', () => {
  const validDir = join(fixturesDir, 'valid');
  assert.throws(
    () => pack(validDir, 'feature:nonexistent'),
    /Feature not found/
  );
});

test('pack - unknown surface throws', () => {
  const validDir = join(fixturesDir, 'valid');
  assert.throws(
    () => pack(validDir, 'surface:nonexistent'),
    /Surface not found/
  );
});

test('pack - duplicates throw before packing', () => {
  const duplicatesDir = join(fixturesDir, 'duplicates');
  assert.throws(
    () => pack(duplicatesDir, 'dup'),
    /Duplicate/
  );
});

test('pack - real seed (smoke test)', () => {
  const result = pack(workspaceRoot, 'map-pack');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'feature');
  
  const data = result.data as any;
  assert.equal(data.feature.id, 'map-pack');
});

test('whoowns - known feature', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, 'feature:map-pack');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-pack');
  assert.ok(single.ownership, 'Should have ownership');
  assert.ok(single.criticality, 'Should have criticality');
  assert.equal(single.criticality.level, 'critical');
});

test('whoowns - infer feature from bare id', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, 'map-pack');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-pack');
  assert.ok(single.ownership, 'Should have ownership');
});

test('whoowns - zone query', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, 'zone:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'zone:cli');
  assert.ok(single.criticality, 'Should have criticality');
  assert.equal(single.criticality.level, 'critical');
});

test('whoowns - surface query', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, 'surface:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'surface:cli');
  assert.ok(single.ownership, 'Should have ownership');
  assert.deepEqual(single.ownership.owners, ['atralice']);
  assert.ok(single.metadata, 'Should have metadata');
  assert.equal(single.metadata.title, 'CLI');
});

test('whoowns - null criticality when absent', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, 'surface:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'surface:cli');
  assert.strictEqual(single.criticality, null, 'Should have null criticality when absent');
});

test('whoowns - unknown subject throws', () => {
  const validDir = join(fixturesDir, 'valid');
  assert.throws(
    () => whoowns(validDir, 'feature:nonexistent'),
    /Subject not found/
  );
});

test('whoowns - no subject returns criticals', () => {
  const validDir = join(fixturesDir, 'valid');
  const result = whoowns(validDir, null);
  
  assert.ok(Array.isArray(result), 'Should return array');
  assert.ok(result.length > 0, 'Should have at least one critical subject');
  assert.ok(result.every((r: any) => r.criticality?.level === 'critical'), 'All should be critical');
});

test('whoowns - real seed (smoke test)', () => {
  const result = whoowns(workspaceRoot, 'feature:map-whoowns');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-whoowns');
  assert.ok(single.ownership, 'Should have ownership');
  assert.ok(single.metadata, 'Should have metadata');
  assert.equal(single.metadata.title, 'Map WhoOwns');
});
