export function formatPackMarkdown(result) {
    if (result.type === 'feature') {
        return formatPackedFeature(result.data);
    }
    else if (result.type === 'surface') {
        return formatPackedSurface(result.data);
    }
    else {
        return result.data.map(f => formatPackedFeature(f)).join('\n\n---\n\n');
    }
}
function formatPackedFeature(packed) {
    const lines = [];
    lines.push(`# ${packed.feature.title}`);
    lines.push('');
    lines.push(`**Feature:** \`feature:${packed.feature.id}\``);
    lines.push(`**Surface:** ${packed.surface.title} (\`surface:${packed.surface.id}\`)`);
    lines.push(`**Status:** ${packed.feature.status}`);
    if (packed.criticality) {
        lines.push(`**Criticality:** ${packed.criticality.level}`);
    }
    lines.push('');
    lines.push('## What');
    lines.push('');
    lines.push(packed.feature.what);
    if (packed.feature.why) {
        lines.push('');
        lines.push('## Why');
        lines.push('');
        lines.push(packed.feature.why);
    }
    if (packed.ownership) {
        lines.push('');
        lines.push('## Ownership');
        lines.push('');
        lines.push(`**Owners:** ${packed.ownership.owners.join(', ')}`);
        if (packed.ownership.backup && packed.ownership.backup.length > 0) {
            lines.push(`**Backup:** ${packed.ownership.backup.join(', ')}`);
        }
    }
    if (packed.zones.length > 0) {
        lines.push('');
        lines.push('## Implementation Zones');
        lines.push('');
        for (const zone of packed.zones) {
            lines.push(`- **${zone.title}** (\`zone:${zone.id}\`) — ${zone.kind}`);
            if (zone.paths && zone.paths.length > 0) {
                lines.push(`  - Paths: ${zone.paths.join(', ')}`);
            }
        }
    }
    if (packed.feature.linear_links && packed.feature.linear_links.length > 0) {
        lines.push('');
        lines.push('## Linear Links');
        lines.push('');
        for (const link of packed.feature.linear_links) {
            lines.push(`- ${link}`);
        }
    }
    if (packed.decisions.length > 0) {
        lines.push('');
        lines.push('## Decisions');
        lines.push('');
        for (const decision of packed.decisions) {
            lines.push(`### ${decision.chosen} (${decision.status})`);
            lines.push('');
            lines.push(`**Chosen:** ${decision.chosen}`);
            lines.push(`**Rejected:** ${decision.rejected}`);
            lines.push('');
            lines.push(`**Why chosen:** ${decision.why_chosen}`);
            lines.push('');
            lines.push(`**Why rejected:** ${decision.why_rejected}`);
            lines.push('');
        }
    }
    return lines.join('\n');
}
function formatPackedSurface(packed) {
    const lines = [];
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
            lines.push(`- **${feature.title}** (\`feature:${feature.id}\`)${critBadge} — ${feature.status}`);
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
    return lines.join('\n');
}
export function formatWhoOwnsMarkdown(result) {
    if (Array.isArray(result)) {
        const lines = [];
        lines.push('# Ownership Summary');
        lines.push('');
        for (const item of result) {
            lines.push(formatSingleWhoOwns(item));
            lines.push('');
        }
        return lines.join('\n');
    }
    return formatSingleWhoOwns(result);
}
function formatSingleWhoOwns(result) {
    const lines = [];
    const title = result.metadata?.title || result.subject;
    const critBadge = result.criticality?.level === 'critical' ? ' 🔴' : '';
    lines.push(`## ${title}${critBadge}`);
    lines.push('');
    lines.push(`**Subject:** \`${result.subject}\``);
    if (result.metadata?.status) {
        lines.push(`**Status:** ${result.metadata.status}`);
    }
    if (result.criticality) {
        lines.push(`**Criticality:** ${result.criticality.level}`);
    }
    if (result.ownership) {
        lines.push('');
        lines.push('**Owners:** ' + result.ownership.owners.join(', '));
        if (result.ownership.backup && result.ownership.backup.length > 0) {
            lines.push('**Backup:** ' + result.ownership.backup.join(', '));
        }
    }
    else {
        lines.push('');
        lines.push('**Owners:** (none specified)');
    }
    if (result.metadata?.what) {
        lines.push('');
        lines.push(result.metadata.what);
    }
    return lines.join('\n');
}
