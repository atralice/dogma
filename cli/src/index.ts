#!/usr/bin/env node

import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { validate } from './validator.js';
import { pack } from './packer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const packageJsonPath = join(__dirname, '..', 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
const VERSION = packageJson.version;

function printHelp() {
  console.log(`
AppMap CLI v${VERSION} - Schema v2

Usage:
  map validate              Validate .map/ schema
  map pack [target]         Pack feature or surface
  map --help               Show this help
  map --version            Show version

Pack targets:
  feature:<id>             Pack a specific feature (e.g., feature:checkout)
  <id>                     Infer feature by id (e.g., checkout)
  surface:<id>             Pack a surface and all its features
  (no target)              Pack all shipped/critical features

Examples:
  map validate
  map pack feature:checkout
  map pack checkout
  map pack surface:checkout
  map pack
`);
}

function main() {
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
      const errors = validate(process.cwd());
      if (errors.length > 0) {
        for (const error of errors) {
          console.error(error);
        }
        process.exit(1);
      }
      console.log('✓ Validation passed');
      process.exit(0);
    } else if (command === 'pack') {
      const target = args[1] || null;
      const result = pack(process.cwd(), target);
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
