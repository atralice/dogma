'use client';

import Link from 'next/link';
import { AppBar, AppBarSpacer, Wordmark, Button, Panel, PanelHeader, PanelBody, Text } from '@appmap/ui';
import { colors } from '@/lib/theme';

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
  isAppMode: boolean;
}

export function RepoListClient({ userName, repos, error, isAppMode }: RepoListClientProps) {
  return (
    <div>
      <AppBar>
        <Wordmark />
        <AppBarSpacer />
        <Text variant="small">{userName}</Text>
        <a href="/api/auth/signout">
          <Button variant="secondary" size="sm">Sign out</Button>
        </a>
      </AppBar>

      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '32px 24px' }}>
        <Panel>
          <PanelHeader title="Select a Repository" />
          <PanelBody>
            <Text variant="body" tone="muted" style={{ marginBottom: '16px' }}>
              {isAppMode 
                ? 'Repositories where AppMap GitHub App is installed:' 
                : 'Choose a repository with a .map/ directory:'}
            </Text>
            
            {error ? (
              <div style={{ 
                padding: '16px', 
                borderRadius: '4px',
                backgroundColor: colors.critWash,
                borderLeft: `3px solid ${colors.crit}`
              }}>
                <Text variant="heading" tone="crit" style={{ marginBottom: '8px' }}>Configuration Error</Text>
                <Text variant="body">{error}</Text>
                {isAppMode && (
                  <Text variant="small" tone="muted" style={{ marginTop: '8px' }}>
                    Check GITHUB_APP_ID, GITHUB_APP_PRIVATE_KEY, and GITHUB_APP_INSTALLATION_ID environment variables.
                  </Text>
                )}
              </div>
            ) : repos.length === 0 ? (
              <div>
                <Text variant="body">
                  {isAppMode
                    ? 'No repositories found. Install the AppMap GitHub App on your repos.'
                    : 'No repositories with .map/appmap.yaml found.'}
                </Text>
                <Text variant="small" tone="muted" style={{ marginTop: '8px' }}>
                  {isAppMode
                    ? 'The GitHub App needs Contents: Read permission.'
                    : 'Make sure you have access to repositories with AppMap configurations.'}
                </Text>
              </div>
            ) : (
              <div style={{ 
                borderRadius: '4px',
                border: `1px solid ${colors.line}`,
                overflow: 'hidden'
              }}>
                {repos.map((repo, index) => (
                  <Link 
                    key={repo.fullName} 
                    href={`/r/${repo.owner}/${repo.repo}`}
                    style={{
                      display: 'block',
                      padding: '12px 16px',
                      borderBottom: index < repos.length - 1 ? `1px solid ${colors.line}` : 'none',
                      backgroundColor: 'transparent',
                      transition: 'background-color 120ms',
                      textDecoration: 'none',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = colors.raised}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <Text variant="body">{repo.fullName}</Text>
                    {!repo.hasMap && (
                      <Text variant="small" tone="muted" style={{ marginLeft: '8px' }}>(no .map/)</Text>
                    )}
                  </Link>
                ))}
              </div>
            )}
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}
