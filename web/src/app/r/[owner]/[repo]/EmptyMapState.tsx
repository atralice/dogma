'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { AppBar, Wordmark, Button, Panel, PanelHeader, PanelBody, Text, CodeBlock } from '@appmap/ui';

export default function EmptyMapState({ owner, repo }: { owner: string; repo: string }) {
  const [copied, setCopied] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [origin, setOrigin] = useState('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const quickStartCommand = origin 
    ? `curl -fsSL "${origin}/install/seed.sh" | bash -s -- ${owner} ${repo}`
    : `curl -fsSL "https://YOUR-HOST/install/seed.sh" | bash -s -- ${owner} ${repo}`;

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
      <AppBar>
        <Link href="/" style={{ textDecoration: 'none' }}>
          <Button variant="ghost" size="sm">← Back to repos</Button>
        </Link>
      </AppBar>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '32px 24px' }}>
        <Panel>
          <PanelHeader title="Install map" />
          <PanelBody>
            <Text variant="body" style={{ marginBottom: '24px' }}>
              <Text as="strong">{owner}/{repo}</Text> doesn't have a <code style={{ 
                fontFamily: '"Geist Mono", ui-monospace, monospace',
                fontSize: '13px',
                padding: '2px 4px',
                borderRadius: '2px',
                backgroundColor: '#1a1d20'
              }}>.map/</code> directory yet.
            </Text>
            
            <div style={{ marginBottom: '24px' }}>
              <Text variant="heading" style={{ marginBottom: '4px', display: 'block' }}>Quick Start</Text>
              <Text variant="body" tone="muted" style={{ marginBottom: '12px', display: 'block' }}>
                Run this command in your local <code style={{ 
                  fontFamily: '"Geist Mono", ui-monospace, monospace',
                  fontSize: '13px',
                  padding: '2px 4px',
                  borderRadius: '2px',
                  backgroundColor: '#1a1d20'
                }}>{repo}</code> clone:
              </Text>
              
              <div style={{ position: 'relative' }}>
                <CodeBlock>{quickStartCommand}</CodeBlock>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={copyQuickStart}
                  style={{
                    position: 'absolute',
                    top: '10px',
                    right: '12px',
                  }}
                >
                  {copied ? '✓ Copied' : 'Copy'}
                </Button>
              </div>

              <Text variant="small" tone="muted" style={{ marginTop: '12px' }}>
                Creates minimal schema-v3 seed under <code style={{ 
                  fontFamily: '"Geist Mono", ui-monospace, monospace',
                  fontSize: '12px'
                }}>.map/</code>, validates, and prints git instructions.
              </Text>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowDetails(!showDetails)}
                style={{ marginTop: '12px' }}
              >
                {showDetails ? '▼ Hide detailed steps' : '▶ Show detailed steps'}
              </Button>

              {showDetails && (
                <div style={{ marginTop: '12px' }}>
                  <CodeBlock prompt={null}>{detailedSteps}</CodeBlock>
                </div>
              )}
            </div>

            <div style={{ 
              padding: '16px',
              borderRadius: '4px',
              backgroundColor: 'rgba(242, 193, 78, 0.12)',
              borderLeft: '3px solid #f2c14e',
              marginBottom: '24px'
            }}>
              <Text variant="body" as="strong" style={{ marginBottom: '8px' }}>After pushing your map:</Text>
              <ol style={{ marginTop: '8px', paddingLeft: '20px' }}>
                <li style={{ marginBottom: '4px' }}>
                  <Text variant="body">Wait a few seconds for GitHub to sync</Text>
                </li>
                <li style={{ marginBottom: '4px' }}>
                  <Button 
                    variant="ghost"
                    size="sm"
                    onClick={() => window.location.reload()}
                    style={{ display: 'inline', padding: 0, height: 'auto' }}
                  >
                    Refresh this page
                  </Button>
                  <Text variant="body"> to see your map</Text>
                </li>
                <li>
                  <Text variant="body">Browse surfaces, features, and zones in the dashboard</Text>
                </li>
              </ol>
            </div>

            <div>
              <Text variant="body"><Text as="strong">Note:</Text>{' '}AppMap web is read-only. All map editing happens via git commits.</Text>
              <Text variant="body" tone="muted" style={{ marginTop: '8px', display: 'block' }}>
                See <a href="https://github.com/atralice/appmap" target="_blank" rel="noopener" style={{ color: '#cdf162', textDecoration: 'underline' }}>schema docs</a> for more details on surfaces, features, zones, and decisions.
              </Text>
            </div>
          </PanelBody>
        </Panel>
      </div>
    </div>
  );
}
