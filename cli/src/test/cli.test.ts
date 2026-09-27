import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { validate, pack, whoowns } from '../cli-adapter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcTestDir = join(__dirname, '..', '..', 'src', 'test');
const fixturesDir = join(srcTestDir, 'fixtures');
const workspaceRoot = join(__dirname, '..', '..', '..');

test('validate - valid fixture passes', async () => {
  const validDir = join(fixturesDir, 'valid');
  const errors = await validate(validDir);
  assert.equal(errors.length, 0, `Expected no errors, got: ${errors.join('\n')}`);
});

test('validate - bad refs detected', async () => {
  const badRefsDir = join(fixturesDir, 'bad-refs');
  const errors = await validate(badRefsDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('unknown surface "nonexistent"')), 'Should detect unknown surface');
  assert.ok(errors.some(e => e.includes('unknown zone "missing-zone"')), 'Should detect unknown zone');
  assert.ok(errors.some(e => e.includes('unknown feature "missing-feature"')), 'Should detect unknown feature');
});

test('validate - bad enums detected', async () => {
  const badEnumsDir = join(fixturesDir, 'bad-enums');
  const errors = await validate(badEnumsDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('invalid value "invalid-status"')), 'Should detect invalid surface status');
  assert.ok(errors.some(e => e.includes('invalid value "invalid-feature-status"')), 'Should detect invalid feature status');
});

test('validate - duplicate IDs detected', async () => {
  const duplicatesDir = join(fixturesDir, 'duplicates');
  const errors = await validate(duplicatesDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('duplicate id "dup"')), 'Should detect duplicate IDs');
});

test('validate - ID mismatch detected', async () => {
  const idMismatchDir = join(fixturesDir, 'id-mismatch');
  const errors = await validate(idMismatchDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(
    errors.some(e => e.includes('does not match filename') && e.includes('wrong-id') && e.includes('correct-filename')),
    'Should detect ID/filename mismatch'
  );
});

test('validate - malformed YAML detected', async () => {
  const malformedDir = join(fixturesDir, 'malformed');
  const errors = await validate(malformedDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('features/bad.yaml')), 'Should report malformed file');
});

test('validate - empty YAML detected', async () => {
  const emptyDir = join(fixturesDir, 'empty-yaml');
  const errors = await validate(emptyDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('empty or invalid YAML')), 'Should detect empty YAML');
});

test('validate - ownership not array detected', async () => {
  const ownershipDir = join(fixturesDir, 'ownership-not-array');
  const errors = await validate(ownershipDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('expected array')), 'Should detect non-array ownership');
});

test('validate - pattern refs validated', async () => {
  const patternRefDir = join(fixturesDir, 'pattern-ref');
  const errors = await validate(patternRefDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('unknown pattern "missing"')), 'Should detect missing pattern');
  assert.ok(!errors.some(e => e.includes('unknown pattern "existing"')), 'Should not error on existing pattern');
});

test('validate - valid description passes', async () => {
  const validDescDir = join(fixturesDir, 'valid-description');
  const errors = await validate(validDescDir);
  assert.equal(errors.length, 0, `Expected no errors for valid description, got: ${errors.join('\n')}`);
});

test('validate - empty description detected', async () => {
  const emptyDescDir = join(fixturesDir, 'empty-description');
  const errors = await validate(emptyDescDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('description') && e.includes('non-empty string')), 'Should detect empty description');
});

test('validate - non-string description detected', async () => {
  const nonStringDescDir = join(fixturesDir, 'non-string-description');
  const errors = await validate(nonStringDescDir);
  
  assert.ok(errors.length > 0, 'Expected validation errors');
  assert.ok(errors.some(e => e.includes('description') && e.includes('non-empty string')), 'Should detect non-string description');
});

test('validate - too long description warns', async () => {
  const tooLongDescDir = join(fixturesDir, 'too-long-description');
  const errors = await validate(tooLongDescDir);
  
  assert.ok(errors.length > 0, 'Expected validation warnings');
  assert.ok(errors.some(e => e.includes('description') && e.includes('160 characters')), 'Should warn about too long description');
});

