'use client';

import { signIn } from 'next-auth/react';
import { Button, Panel, PanelBody, Text } from '@appmap/ui';

/**
 * `handoffUrl` is set on previews: sign-in runs on production, which hands the session back.
 * `invite`: the code of an invitation link, for a person with no GitHub account (#93).
 */
export function SignInCard({
  callbackUrl,
  handoffUrl,
  invite = null,
  notice = null,
}: {
  callbackUrl: string;
  handoffUrl: string | null;
  invite?: string | null;
  notice?: string | null;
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
            {notice && <Text as="p" tone="crit">{notice}</Text>}
            {invite ? (
              <>
                <Text as="p">The developer invited you to AppMap. You do not need a GitHub account.</Text>
                <Button variant="primary" onClick={() => signIn('invite', { code: invite, callbackUrl: '/' })} style={{ width: '100%' }}>
                  Accept the invitation and sign in
                </Button>
                <Text as="p" variant="small" tone="faint">The link works once. To sign in again later, ask the developer for a new link.</Text>
              </>
            ) : (
              <Button
                variant="primary"
                onClick={() => (handoffUrl ? window.location.assign(handoffUrl) : signIn('github', { callbackUrl }))}
                style={{ width: '100%' }}
              >
                Sign in with GitHub
              </Button>
            )}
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
