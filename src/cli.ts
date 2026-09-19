#!/usr/bin/env node
import { Command } from 'commander';
import { doctorCommand } from './commands/doctor.js';
import { packCommand } from './commands/pack.js';
import { whoownsCommand } from './commands/whoowns.js';

const program = new Command();

program
  .name('map')
  .description('AppMap CLI - Repo-centric software map for agent-speed teams')
  .version('0.1.0');

program
  .command('doctor')
  .description('Check local readiness: declared CLIs, skills, and role capabilities')
  .option('-p, --repo-path <path>', 'Path to repository root', process.cwd())
  .action(doctorCommand);

program
  .command('pack <target>')
  .description('Emit context pack for a flow or region (e.g., "checkout" or "flow:checkout")')
  .option('-p, --repo-path <path>', 'Path to repository root', process.cwd())
  .option('-r, --role <role>', 'Role for capability filtering (e.g., "senior")')
  .option('-b, --budget <tokens>', 'Token budget hint', '4000')
  .action((target, options) => {
    packCommand(target, {
      ...options,
      budget: parseInt(options.budget, 10),
    });
  });

program
  .command('whoowns [subject]')
  .description('Show ownership and criticality for a subject (or all if none specified)')
  .option('-p, --repo-path <path>', 'Path to repository root', process.cwd())
  .action(whoownsCommand);

program
  .command('explain <subject>')
  .description('Record "explained" coverage for current user (stub - not yet implemented)')
  .action((subject) => {
    console.log(`'explain' command is not yet implemented (planned for later milestone)`);
    console.log(`Subject: ${subject}`);
  });

program.parse();
