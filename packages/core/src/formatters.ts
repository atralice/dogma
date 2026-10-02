import type { PackResult, PackedFeature, PackedSurface, WhoOwnsResult } from './types.js';

export interface FormatContext {
  repo?: string;
  sha?: string;
}

/**
 * Maps a raw feature status to a user-facing display term.
 * - building => "in flight"
 * - candidate => "parked"
 * - shipped => "shipped"
 * - deprecated => "deprecated"
 */
export function displayFeatureStatus(status: string): string {
  switch (status) {
    case 'building':
      return 'in flight';
    case 'candidate':
      return 'parked';
    case 'shipped':
      return 'shipped';
    case 'deprecated':
      return 'deprecated';
    default:
      return status;
  }
}

export function formatPackMarkdown(result: PackResult, context?: FormatContext): string {
  if (result.type === 'feature') {
    return formatPackedFeature(result.data, result.schema_version, context);
  } else if (result.type === 'surface') {
    return formatPackedSurface(result.data, result.schema_version, context);
  } else {
    return result.data.map(f => formatPackedFeature(f, result.schema_version, context)).join('\n\n---\n\n');
  }
}

function formatPackedFeature(packed: PackedFeature, schemaVersion: number, context?: FormatContext): string {
  const lines: string[] = [];
  
  lines.push(`# Feature: ${packed.feature.title} (\`${packed.feature.id}\`)`);
  lines.push('');
  lines.push(`**Surface:** ${packed.surface.title} (\`${packed.surface.id}\`)`);
  lines.push(`**Status:** ${displayFeatureStatus(packed.feature.status)}`);
  lines.push(`**Criticality:** ${packed.criticality?.level || 'standard'}`);
  lines.push(`**Owners:** ${packed.feature.owners.join(', ')}`);
  lines.push('');
  
  lines.push('## What');
  lines.push(packed.feature.what);
  lines.push('');
  
  if (packed.feature.why) {
    lines.push('## Why');
    lines.push(packed.feature.why);
    lines.push('');
  }
  
  if (packed.zones.length > 0) {
    lines.push('## Zones');
    for (const zone of packed.zones) {
      lines.push(`- \`${zone.id}\` (${zone.kind}) — ${zone.title}`);
      if (zone.paths && zone.paths.length > 0) {
        lines.push(`  - paths: \`${zone.paths.join('`, `')}\``);
      }
    }
    lines.push('');
  }
  
  if (packed.decisions.length > 0) {
    lines.push('## Decisions');
    for (const decision of packed.decisions) {
      lines.push(`### ${decision.id} (${decision.status})`);
      lines.push(`- **Chosen:** ${decision.chosen}`);
      lines.push(`- **Rejected:** ${decision.rejected}`);
      lines.push(`- **Why chosen:** ${decision.why_chosen}`);
    }
    lines.push('');
  }
  
  if (packed.ownership || packed.criticality) {
    lines.push('## Ownership / criticality (related subjects)');
    const owners = packed.ownership?.owners.join(', ') || '—';
    const crit = packed.criticality?.level || '—';
    lines.push(`- \`feature:${packed.feature.id}\` — owners: ${owners} — criticality: ${crit}`);
    lines.push('');
  }
  
  lines.push(packFooter(schemaVersion, context));
  return lines.join('\n');
}

/** `---` then `_AppMap pack · owner/repo@abc1234 · schema 3_`, so a pasted pack says where it came from. */
function packFooter(schemaVersion: number, context?: FormatContext): string {
  const repoInfo = context?.repo && context?.sha ? ` ${context.repo}@${context.sha.slice(0, 7)}` : '';
  return `---\n_AppMap pack ·${repoInfo} · schema ${schemaVersion}_`;
}

function formatPackedSurface(packed: PackedSurface, schemaVersion: number, context?: FormatContext): string {
  const lines: string[] = [];
  
  lines.push(`# ${packed.surface.title}`);
  lines.push('');
  lines.push(`**Surface:** \`surface:${packed.surface.id}\``);
  lines.push(`**Status:** ${packed.surface.status || 'active'}`);
  lines.push('');
  lines.push('## What');
  lines.push('');
  lines.push(packed.surface.what);
  
  const surfaceOwnership = packed.ownership.find(o => o.subject === `surface:${packed.surface.id}`);
  if (surfaceOwnership) {
    lines.push('');
    lines.push('## Ownership');
    lines.push('');
    lines.push(`**Owners:** ${surfaceOwnership.owners.join(', ')}`);
    if (surfaceOwnership.backup && surfaceOwnership.backup.length > 0) {
      lines.push(`**Backup:** ${surfaceOwnership.backup.join(', ')}`);
    }
  }
  
  if (packed.features.length > 0) {
    lines.push('');
    lines.push('## Features');
    lines.push('');
    for (const feature of packed.features) {
      const crit = packed.criticality.find(c => c.subject === `feature:${feature.id}`);
      const critBadge = crit?.level === 'critical' ? ' 🔴' : '';
      lines.push(`- **${feature.title}** (\`feature:${feature.id}\`)${critBadge} — ${displayFeatureStatus(feature.status)}`);
      lines.push(`  ${feature.what}`);
    }
  }
  
  if (packed.zones.length > 0) {
    lines.push('');
    lines.push('## Implementation Zones');
    lines.push('');
    for (const zone of packed.zones) {
      lines.push(`- **${zone.title}** (\`zone:${zone.id}\`) — ${zone.kind}`);
    }
  }

  lines.push('');
  lines.push(packFooter(schemaVersion, context));
  return lines.join('\n');
}

export function formatWhoOwnsMarkdown(result: WhoOwnsResult | WhoOwnsResult[], context?: FormatContext): string {
  if (Array.isArray(result)) {
    const lines: string[] = [];
    lines.push('# Ownership Summary');
    lines.push('');
    
    for (const item of result) {
      lines.push(formatSingleWhoOwns(item, context));
      lines.push('');
    }
    
    return lines.join('\n');
  }
  
  return formatSingleWhoOwns(result, context);
}

function formatSingleWhoOwns(result: WhoOwnsResult, context?: FormatContext): string {
  const lines: string[] = [];
  
  lines.push(`# Who owns \`${result.subject}\``);
  lines.push('');
  lines.push(`**Owners:** ${result.ownership?.owners.join(', ') || '—'}`);
  lines.push(`**Backup:** ${result.ownership?.backup?.join(', ') || '—'}`);
  lines.push(`**Criticality:** ${result.criticality?.level || '—'}`);
  lines.push('');
  
  if (result.metadata) {
    lines.push('## Metadata');
    if (result.metadata.title) {
      lines.push(`- **Title:** ${result.metadata.title}`);
    }
    if (result.metadata.status) {
      lines.push(`- **Status:** ${displayFeatureStatus(result.metadata.status)}`);
    }
    if (result.metadata.what) {
      lines.push(`- **What:** ${result.metadata.what}`);
    }
    lines.push('');
  }
  
  lines.push('---');
  const repoInfo = context?.repo && context?.sha ? ` ${context.repo}@${context.sha.slice(0, 7)}` : '';
  lines.push(`_AppMap whoowns ·${repoInfo}_`);
  
  return lines.join('\n');
}
