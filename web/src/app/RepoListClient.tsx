'use client';

import Link from 'next/link';
import { ThemeToggle } from './ThemeToggle';
import { AppBar, AppBarSpacer, Callout, LinkButton, List, ListItem, Panel, PanelBody, PanelHeader, Text, Wordmark } from '@appmap/ui';

interface Repo {
  owner: string;
  repo: string;
  fullName: string;
  hasMap: boolean;
}

interface RepoListClientProps {
  userName: string | null | undefined;
  repos: Repo[];
  error: string | null;
  /** The error came from GitHub being down or slow, not from our setup. */
  githubUnavailable: boolean;
  isAppMode: boolean;
}

export function RepoListClient({ userName, repos, error, githubUnavailable, isAppMode }: RepoListClientProps) {
  return (
    <div>
      <AppBar>
        <Wordmark />
        <AppBarSpacer />
        <ThemeToggle />
        <Text variant="small" tone="muted">{userName}</Text>
        <LinkButton href="/api/auth/signout" size="sm">Sign out</LinkButton>
      </AppBar>

      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
        <Panel>
          <PanelHeader title="Select a Repository" meta={error ? undefined : repos.length} />
          <PanelBody>
            <Text as="p" tone="muted" style={{ marginBottom: '16px' }}>
              {isAppMode
                ? 'Repositories that have the AppMap GitHub App and that you can read on GitHub:'
                : 'Choose a repository with a .map/ directory:'}
            </Text>

            {error ? (
              <Callout tone="crit" title={githubUnavailable ? "Couldn't reach GitHub" : 'Configuration Error'} role="alert">
                <Text as="p">{error}</Text>
                {isAppMode && !githubUnavailable && (
                  <Text as="p" variant="small" tone="muted" style={{ marginTop: '8px' }}>
                    Check GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_APP_INSTALLATION_ID environment variables.
                  </Text>
                )}
              </Callout>
            ) : repos.length === 0 ? (
              <div>
                <Text as="p">
                  {isAppMode
                    ? 'No repositories found. Install the AppMap GitHub App on a repo that you can read on GitHub.'
                    : 'No repositories with .map/appmap.yaml found.'}
                </Text>
                <Text as="p" variant="small" tone="muted" style={{ marginTop: '8px' }}>
                  {isAppMode
                    ? 'The GitHub App needs Contents: Read permission.'
                    : 'Make sure you have access to repositories with AppMap configurations.'}
                </Text>
              </div>
            ) : (
              <List aria-label="Repositories">
                {repos.map((repo) => (
                  <ListItem
                    key={repo.fullName}
                    href={`/r/${repo.owner}/${repo.repo}`}
                    linkAs={Link}
                    title={repo.fullName}
                    meta={!repo.hasMap && <Text variant="small" tone="faint">no .map/</Text>}
                  />
                ))}
              </List>
            )}
          </PanelBody>
        </Panel>
      </main>
    </div>
  );
}