test('validate - real seed (smoke test)', async () => {
  const errors = await validate(workspaceRoot);
  assert.equal(errors.length, 0, `Expected no errors in real seed, got: ${errors.join('\n')}`);
});

test('pack - valid fixture feature', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await pack(validDir, 'map-pack');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'feature');
  
  const data = result.data as any;
  assert.equal(data.feature.id, 'map-pack');
  assert.equal(data.surface.id, 'cli');
  assert.ok(Array.isArray(data.zones));
  assert.ok(Array.isArray(data.decisions));
});

test('pack - valid fixture surface', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await pack(validDir, 'surface:cli');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'surface');
  
  const data = result.data as any;
  assert.equal(data.surface.id, 'cli');
  assert.ok(Array.isArray(data.features));
  assert.ok(data.features.length > 0);
});

test('pack - unknown feature throws', async () => {
  const validDir = join(fixturesDir, 'valid');
  await assert.rejects(
    async () => await pack(validDir, 'feature:nonexistent'),
    /Feature not found/
  );
});

test('pack - unknown surface throws', async () => {
  const validDir = join(fixturesDir, 'valid');
  await assert.rejects(
    async () => await pack(validDir, 'surface:nonexistent'),
    /Surface not found/
  );
});

test('pack - duplicates throw before packing', async () => {
  const duplicatesDir = join(fixturesDir, 'duplicates');
  await assert.rejects(
    async () => await pack(duplicatesDir, 'dup'),
    /Duplicate/
  );
});

test('pack - real seed (smoke test)', async () => {
  const result = await pack(workspaceRoot, 'map-pack');
  
  assert.equal(result.schema_version, 3);
  assert.equal(result.type, 'feature');
  
  const data = result.data as any;
  assert.equal(data.feature.id, 'map-pack');
});

test('whoowns - known feature', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, 'feature:map-pack');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-pack');
  assert.ok(single.ownership, 'Should have ownership');
  assert.ok(single.criticality, 'Should have criticality');
  assert.equal(single.criticality.level, 'critical');
});

test('whoowns - infer feature from bare id', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, 'map-pack');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-pack');
  assert.ok(single.ownership, 'Should have ownership');
});

test('whoowns - zone query', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, 'zone:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'zone:cli');
  assert.ok(single.criticality, 'Should have criticality');
  assert.equal(single.criticality.level, 'critical');
});

test('whoowns - surface query', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, 'surface:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'surface:cli');
  assert.ok(single.ownership, 'Should have ownership');
  assert.deepEqual(single.ownership.owners, ['atralice']);
  assert.ok(single.metadata, 'Should have metadata');
  assert.equal(single.metadata.title, 'CLI');
});

test('whoowns - null criticality when absent', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, 'surface:cli');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'surface:cli');
  assert.strictEqual(single.criticality, null, 'Should have null criticality when absent');
});

test('whoowns - unknown subject throws', async () => {
  const validDir = join(fixturesDir, 'valid');
  await assert.rejects(
    async () => await whoowns(validDir, 'feature:nonexistent'),
    /Subject not found/
  );
});

test('whoowns - no subject returns criticals', async () => {
  const validDir = join(fixturesDir, 'valid');
  const result = await whoowns(validDir, null);
  
  assert.ok(Array.isArray(result), 'Should return array');
  assert.ok(result.length > 0, 'Should have at least one critical subject');
  assert.ok(result.every((r: any) => r.criticality?.level === 'critical'), 'All should be critical');
});

test('whoowns - real seed (smoke test)', async () => {
  const result = await whoowns(workspaceRoot, 'feature:map-whoowns');
  
  assert.ok(!Array.isArray(result), 'Should return single result');
  const single = result as any;
  assert.equal(single.subject, 'feature:map-whoowns');
  assert.ok(single.ownership, 'Should have ownership');
  assert.ok(single.metadata, 'Should have metadata');
  assert.equal(single.metadata.title, 'Map WhoOwns');
});
