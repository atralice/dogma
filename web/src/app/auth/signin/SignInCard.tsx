'use client';

import { signIn } from 'next-auth/react';
import { Button, Callout, Panel, PanelBody, Text } from '@appmap/ui';

/** `handoffUrl` is set on previews: sign-in runs on production, which hands the session back. */
export function SignInCard({
  callbackUrl,
  handoffUrl,
  accessDenied,
}: {
  callbackUrl: string;
  handoffUrl: string | null;
  accessDenied: boolean;
}) {
  return (
    <div style={{ maxWidth: '500px', margin: '4rem auto', padding: '0 24px', textAlign: 'center' }}>
      <Panel>
        <PanelBody>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
            <Text as="h1" variant="title">AppMap Mission Control</Text>
            <Text variant="body" tone="muted">
              Repo-centric software map for agent-speed teams
            </Text>
            {accessDenied && (
              <Callout tone="crit" title="Access denied" role="alert" style={{ width: '100%', textAlign: 'left' }}>
                This GitHub account isn't on the allowlist for this deployment.
              </Callout>
            )}
            <Button
              variant="primary"
              onClick={() => (handoffUrl ? window.location.assign(handoffUrl) : signIn('github', { callbackUrl }))}
              style={{ width: '100%' }}
            >
              Sign in with GitHub
            </Button>
            {handoffUrl && (
              <Text as="p" variant="small" tone="faint">
                Preview deploy: you sign in through production, then come back here.
              </Text>
            )}
          </div>
        </PanelBody>
      </Panel>
    </div>
  );
}
