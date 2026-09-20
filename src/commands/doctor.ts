import chalk from 'chalk';
import { execFileSync } from 'child_process';
import { MapLoader } from '../lib/map-loader.js';
import type { AppMapData } from '../types.js';

export function doctorCommand(options: { repoPath?: string }): void {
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
    
    const flowStats = loader.loadStats.flows;
    const flowIssues = flowStats.failed + flowStats.duplicates + flowStats.missingIds;
    if (flowIssues > 0) {
      console.log(chalk.yellow(`  ⚠ Flows: ${data.flows.size} (${flowStats.failed} failed, ${flowStats.duplicates} duplicate, ${flowStats.missingIds} missing id)`));
    } else {
      console.log(chalk.green(`  ✓ Flows: ${data.flows.size}`));
    }
    
    const decisionStats = loader.loadStats.decisions;
    const decisionIssues = decisionStats.failed + decisionStats.duplicates + decisionStats.missingIds;
    if (decisionIssues > 0) {
      console.log(chalk.yellow(`  ⚠ Decisions: ${data.decisions.size} (${decisionStats.failed} failed, ${decisionStats.duplicates} duplicate, ${decisionStats.missingIds} missing id)`));
    } else {
      console.log(chalk.green(`  ✓ Decisions: ${data.decisions.size}`));
    }
    
    const regionStats = loader.loadStats.regions;
    const regionIssues = regionStats.failed + regionStats.duplicates + regionStats.missingIds;
    if (regionIssues > 0) {
      console.log(chalk.yellow(`  ⚠ Regions: ${data.regions.size} (${regionStats.failed} failed, ${regionStats.duplicates} duplicate, ${regionStats.missingIds} missing id)`));
    } else {
      console.log(chalk.green(`  ✓ Regions: ${data.regions.size}`));
    }
    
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
        if (caps) {
          console.log(chalk.cyan(`  ${role}:`), caps.join(', '));
        }
      }
    }

    // Summary
    console.log(chalk.bold('\nSummary:'));
    
    const totalIssues = flowIssues + decisionIssues + regionIssues;
    const hasLoadErrors = totalIssues > 0;
    
    if (cliGaps.length === 0 && !hasLoadErrors) {
      console.log(chalk.green('  ✓ All declared CLIs are available'));
      console.log(chalk.green('  ✓ No file load errors'));
      process.exit(0);
    } else {
      if (hasLoadErrors) {
        console.log(chalk.red(`  ✗ ${totalIssues} file load issue(s) detected`));
      }
      if (cliGaps.length > 0) {
        console.log(chalk.red(`  ✗ ${cliGaps.length} CLI(s) missing`));
        console.log(chalk.dim(`    Missing: ${cliGaps.join(', ')}`));
      }
      process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`\nError: ${error instanceof Error ? error.message : String(error)}`));
    process.exit(1);
  }
}

function checkCLIAvailable(name: string): boolean {
  try {
    const command = process.platform === 'win32' ? 'where' : 'which';
    execFileSync(command, [name], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}
