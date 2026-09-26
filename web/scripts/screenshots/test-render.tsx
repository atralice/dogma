#!/usr/bin/env tsx
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, Text, Panel, PanelHeader, PanelBody } from '../../../ui/dist/index.js';

console.log('Testing basic components...');

try {
  const html = renderToStaticMarkup(
    <div>
      <Text variant="body">Hello World</Text>
      <Button variant="primary">Click me</Button>
    </div>
  );
  console.log('✓ Basic components render OK');
  console.log('HTML length:', html.length);
} catch (err) {
  console.error('✗ Basic render failed:', err);
}

try {
  const html = renderToStaticMarkup(
    <Panel>
      <PanelHeader title="Test" />
      <PanelBody>
        <Text variant="body">Content</Text>
      </PanelBody>
    </Panel>
  );
  console.log('✓ Panel renders OK');
} catch (err) {
  console.error('✗ Panel render failed:', err);
}
