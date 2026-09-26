// @ts-nocheck
'use client';

import { signIn } from 'next-auth/react';
import { Button, Panel, PanelBody, Text } from '@appmap/ui';

export default function SignIn() {
  return (
    <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '0 24px', textAlign: 'center' }}>
      <Panel>
        <PanelBody>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
            <Text variant="title">AppMap Mission Control</Text>
            <Text variant="body" tone="muted">
              Repo-centric software map for agent-speed teams
            </Text>
            <Button
              variant="primary"
              onClick={() => signIn('github', { callbackUrl: '/' })}
              style={{ width: '100%' }}
            >
              Sign in with GitHub
            </Button>
          </div>
        </PanelBody>
      </Panel>
    </div>
  );
}
