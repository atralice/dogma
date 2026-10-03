'use client';

import { Button, Callout } from '@appmap/ui';

/**
 * What a page shows when its server render throws, for example when a GitHub call times out
 * (`github()` in lib/github.ts). Production hides server error messages, so the text names the likely cause.
 */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
      <Callout tone="crit" title="Couldn't load this page" role="alert">
        AppMap could not get an answer from GitHub. GitHub may be down or slow. Try again in a minute.
        {process.env.NODE_ENV === 'development' && <><br />{error.message}</>}
        {error.digest && <><br />Error id: {error.digest}</>}
      </Callout>
      <div style={{ marginTop: '16px' }}>
        <Button onClick={retry}>Try again</Button>
      </div>
    </main>
  );
}
