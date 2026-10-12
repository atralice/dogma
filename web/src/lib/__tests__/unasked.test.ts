import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { loadMap, type VirtualFS } from '@appmap/core';
import { unaskedModules } from '../unasked';

const disk: VirtualFS = {
  readFile: async (p) => (existsSync(p) ? readFileSync(p, 'utf-8') : null),
  exists: async (p) => existsSync(p),
  readDir: async (p) => (existsSync(p) ? readdirSync(p) : []),
};

test('unasked - the modules a change touched that its ticket does not name (#141)', async () => {
  const map = await loadMap(disk, join(__dirname, '..', '..', '..', '..', '.map'));
  // Ticket Prompt is built in web-tickets and web-db: a change to core is not in the ticket.
  assert.deepEqual(unaskedModules(map, ['feature:ticket-prompt'], ['feature:ticket-prompt', 'module:web-tickets', 'module:core']), ['Core library']);
  // A module named by itself, or through a flow of its features, is asked for.
  assert.deepEqual(unaskedModules(map, ['module:core'], ['module:core']), []);
  assert.deepEqual(unaskedModules(map, ['flow:send-work'], ['module:web-tickets', 'module:core']), []);
  // Map files and docs are in no feature: they are not flagged (D-141-2). CI is, through the merge gate.
  assert.deepEqual(unaskedModules(map, ['feature:ticket-prompt'], ['module:map-files', 'module:docs', 'module:ci']), ['CI workflows']);
  // A ticket that names no part gives no expectation: no flag (D-141-1).
  assert.deepEqual(unaskedModules(map, [], ['module:core']), []);
});
