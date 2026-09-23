'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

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
      <div className="header">
        <div className="header-content">
          <Link href="/">← Back to repos</Link>
        </div>
      </div>

      <div className="container">
        <div className="card">
          <h2>Install map</h2>
          <p><strong>{owner}/{repo}</strong> doesn't have a <code>.map/</code> directory yet.</p>
          
          <div style={{ marginTop: '2rem' }}>
            <h3>Quick Start</h3>
            <p style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>
              Run this command in your local <code>{repo}</code> clone:
            </p>
            
            <div style={{ position: 'relative' }}>
              <pre style={{ 
                background: '#f5f5f5',
                padding: '1rem',
                borderRadius: '4px',
                overflow: 'auto',
                fontSize: '0.85rem',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-all',
              }}>
                <code>{quickStartCommand}</code>
              </pre>
              <button
                onClick={copyQuickStart}
                style={{
                  position: 'absolute',
                  top: '1rem',
                  right: '1rem',
                  padding: '0.5rem 1rem',
                  background: copied ? '#44ff44' : '#0070f3',
                  color: copied ? '#333' : 'white',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                }}
              >
                {copied ? '✓ Copied' : 'Copy'}
              </button>
            </div>

            <p style={{ marginTop: '1rem', fontSize: '0.9rem', color: '#666' }}>
              Creates minimal schema-v3 seed under <code>.map/</code>, validates, and prints git instructions.
            </p>

            <button
              onClick={() => setShowDetails(!showDetails)}
              style={{
                marginTop: '1rem',
                background: 'none',
                border: 'none',
                color: '#0070f3',
                textDecoration: 'underline',
                cursor: 'pointer',
                padding: 0,
                font: 'inherit',
                fontSize: '0.9rem',
              }}
            >
              {showDetails ? '▼ Hide detailed steps' : '▶ Show detailed steps'}
            </button>

            {showDetails && (
              <div style={{ marginTop: '1rem' }}>
                <pre style={{ 
                  background: '#f5f5f5',
                  padding: '1rem',
                  borderRadius: '4px',
                  overflow: 'auto',
                  maxHeight: '500px',
                  fontSize: '0.85rem',
                }}>
                  <code>{detailedSteps}</code>
                </pre>
              </div>
            )}
          </div>

          <div style={{ marginTop: '2rem', padding: '1rem', background: '#fffbf0', borderRadius: '4px' }}>
            <h4>After pushing your map:</h4>
            <ol style={{ marginTop: '0.5rem', paddingLeft: '1.5rem' }}>
              <li>Wait a few seconds for GitHub to sync</li>
              <li><button 
                onClick={() => window.location.reload()}
                style={{
                  display: 'inline',
                  background: 'none',
                  border: 'none',
                  color: '#0070f3',
                  textDecoration: 'underline',
                  cursor: 'pointer',
                  padding: 0,
                  font: 'inherit',
                }}
              >
                Refresh this page
              </button> to see your map</li>
              <li>Browse surfaces, features, and zones in the dashboard</li>
            </ol>
          </div>

          <div style={{ marginTop: '2rem', fontSize: '0.9rem', color: '#666' }}>
            <p><strong>Note:</strong> AppMap web is read-only. All map editing happens via git commits.</p>
            <p style={{ marginTop: '0.5rem' }}>
              See <a href="https://github.com/atralice/appmap" target="_blank" rel="noopener">schema docs</a> for more details on surfaces, features, zones, and decisions.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
