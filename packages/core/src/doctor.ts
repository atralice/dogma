import type { AppMap, Tool } from './types.js';

// `map doctor`: is each tool ready on this machine? Only presence is checked: never a value.

export interface ToolReadiness {
  tool: Tool;
  /** Env var names that are not set. */
  missingEnv: string[];
  /** Required commands not found on the PATH. */
  missingCommands: string[];
  ready: boolean;
}

export function toolReadiness(
  map: AppMap,
  envIsSet: (name: string) => boolean,
  commandExists: (name: string) => boolean
): ToolReadiness[] {
  return (map.tools.tools ?? []).map(tool => {
    const missingEnv = (tool.env ?? []).filter(n => !envIsSet(n));
    const missingCommands = (tool.requires ?? []).filter(c => !commandExists(c));
    return { tool, missingEnv, missingCommands, ready: tool.status === 'granted' && !missingEnv.length && !missingCommands.length };
  });
}

export function formatDoctor(rows: ToolReadiness[]): string {
  if (rows.length === 0) return 'No tools in the catalog (.map/tools.yaml).';
  const lines = ['# Tools on this machine'];
  for (const r of rows) {
    const problems = [
      r.tool.status !== 'granted' ? 'not granted yet' : '',
      r.missingCommands.length ? `command not found: ${r.missingCommands.join(', ')}` : '',
      r.missingEnv.length ? `not set: ${r.missingEnv.join(', ')}` : '',
    ].filter(Boolean);
    const who = r.tool.who === 'agents' ? 'agents' : 'developer only';
    lines.push(`${r.ready ? '✓' : '✗'} ${r.tool.name} (${r.tool.kind}, ${who})${problems.length ? `: ${problems.join('; ')}` : ''}`);
  }
  const ready = rows.filter(r => r.ready).length;
  lines.push('', `${ready} of ${rows.length} ready.`);
  return lines.join('\n');
}
