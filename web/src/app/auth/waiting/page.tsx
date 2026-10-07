'use client';

import { Panel, PanelBody, Text } from '@appmap/ui';

/** An invited person and a private repo: D-29 keeps it closed until the developer answers D-93-1. */
export default function Waiting() {
  return (
    <div style={{ maxWidth: '520px', margin: '4rem auto', padding: '0 24px', textAlign: 'center' }}>
      <Panel>
        <PanelBody>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Text as="h1" variant="title">You are signed in</Text>
            <Text as="p">This app is private. For now, only people who can read it on GitHub can open it.</Text>
            <Text as="p" tone="muted">The developer must first decide if an invitation also opens a private app (decision D-93-1). Ask the developer.</Text>
          </div>
        </PanelBody>
      </Panel>
    </div>
  );
}
