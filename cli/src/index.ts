#!/usr/bin/env node

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { validate, pack, whoowns } from './cli-adapter.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageJsonPath = join(__dirname, '..', 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
const VERSION = packageJson.version;

function printHelp() {
  console.log(`
AppMap CLI v${VERSION} - Schema v3

Usage:
  map validate              Validate .map/ schema
  map pack [target]         Pack feature or surface
  map whoowns [subject]     Show ownership and criticality for a subject
  map --help               Show this help
  map --version            Show version

Pack targets:
  feature:<id>             Pack a specific feature (e.g., feature:map-pack)
  <id>                     Infer feature by id (e.g., map-pack)
  surface:<id>             Pack a surface and all its features
  (no target)              Pack all shipped/critical features

WhoOwns subjects:
  feature:<id>             Query a specific feature (e.g., feature:map-pack)
  surface:<id>             Query a specific surface (e.g., surface:cli)
  zone:<id>                Query a specific zone (e.g., zone:cli)
  <id>                     Infer type by id (e.g., map-pack)
  (no subject)             List all critical subjects (or all ownership)

Examples:
  map validate
  map pack feature:map-pack
  map pack map-pack
  map whoowns feature:map-pack
  map whoowns zone:cli
  map whoowns
`);
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  if (args.includes('--version') || args.includes('-v')) {
    console.log(VERSION);
    process.exit(0);
  }

  const command = args[0];

  try {
    if (command === 'validate') {
      const result = await validate(process.cwd());
      
      for (const error of result.errors) {
        console.error(error);
      }
      
      for (const warning of result.warnings) {
        console.warn(`warning: ${warning}`);
      }
      
      if (result.errors.length > 0) {
        process.exit(1);
      }
      
      if (result.warnings.length > 0) {
        console.log('✓ Validation passed with warnings');
      } else {
        console.log('✓ Validation passed');
      }
      process.exit(0);
    } else if (command === 'pack') {
      const target = args[1] || null;
      const result = await pack(process.cwd(), target);
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    } else if (command === 'whoowns') {
      const subject = args[1] || null;
      const result = await whoowns(process.cwd(), subject);
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    } else {
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
    }
  } catch (error) {
    if (error instanceof Error) {
      console.error(`Error: ${error.message}`);
    } else {
      console.error(`Error: ${String(error)}`);
    }
    process.exit(1);
  }
}

main();
