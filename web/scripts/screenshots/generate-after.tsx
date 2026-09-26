#!/usr/bin/env tsx
import React from 'react';
import { join } from 'path';
import { captureScreenshot } from './capture.js';
import { fixtureRepos, fixtureMapData, fixturePackData } from './fixtures.js';

// Import components from built ui dist
import { AppBar, AppBarSpacer, Wordmark, Button, Panel, PanelHeader, PanelBody, Text, Tabs, CodeBlock, Tag } from '../../../ui/dist/index.js';

const outputDir = join(__dirname, '../../../docs/screenshots/pr13/after');
const stylesheets = [
  'file://' + join(__dirname, '../../../ui/dist/styles.css'),
];

async function generateScreenshots() {
  console.log('Generating AFTER screenshots (current branch)...\n');

  // 1. Sign-in page
  await captureScreenshot({
    component: (
      <div style={{ padding: '100px 20px', backgroundColor: '#13161a', minHeight: '100vh' }}>
        <div style={{ maxWidth: '400px', margin: '0 auto' }}>
          <Panel>
            <PanelHeader title="Sign in to AppMap Mission Control" />
            <PanelBody>
              <Text variant="body" tone="muted" style={{ marginBottom: '24px' }}>
                Sign in with your GitHub account to access your repositories.
              </Text>
              <Text variant="small" style={{ display: 'block', marginBottom: '16px', color: '#999' }}>
                (fixture data)
              </Text>
              <Button variant="primary">Sign in with GitHub</Button>
            </PanelBody>
          </Panel>
        </div>
      </div>
    ),
    filename: 'signin',
    outputDir,
    stylesheets,
  });

  // 2. Repository list
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <AppBar>
          <Wordmark />
          <AppBarSpacer />
          <Text variant="small">john.doe</Text>
          <a href="#signout" style={{ marginLeft: '12px' }}>
            <Button variant="secondary" size="sm">Sign out</Button>
          </a>
        </AppBar>
        
        <div style={{ maxWidth: '1200px', margin: '32px auto' }}>
          <Panel>
            <PanelHeader title="Select a Repository" />
            <PanelBody>
              <Text variant="body" tone="muted" style={{ marginBottom: '16px' }}>
                Choose a repository with a .map/ directory: (fixture data)
              </Text>
              <div style={{ borderRadius: '4px', border: '1px solid #24282c', overflow: 'hidden' }}>
                {fixtureRepos.map((repo, index) => (
                  <div key={repo.fullName} style={{
                    padding: '12px 16px',
                    borderBottom: index < fixtureRepos.length - 1 ? '1px solid #24282c' : 'none',
                  }}>
                    <Text variant="body">{repo.fullName}</Text>
                    {!repo.hasMap && <Text variant="small" tone="muted" style={{ marginLeft: '8px' }}>(no .map/)</Text>}
                  </div>
                ))}
              </div>
            </PanelBody>
          </Panel>
        </div>
      </div>
    ),
    filename: 'repo-list',
    outputDir,
    stylesheets,
  });

  // 3. Map View - Product tab
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <AppBar>
          <Wordmark />
          <AppBarSpacer />
          <Text variant="small">john.doe</Text>
        </AppBar>

        <div style={{ maxWidth: '1400px', margin: '24px auto' }}>
          <Text variant="heading" style={{ marginBottom: '8px' }}>acme/api-server</Text>
          <Text variant="small" tone="muted" style={{ marginBottom: '16px' }}>(fixture data)</Text>
          
          <div style={{
            padding: '16px',
            borderRadius: '4px',
            backgroundColor: 'rgba(242, 193, 78, 0.12)',
            borderLeft: '3px solid #f2c14e',
            marginBottom: '24px'
          }}>
            <Text variant="heading" tone="accent" style={{ marginBottom: '8px' }}>⚠️ Validation Warnings</Text>
            <ul style={{ margin: 0, paddingLeft: '20px' }}>
              {fixtureMapData.errors.map((err, i) => (
                <li key={i} style={{ marginBottom: '4px' }}>
                  <Text variant="body">
                    <Text as="strong">{err.file}</Text>: {err.error}
                  </Text>
                </li>
              ))}
            </ul>
          </div>

          <Tabs value="product" onChange={() => {}} items={[
            { id: 'product', label: 'Product' },
            { id: 'implementation', label: 'Implementation' },
            { id: 'control', label: 'Control' },
          ]} />
          
          <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: '16px', marginTop: '16px' }}>
            <Panel>
              <PanelHeader title="Surfaces" />
              <PanelBody>
                {fixtureMapData.surfaces.map((surface, i) => (
                  <div key={surface.id} style={{ 
                    padding: '8px 0', 
                    borderBottom: i < fixtureMapData.surfaces.length - 1 ? '1px solid #24282c' : 'none' 
                  }}>
                    <Text variant="body">{surface.name}</Text>
                  </div>
                ))}
              </PanelBody>
            </Panel>
            
            <Panel>
              <PanelHeader title="Features" />
              <PanelBody>
                {fixtureMapData.features.map((feature) => (
                  <div key={feature.id} style={{ marginBottom: '12px' }}>
                    <Text variant="body">{feature.name}</Text>
                    <Tag size="sm" style={{ marginLeft: '8px' }}>{feature.surface}</Tag>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          </div>
        </div>
      </div>
    ),
    filename: 'map-view-product',
    outputDir,
    stylesheets,
  });

  // 4. Map View - Implementation tab
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <AppBar>
          <Wordmark />
          <AppBarSpacer />
          <Text variant="small">john.doe</Text>
        </AppBar>

        <div style={{ maxWidth: '1400px', margin: '24px auto' }}>
          <Text variant="heading" style={{ marginBottom: '8px' }}>acme/api-server</Text>
          <Text variant="small" tone="muted" style={{ marginBottom: '16px' }}>(fixture data)</Text>

          <Tabs value="implementation" onChange={() => {}} items={[
            { id: 'product', label: 'Product' },
            { id: 'implementation', label: 'Implementation' },
            { id: 'control', label: 'Control' },
          ]} />
          
          <div style={{ marginTop: '16px' }}>
            <Panel>
              <PanelHeader title="Zones" />
              <PanelBody>
                {fixtureMapData.zones.map((zone) => (
                  <div key={zone.id} style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: '1px solid #24282c' }}>
                    <Text variant="body" style={{ display: 'block', marginBottom: '4px' }}>{zone.name}</Text>
                    <Text variant="small" tone="muted">{zone.path}</Text>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          </div>
        </div>
      </div>
    ),
    filename: 'map-view-implementation',
    outputDir,
    stylesheets,
  });

  // 5. Map View - Control tab
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <AppBar>
          <Wordmark />
          <AppBarSpacer />
          <Text variant="small">john.doe</Text>
        </AppBar>

        <div style={{ maxWidth: '1400px', margin: '24px auto' }}>
          <Text variant="heading" style={{ marginBottom: '8px' }}>acme/api-server</Text>
          <Text variant="small" tone="muted" style={{ marginBottom: '16px' }}>(fixture data)</Text>

          <Tabs value="control" onChange={() => {}} items={[
            { id: 'product', label: 'Product' },
            { id: 'implementation', label: 'Implementation' },
            { id: 'control', label: 'Control' },
          ]} />
          
          <div style={{ marginTop: '16px' }}>
            <Panel>
              <PanelHeader title="Ownership & Criticality" />
              <PanelBody>
                {fixtureMapData.ownership.map((item, i) => (
                  <div key={i} style={{ marginBottom: '16px', paddingBottom: '16px', borderBottom: i < fixtureMapData.ownership.length - 1 ? '1px solid #24282c' : 'none' }}>
                    <Text variant="body" style={{ display: 'block', marginBottom: '4px' }}>
                      {(item.subject as any).surface ? `Surface: ${(item.subject as any).surface}` : `Feature: ${(item.subject as any).feature}`}
                    </Text>
                    <Text variant="small" tone="muted">Owner: {item.owner}</Text>
                    <Tag size="sm" style={{ marginLeft: '8px' }}>{item.criticality}</Tag>
                  </div>
                ))}
              </PanelBody>
            </Panel>
          </div>
        </div>
      </div>
    ),
    filename: 'map-view-control',
    outputDir,
    stylesheets,
  });

  // 6. Empty state
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <div style={{ maxWidth: '800px', margin: '40px auto' }}>
          <Panel>
            <PanelHeader title="No AppMap Configuration Found" />
            <PanelBody>
              <Text variant="body" style={{ marginBottom: '16px' }}>
                This repository doesn't have an AppMap configuration yet. (fixture data)
              </Text>
              <Text variant="heading" size="sm" style={{ marginTop: '24px', marginBottom: '8px' }}>
                Quick Start
              </Text>
              <CodeBlock language="bash" copyable>
{`cd acme/api-server
npx @appmap/cli init
git add .map/
git commit -m "Add AppMap configuration"
git push`}
              </CodeBlock>
            </PanelBody>
          </Panel>
        </div>
      </div>
    ),
    filename: 'empty-state',
    outputDir,
    stylesheets,
  });

  // 7. Feature pack view
  await captureScreenshot({
    component: (
      <div style={{ backgroundColor: '#13161a', minHeight: '100vh', padding: '20px' }}>
        <div style={{ maxWidth: '1200px', margin: '24px auto' }}>
          <Text variant="heading" style={{ marginBottom: '8px' }}>Feature: {fixturePackData.feature.name}</Text>
          <Text variant="small" tone="muted" style={{ marginBottom: '24px' }}>(fixture data)</Text>
          
          <Panel style={{ marginBottom: '24px' }}>
            <PanelHeader title="Pack YAML" />
            <PanelBody>
              <CodeBlock language="yaml" copyable>
                {fixturePackData.yaml}
              </CodeBlock>
            </PanelBody>
          </Panel>

          <Panel>
            <PanelHeader title="Ownership" />
            <PanelBody>
              <Text variant="body">Owner: {fixturePackData.ownership.owner}</Text>
              <Tag size="sm" style={{ marginLeft: '8px' }}>{fixturePackData.ownership.criticality}</Tag>
            </PanelBody>
          </Panel>
        </div>
      </div>
    ),
    filename: 'feature-pack',
    outputDir,
    stylesheets,
  });

  console.log('\n✅ All AFTER screenshots generated');
}

generateScreenshots().catch(console.error);
