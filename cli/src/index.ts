#!/usr/bin/env node

import { resolve } from 'path';
import { packCommand } from './commands/pack.js';
import { validateCommand } from './commands/validate.js';

const args = process.argv.slice(2);
const command = args[0];

const MAP_DIR = resolve(process.cwd(), '.map');

async function main() {
  try {
    switch (command) {
      case 'pack':
        await packCommand(MAP_DIR, args.slice(1));
        break;
      
      case 'validate':
        await validateCommand(MAP_DIR);
        break;
      
      case '--help':
      case '-h':
      case 'help':
      case undefined:
        showHelp();
        break;
      
      default:
        console.error(`Unknown command: ${command}`);
        showHelp();
        process.exit(1);
    }
  } catch (error) {
    console.error('Error:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

function showHelp() {
  console.log(`
AppMap CLI - pack and validate your repo map

Usage:
  map pack [flow-id]        Pack map data for agent consumption
                            - With flow-id: pack specific flow + related decisions
                            - Without: pack all confirmed flows + decisions
  
  map validate              Validate .map/ schema
  
  map --help                Show this help

Examples:
  map pack checkout         Pack checkout flow with related decisions
  map pack                  Pack all confirmed flows
  map validate              Validate all map files

Exit codes:
  0   Success
  1   Validation error or command failure
`);
}

main();
