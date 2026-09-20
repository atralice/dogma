import { readdir, readFile } from 'fs/promises';
import { join, relative } from 'path';
import { parse } from 'yaml';
import { validateFlow, validateDecision, validateRegion, type ValidationError } from '../schema.js';

export async function validateCommand(mapDir: string): Promise<void> {
  console.log('Validating .map/ schema...\n');
  
  const errors: ValidationError[] = [];
  
  try {
    await validateFlows(mapDir, errors);
    await validateDecisions(mapDir, errors);
    await validateRegions(mapDir, errors);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error('.map/ directory not found. Run this command from a repository with AppMap data.');
    }
    throw error;
  }
  
  if (errors.length === 0) {
    console.log('✓ All map files are valid\n');
    return;
  }
  
  console.error(`✗ Found ${errors.length} validation error(s):\n`);
  for (const error of errors) {
    if (error.field) {
      console.error(`  ${error.file} [${error.field}]: ${error.message}`);
    } else {
      console.error(`  ${error.file}: ${error.message}`);
    }
  }
  console.error('');
  
  throw new Error('Validation failed');
}

async function validateFlows(mapDir: string, errors: ValidationError[]): Promise<void> {
  const flowsDir = join(mapDir, 'flows');
  
  try {
    const files = await readdir(flowsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(flowsDir, file);
      const relativePath = relative(process.cwd(), filePath);
      
      try {
        const content = await readFile(filePath, 'utf-8');
        const data = parse(content);
        const fileErrors = validateFlow(data, relativePath);
        errors.push(...fileErrors);
      } catch (error) {
        errors.push({
          file: relativePath,
          message: `Failed to parse: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

async function validateDecisions(mapDir: string, errors: ValidationError[]): Promise<void> {
  const decisionsDir = join(mapDir, 'decisions');
  
  try {
    const files = await readdir(decisionsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(decisionsDir, file);
      const relativePath = relative(process.cwd(), filePath);
      
      try {
        const content = await readFile(filePath, 'utf-8');
        const data = parse(content);
        const fileErrors = validateDecision(data, relativePath);
        errors.push(...fileErrors);
      } catch (error) {
        errors.push({
          file: relativePath,
          message: `Failed to parse: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

async function validateRegions(mapDir: string, errors: ValidationError[]): Promise<void> {
  const regionsDir = join(mapDir, 'regions');
  
  try {
    const files = await readdir(regionsDir);
    const yamlFiles = files.filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    
    for (const file of yamlFiles) {
      const filePath = join(regionsDir, file);
      const relativePath = relative(process.cwd(), filePath);
      
      try {
        const content = await readFile(filePath, 'utf-8');
        const data = parse(content);
        const fileErrors = validateRegion(data, relativePath);
        errors.push(...fileErrors);
      } catch (error) {
        errors.push({
          file: relativePath,
          message: `Failed to parse: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}
