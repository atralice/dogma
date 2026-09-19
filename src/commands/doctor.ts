import chalk from 'chalk';
import { execSync } from 'child_process';
import { MapLoader } from '../lib/map-loader.js';
import type { AppMapData } from '../types.js';

export async function doctorCommand(options: { repoPath?: string }) {
  const loader = new MapLoader(options.repoPath);

  if (!loader.exists()) {
    console.error(chalk.red('✗ No .map directory found'));
    process.exit(1);
  }

  console.log(chalk.bold('\n🔍 AppMap Doctor\n'));

  try {
    const data = loader.load();

    // Check map structure
    console.log(chalk.bold('Map Structure:'));
    console.log(chalk.green(`  ✓ Config: ${data.config.name} (version ${data.config.version})`));
    console.log(chalk.green(`  ✓ Flows: ${data.flows.size}`));
    console.log(chalk.green(`  ✓ Decisions: ${data.decisions.size}`));
    console.log(chalk.green(`  ✓ Regions: ${data.regions.size}`));
    console.log(chalk.green(`  ✓ Ownership entries: ${data.ownership.length}`));
    console.log(chalk.green(`  ✓ Criticality entries: ${data.criticality.length}`));

    // Check declared CLIs
    console.log(chalk.bold('\nDeclared CLIs:'));
    const cliGaps: string[] = [];
    
    for (const cli of data.clis) {
      const available = checkCLIAvailable(cli.name);
      if (available) {
        console.log(chalk.green(`  ✓ ${cli.name} - available`));
      } else {
        console.log(chalk.yellow(`  ⚠ ${cli.name} - not found`));
        if (cli.install_hint) {
          console.log(chalk.gray(`    Hint: ${cli.install_hint}`));
        }
        cliGaps.push(cli.name);
      }
    }

    // Show role capabilities
    console.log(chalk.bold('\nRole Capabilities:'));
    const roles = Object.keys(data.caps.roles);
    if (roles.length === 0) {
      console.log(chalk.yellow('  ⚠ No roles defined'));
    } else {
      for (const role of roles) {
        const caps = loader.getRoleCaps(role, data);
        console.log(chalk.cyan(`  ${role}:`), caps.join(', '));
      }
    }

    // Summary
    console.log(chalk.bold('\nSummary:'));
    const hasHardGaps = cliGaps.some(cli => {
      const cliConfig = data.clis.find(c => c.name === cli);
      return cliConfig && cliConfig.requires_caps.length > 0;
    });

    if (cliGaps.length === 0) {
      console.log(chalk.green('  ✓ All declared CLIs are available'));
      process.exit(0);
    } else if (hasHardGaps) {
      console.log(chalk.red(`  ✗ ${cliGaps.length} CLI(s) missing with required capabilities`));
      process.exit(1);
    } else {
      console.log(chalk.yellow(`  ⚠ ${cliGaps.length} CLI(s) missing (non-critical)`));
      process.exit(0);
    }
  } catch (error) {
    console.error(chalk.red(`\nError: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }
}

function checkCLIAvailable(name: string): boolean {
  try {
    execSync(`which ${name}`, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
