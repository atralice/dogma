'use client';

import { useState, useEffect } from 'react';
import { Button, Callout, CodeBlock, Disclosure, InlineCode, Panel, PanelBody, PanelHeader, Text, TextLink } from '@appmap/ui';
import { RepoHeader } from './RepoHeader';

export default function EmptyMapState({ owner, repo }: { owner: string; repo: string }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const quickStartCommand = origin 
    ? `curl -fsSL "${origin}/install/seed.sh" | bash -s -- '${owner}' '${repo}'`
    : `curl -fsSL "https://YOUR-HOST/install/seed.sh" | bash -s -- '${owner}' '${repo}'`;

  const copyQuickStart = () => {
    navigator.clipboard.writeText(quickStartCommand);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const detailedSteps = `# In your local ${repo} clone:

# 1. Create .map directory
mkdir -p .map/surfaces .map/features .map/zones

# 2. Create appmap.yaml (schema v3)
cat > .map/appmap.yaml << 'EOF'
schema_version: 3
name: ${repo}
github: ${owner}/${repo}
modes:
  - eng
EOF

# 3. Create a surface
cat > .map/surfaces/core.yaml << 'EOF'
id: core
title: Core
what: Main product surface
owners:
  - ${owner}
status: active
EOF

# 4. Create a feature
cat > .map/features/example.yaml << 'EOF'
id: example
surface: core
title: Example Feature
what: Example feature to demonstrate AppMap
status: building
owners:
  - ${owner}
EOF

# 5. Create a zone
cat > .map/zones/main.yaml << 'EOF'
id: main
kind: package
title: Main codebase
paths:
  - src/**
EOF

# 6. Validate (if map CLI is installed)
map validate

# 7. Commit and push
git add .map/
git commit -m "Add AppMap configuration"
git push`;

  return (
    <div>
      <RepoHeader owner={owner} repo={repo} />

      <main style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
        <Panel>
          <PanelHeader title="Install map" />
          <PanelBody>
            <Text as="p" style={{ marginBottom: '24px' }}>
              <Text as="strong">{owner}/{repo}</Text> doesn't have a <InlineCode>.map/</InlineCode> directory yet.
            </Text>

            <section style={{ marginBottom: '24px' }}>
              <Text as="h3" variant="heading" style={{ marginBottom: '4px' }}>Quick Start</Text>
              <Text as="p" tone="muted" style={{ marginBottom: '12px' }}>
                Run this command in your local <InlineCode>{repo}</InlineCode> clone:
              </Text>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                <CodeBlock style={{ flex: 1, minWidth: 0 }}>{quickStartCommand}</CodeBlock>
                <Button variant="primary" size="sm" onClick={copyQuickStart} style={{ marginTop: '8px' }}>
                  {copied ? '✓ Copied' : 'Copy'}
                </Button>
              </div>

              <Text as="p" variant="small" tone="muted" style={{ marginTop: '12px', marginBottom: '12px' }}>
                Creates minimal schema-v3 seed under <InlineCode>.map/</InlineCode>, validates, and prints git instructions.
              </Text>

              <Disclosure summary="Detailed steps">
                <CodeBlock prompt={null} style={{ maxHeight: '500px' }}>{detailedSteps}</CodeBlock>
              </Disclosure>
            </section>

            <Callout tone="pending" title="After pushing your map:" style={{ marginBottom: '24px' }}>
              <ol style={{ margin: 0, paddingLeft: '20px' }}>
                <li>Wait a few seconds for GitHub to sync</li>
                <li>
                  <TextLink href={`/r/${owner}/${repo}`}>
                    Refresh this page
                  </TextLink>{' '}
                  to see your map
                </li>
                <li>Browse surfaces, features, and zones in the dashboard</li>
              </ol>
            </Callout>

            <Text as="p" tone="muted">
              <Text as="strong" tone="default">Note:</Text> AppMap web is read-only. All map editing happens via git commits.
            </Text>
            <Text as="p" tone="muted" style={{ marginTop: '8px' }}>
              See <TextLink href="https://github.com/atralice/appmap" target="_blank" rel="noopener">schema docs</TextLink> for more details on surfaces, features, zones, and decisions.
            </Text>
          </PanelBody>
        </Panel>
      </main>
    </div>
  );
}
