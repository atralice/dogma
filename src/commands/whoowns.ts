import chalk from 'chalk';
import { MapLoader } from '../lib/map-loader.js';
import type { AppMapData } from '../types.js';

export function whoownsCommand(subject?: string, options?: { repoPath?: string }): void {
  const loader = new MapLoader(options?.repoPath);

  if (!loader.exists()) {
    console.error(chalk.red('✗ No .map directory found'));
    process.exit(1);
  }

  try {
    const data = loader.load();

    if (!subject) {
      // List all ownership
      console.log(chalk.bold('\n📋 Ownership Overview\n'));

      if (data.ownership.length === 0) {
        console.log(chalk.yellow('No ownership defined'));
        return;
      }

      data.ownership.forEach(o => {
        const crit = loader.findCriticality(o.subject, data);
        const critLabel = crit ? ` [${crit.level}]` : '';
        
        console.log(chalk.bold(`${o.subject}`) + chalk.gray(critLabel));
        console.log(`  Owners: ${o.owners.join(', ')}`);
        if (o.backup && o.backup.length > 0) {
          console.log(`  Backup: ${o.backup.join(', ')}`);
        }
        console.log('');
      });
    } else {
      // Look up specific subject
      const normalizedSubject = normalizeSubject(subject, data);
      
      const ownership = loader.findOwnership(normalizedSubject, data);
      const criticality = loader.findCriticality(normalizedSubject, data);

      console.log(chalk.bold(`\n📋 Ownership: ${normalizedSubject}\n`));

      if (!ownership) {
        console.log(chalk.yellow('No ownership defined for this subject'));
      } else {
        console.log(chalk.bold('Owners:'), ownership.owners.join(', '));
        if (ownership.backup && ownership.backup.length > 0) {
          console.log(chalk.bold('Backup:'), ownership.backup.join(', '));
        }
      }

      if (criticality) {
        console.log(chalk.bold('Criticality:'), criticality.level);
      } else {
        console.log(chalk.dim('Criticality: not specified (default: standard)'));
      }

      // Show details if it's a flow or region
      const [type, id] = normalizedSubject.split(':', 2);
      
      if (type === 'flow') {
        const flow = data.flows.get(id);
        if (flow) {
          console.log(chalk.bold('\nFlow Details:'));
          console.log(`  Title: ${flow.title}`);
          console.log(`  What: ${flow.what}`);
        }
      } else if (type === 'region') {
        const region = data.regions.get(id);
        if (region) {
          console.log(chalk.bold('\nRegion Details:'));
          console.log(`  Kind: ${region.kind}`);
          if (region.title) console.log(`  Title: ${region.title}`);
          if (region.paths) console.log(`  Paths: ${region.paths.join(', ')}`);
        }
      }
    }
  } catch (error) {
    console.error(chalk.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }
}

function normalizeSubject(subject: string, data: AppMapData): string {
  // If already has prefix, return as-is
  if (subject.includes(':')) {
    return subject;
  }

  // Try to infer type
  if (data.flows.has(subject)) {
    return `flow:${subject}`;
  }
  if (data.regions.has(subject)) {
    return `region:${subject}`;
  }

  // Return as-is and let it fail gracefully
  return subject;
}
