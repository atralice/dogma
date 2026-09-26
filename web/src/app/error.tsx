// @ts-nocheck
'use client';

import { Panel, PanelBody, Text, Button } from '@appmap/ui';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div style={{ maxWidth: '800px', margin: '4rem auto', padding: '0 24px' }}>
      <Panel>
        <PanelBody>
          <Text variant="title" style={{ marginBottom: '8px' }}>Something went wrong</Text>
          <Text variant="body" tone="muted" style={{ marginBottom: '16px' }}>
            {error.message || 'An unexpected error occurred'}
          </Text>
          <Button onClick={reset}>Try again</Button>
        </PanelBody>
      </Panel>
    </div>
  );
}
