// @ts-nocheck
'use client';

import { Panel, PanelBody, Text } from '@appmap/ui';

export default function NotFound() {
  return (
    <div style={{ maxWidth: '800px', margin: '4rem auto', padding: '0 24px' }}>
      <Panel>
        <PanelBody>
          <Text variant="title" style={{ marginBottom: '8px' }}>404 - Page Not Found</Text>
          <Text variant="body" tone="muted">
            The page you're looking for doesn't exist.
          </Text>
        </PanelBody>
      </Panel>
    </div>
  );
}
