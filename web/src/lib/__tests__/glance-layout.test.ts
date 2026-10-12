import { describe, test } from 'node:test';
import assert from 'node:assert';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import GlanceView from '../../app/r/[owner]/[repo]/GlanceView';
import type { GlanceView as GlanceViewModel } from '../glance';

const glance: GlanceViewModel = {
  name: 'TestApp',
  description: 'A test app',
  totals: { surfaces: 1, features: 2, modules: 3, critical: 0, decisions: 4, deprecatedHidden: 0 },
  flows: [{ id: 'join', title: 'Join', what: 'A member joins', critical: false, features: [] }],
  surfaces: [{ id: 'a', title: 'Alpha', what: 'What is a', critical: false, features: [] }],
  internal: [{ id: 'db', title: 'Database', what: 'Stores data', critical: false }],
  warnings: [],
};

describe('GlanceView layout', () => {

  test('flows come first; internal features are behind the scenes; surfaces have no section or page (D-145-4, D-46)', () => {
    const html = renderToStaticMarkup(createElement(GlanceView, { owner: 'o', repo: 'r', glance }));
    const flows = html.indexOf('id="flows-title"');
    const behind = html.indexOf('id="behind-the-scenes-title"');
    assert.ok(flows >= 0 && flows < behind, 'flows, then behind the scenes');
    assert.ok(!html.includes('id="surfaces-title"') && !html.includes('/r/o/r/s/'), 'no surfaces section and no surface page links');
    assert.ok(html.includes('href="/r/o/r/fl/join"'), 'a flow links to its flow page');
    assert.ok(html.slice(behind).includes('href="/r/o/r/f/db"'), 'an internal feature links to its page');
    // A map with no flows and no internal features shows neither section.
    const bare = renderToStaticMarkup(createElement(GlanceView, { owner: 'o', repo: 'r', glance: { ...glance, flows: [], internal: [] } }));
    assert.ok(!bare.includes('flows-title') && !bare.includes('behind-the-scenes-title'));
  });
});
