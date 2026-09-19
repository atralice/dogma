import chalk from 'chalk';
import { MapLoader } from '../lib/map-loader.js';
import type { AppMapData, Flow, Decision, Region } from '../types.js';

interface PackOptions {
  repoPath?: string;
  role?: string;
  budget?: number;
}

export async function packCommand(target: string, options: PackOptions) {
  const loader = new MapLoader(options.repoPath);

  if (!loader.exists()) {
    console.error(chalk.red('✗ No .map directory found'));
    process.exit(1);
  }

  try {
    const data = loader.load();
    const budget = options.budget || 4000; // Default token budget

    // Parse target (flow:checkout, region:orders-svc, or just "checkout")
    const { type, id } = parseTarget(target, data);

    if (type === 'flow') {
      await packFlow(id, data, loader, options, budget);
    } else if (type === 'region') {
      await packRegion(id, data, loader, options, budget);
    } else {
      console.error(chalk.red(`Unknown target type: ${target}`));
      process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }
}

function parseTarget(target: string, data: AppMapData): { type: string; id: string } {
  if (target.includes(':')) {
    const [type, id] = target.split(':', 2);
    return { type, id };
  }

  // Try to infer type
  if (data.flows.has(target)) {
    return { type: 'flow', id: target };
  }
  if (data.regions.has(target)) {
    return { type: 'region', id: target };
  }

  throw new Error(`Target not found: ${target}. Use format 'flow:id' or 'region:id'`);
}

async function packFlow(
  flowId: string,
  data: AppMapData,
  loader: MapLoader,
  options: PackOptions,
  budget: number
) {
  const flow = data.flows.get(flowId);
  if (!flow) {
    throw new Error(`Flow not found: ${flowId}`);
  }

  console.log(`# AppMap Context Pack: ${flow.title}\n`);

  // Overview
  console.log(`## Flow: ${flow.title}\n`);
  console.log(`**What:** ${flow.what}\n`);
  console.log(`**Why:** ${flow.why}\n`);

  // Criticality & ownership
  const crit = loader.findCriticality(`flow:${flowId}`, data);
  const owner = loader.findOwnership(`flow:${flowId}`, data);
  
  if (crit) {
    console.log(`**Criticality:** ${crit.level}\n`);
  }
  if (owner) {
    console.log(`**Owners:** ${owner.owners.join(', ')}\n`);
  }

  // Steps
  if (flow.steps && flow.steps.length > 0) {
    console.log(`**Steps:**\n`);
    flow.steps.forEach((step, i) => {
      console.log(`${i + 1}. ${step}`);
    });
    console.log('');
  }

  // Decisions
  const decisions = Array.from(data.decisions.values()).filter(d => d.flow === flowId);
  if (decisions.length > 0) {
    console.log(`## Decisions\n`);
    decisions.forEach(decision => {
      console.log(`### ${decision.id}\n`);
      if (decision.chosen) console.log(`**Chosen:** ${decision.chosen}\n`);
      if (decision.rejected) console.log(`**Rejected:** ${decision.rejected}\n`);
      if (decision.why_chosen) console.log(`**Why chosen:** ${decision.why_chosen}\n`);
      if (decision.why_rejected) console.log(`**Why rejected:** ${decision.why_rejected}\n`);
      if (decision.assumption) {
        console.log(`**Assumption:** ${decision.assumption.text} (${decision.assumption.status})\n`);
      }
      console.log('');
    });
  }

  // Linked regions
  if (flow.regions && flow.regions.length > 0) {
    console.log(`## Linked Regions\n`);
    flow.regions.forEach(regionId => {
      const region = data.regions.get(regionId);
      if (region) {
        console.log(`### ${region.id} (${region.kind})\n`);
        if (region.title) console.log(`${region.title}\n`);
        if (region.paths && region.paths.length > 0) {
          console.log(`**Paths:** ${region.paths.join(', ')}\n`);
        }
        if (region.deps && region.deps.length > 0) {
          console.log(`**Dependencies:** ${region.deps.join(', ')}\n`);
        }
      }
    });
  }

  // Allowed tools (if role specified)
  if (options.role) {
    const caps = loader.getRoleCaps(options.role, data);
    console.log(`## Allowed Tools for Role: ${options.role}\n`);
    console.log(`**Capabilities:** ${caps.join(', ')}\n`);
    
    const allowedCLIs = data.clis.filter(cli => 
      cli.requires_caps.length === 0 || 
      cli.requires_caps.every(cap => caps.includes(cap))
    );
    
    console.log(`**Available CLIs:**\n`);
    allowedCLIs.forEach(cli => {
      console.log(`- ${cli.name}`);
    });
    console.log('');
  }

  console.log(`---\n`);
  console.log(chalk.dim(`Token budget: ~${budget} (actual count: estimate)`));
}

async function packRegion(
  regionId: string,
  data: AppMapData,
  loader: MapLoader,
  options: PackOptions,
  budget: number
) {
  const region = data.regions.get(regionId);
  if (!region) {
    throw new Error(`Region not found: ${regionId}`);
  }

  console.log(`# AppMap Context Pack: ${region.title || region.id}\n`);

  console.log(`## Region: ${region.id}\n`);
  console.log(`**Kind:** ${region.kind}\n`);
  if (region.title) console.log(`**Title:** ${region.title}\n`);

  // Ownership & criticality
  const crit = loader.findCriticality(`region:${regionId}`, data);
  const owner = loader.findOwnership(`region:${regionId}`, data);
  
  if (crit) {
    console.log(`**Criticality:** ${crit.level}\n`);
  }
  if (owner) {
    console.log(`**Owners:** ${owner.owners.join(', ')}\n`);
  }

  // Paths
  if (region.paths && region.paths.length > 0) {
    console.log(`**Paths:**\n`);
    region.paths.forEach(p => console.log(`- ${p}`));
    console.log('');
  }

  // Dependencies
  if (region.deps && region.deps.length > 0) {
    console.log(`**Dependencies:**\n`);
    region.deps.forEach(dep => {
      const depRegion = data.regions.get(dep);
      if (depRegion) {
        console.log(`- ${dep} (${depRegion.kind})`);
      } else {
        console.log(`- ${dep}`);
      }
    });
    console.log('');
  }

  // Related flows
  const relatedFlows = Array.from(data.flows.values()).filter(
    flow => flow.regions && flow.regions.includes(regionId)
  );
  
  if (relatedFlows.length > 0) {
    console.log(`## Related Flows\n`);
    relatedFlows.forEach(flow => {
      console.log(`- **${flow.title}** (${flow.id}): ${flow.what}`);
    });
    console.log('');
  }

  console.log(`---\n`);
  console.log(chalk.dim(`Token budget: ~${budget} (actual count: estimate)`));
}
