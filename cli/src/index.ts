#!/usr/bin/env node

import { agentsBlock, approvalLines, loadMap, gateLines, formatCheck, formatDecisions, formatDoctor, formatIndex, formatPack, summarizeByDir, DEFAULT_CLI, SCHEMA_VERSION } from '@appmap/core';
import { validate, pack, check, proof, writeAgentsBlock, hookDecision, decisions, doctor, decisionPrompt, load, prompts, startStep } from './cli-adapter.js';
import { VERSION } from './version.js';
import { serve } from './mcp.js';
import { DEFAULT_HARNESS, HARNESS_ID, hookPayload, runUsageHook } from './usage.js';
import { DEFAULT_PORT, runningCompanion, startCompanion } from './connect.js';
import { GitFS, changedFiles } from './git-fs.js';

function printHelp() {
  console.log(`
AppMap CLI v${VERSION} - Schema v${SCHEMA_VERSION}

Usage:
  map validate [--json] [--verbose]  Check .map/: fields, pointers, drift, control, tools, credentials
                                     (--verbose lists every file that is not mapped yet)
  map pack [target] [--json]         One part or module: code, control, always-ask, tools, proof, decisions
                                     With no target: every part and module, one line each
  map check <file>... [--json]       Before a change: GO, ASK (continue and record proposals) or REFUSE
  map doctor [--json]                Which catalog tools are ready on this machine (never prints values)
  map decisions [D-n] [--json]       Open questions and current answers (the head of each chain), or one decision's history
  map decisions --prompt [--for <person id>]
                                     A prompt for any agent: decide the open questions with you, one at a time
  map gate [--base <rev>]            The merge gate for CI: fails while a decision has a proposal and
                                     no answer (no open proposal reaches the default branch). With --base,
                                     also fails when the changes since <rev> touch the stakeholder's parts
                                     and have no decision that she decides
  map proof [target]... [--commit <sha>]
                                     A proof bundle template for a change to these parts (none: a map-only change)
  map agents [--write] [--file <path>] [--cli <command>]
                                     The AppMap block for AGENTS.md or CLAUDE.md
  map step <id>                      Mark the start of a workflow step, so usage counts by step
  map prompts [--write]              The prompt templates: the repo's own (.map/prompts/<name>.md) or
                                     AppMap's default. --write copies the missing defaults into the repo
  map mcp                            The AppMap MCP server for agent plugins, on stdio: pack, waiting
                                     decisions, propose a decision, check files, control, proof template
  map connect [--origin <url>] [--port <n>]
                                     The local companion: hand prompts to Claude Code and run the local
                                     checks of the setup requirements for AppMap (never values)
  map usage [--harness <id>]         Agent hook: sends one usage event (session, permission ask,
                                     tokens, agent time) to APPMAP_URL. Counts and times only.
                                     The harness is claude-code unless --harness names another
  map hook [--plugin]                Claude Code PreToolUse hook: reads the hook JSON on stdin,
                                     tells the agent to record proposals (ASK) or blocks the edit
                                     (REFUSE); warns when the map does not load
  map --help                         Show this help
  map --version                      Show version

Targets:
  feature:<id>, surface:<id>, module:<id>, flow:<id>, or a bare id (feature, then surface, then module, then flow)

Run without installing:
  ${DEFAULT_CLI} <command>
`);
}

/** Removes `--name value` from args and returns value. */
function takeOption(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const value = args[i + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`${name} needs a value`);
  args.splice(i, 2);
  return value;
}

function takeFlag(args: string[], name: string): boolean {
  const i = args.indexOf(name);
  if (i !== -1) args.splice(i, 1);
  return i !== -1;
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

  const [command, ...rest] = args;
  const json = takeFlag(rest, '--json');
  const verbose = takeFlag(rest, '--verbose');
  const cwd = process.cwd();

  try {
    if (command === 'validate') {
      const result = await validate(cwd);
      if (json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        for (const error of result.errors) console.error(error);
        for (const warning of result.warnings) console.warn(`warning: ${warning}`);
        if (result.unmapped.length > 0) {
          const dirs = summarizeByDir(result.unmapped).slice(0, 8).map(([dir, n]) => `${dir}/ (${n})`);
          console.log(`Not mapped yet: ${result.unmapped.length} code files that no module or entry points to: ${dirs.join(', ')}`);
          if (verbose) for (const f of result.unmapped) console.log(`  ${f}`);
        }
        if (result.errors.length === 0) {
          console.log(result.warnings.length > 0 ? '✓ Validation passed with warnings' : '✓ Validation passed');
        }
      }
      process.exit(result.errors.length > 0 ? 1 : 0);
    } else if (command === 'pack') {
      const { map, result } = await pack(cwd, rest[0] ?? null);
      console.log(json ? JSON.stringify(result, null, 2) : result.type === 'index' ? formatIndex(map, result) : formatPack(map, result));
    } else if (command === 'check') {
      if (rest.length === 0) throw new Error('map check needs at least one file');
      const { map, result } = await check(cwd, rest);
      console.log(json ? JSON.stringify(result, null, 2) : formatCheck(map, result));
      // Exit codes let scripts and hooks act on the verdict: 0 go, 2 ask, 3 refuse.
      process.exit(result.verdict === 'go' ? 0 : result.verdict === 'ask' ? 2 : 3);
    } else if (command === 'doctor') {
      const rows = await doctor(cwd);
      console.log(json ? JSON.stringify(rows.map(r => ({ id: r.tool.id, ready: r.ready, missingEnv: r.missingEnv, missingCommands: r.missingCommands })), null, 2) : formatDoctor(rows));
    } else if (command === 'decisions' && takeFlag(rest, '--prompt')) {
      console.log(await decisionPrompt(cwd, takeOption(rest, '--for')));
    } else if (command === 'decisions') {
      const { map, current, chain } = await decisions(cwd, rest[0] ?? null);
      console.log(json ? JSON.stringify(chain ?? current, null, 2) : formatDecisions(map, current, chain));
    } else if (command === 'gate') {
      const baseRev = takeOption(rest, '--base');
      const { map, root } = await load(cwd);
      const lines = gateLines(map);
      // With --base, a change in the stakeholder's parts must have a decision that she decides (D-96-2).
      if (baseRev) {
        const base = await loadMap(new GitFS(root, baseRev), '.map');
        // A base map that does not load hides her parts, so the check fails instead of passing.
        const broken = base.errors.filter(e => e.fatal);
        if (broken.length) lines.push(`The map at ${baseRev} does not load (${broken[0].file}: ${broken[0].error.split('\n')[0]}). The gate cannot check the parts of the stakeholder. In CI, check out with fetch-depth: 2.`);
        else lines.push(...approvalLines(base, map, changedFiles(root, baseRev)));
      }
      if (lines.length === 0) console.log('✓ No open proposals');
      else {
        for (const line of lines) console.error(line);
        console.error(`✗ ${lines.length} ${lines.length === 1 ? 'problem' : 'problems'}. The pull request cannot merge until each proposal has an answer${baseRev ? ', each change in the parts of the stakeholder has a decision that she decides,' : ''} and every map file loads.`);
      }
      process.exit(lines.length > 0 ? 1 : 0);
    } else if (command === 'proof') {
      const commit = takeOption(rest, '--commit');
      console.log(await proof(cwd, rest, commit));
    } else if (command === 'agents') {
      const file = takeOption(rest, '--file');
      const cli = takeOption(rest, '--cli') ?? DEFAULT_CLI;
      if (takeFlag(rest, '--write')) console.log(`✓ AppMap block written to ${await writeAgentsBlock(cwd, file, cli)}`);
      else console.log(agentsBlock(cli));
    } else if (command === 'step') {
      const step = await startStep(cwd, rest[0] ?? '');
      console.log(`Step ${step.id} started.${step.model ? ` Use the model ${step.model}.` : ''}`);
    } else if (command === 'prompts') {
      for (const p of await prompts(cwd, takeFlag(rest, '--write'))) {
        console.log(`${p.name}: ${p.written ? 'written to .map/prompts/' : p.own ? "the repo's own file" : "AppMap's default"}`);
      }
    } else if (command === 'mcp') {
      await serve(cwd);
    } else if (command === 'connect') {
      const origin = takeOption(rest, '--origin') ?? process.env.APPMAP_URL;
      if (!origin) throw new Error('Give the AppMap address: map connect --origin https://<your AppMap>, or set APPMAP_URL.');
      const port = Number(takeOption(rest, '--port') ?? DEFAULT_PORT);
      const { root } = await load(cwd);
      const c = await startCompanion({ root, origin, port });
      console.log(`AppMap connect is running for ${root} on http://127.0.0.1:${c.port}. Only ${new URL(origin).origin} can use it.`);
      console.log(`To pair, open the Control page in AppMap, select Connect this machine, and type the code ${c.code}.`);
      console.log('Press Ctrl+C to stop.');
      await new Promise(() => {});
    } else if (command === 'usage') {
      // Never fails the agent's hook: no output, exit 0.
      try {
        let stdin = '';
        for await (const chunk of process.stdin) stdin += chunk;
        const harness = takeOption(rest, '--harness') ?? DEFAULT_HARNESS;
        if (HARNESS_ID.test(harness)) await runUsageHook(hookPayload(JSON.parse(stdin || '{}')), undefined, runningCompanion, harness);
      } catch {}
      process.exit(0);
    } else if (command === 'hook') {
      let stdin = '';
      for await (const chunk of process.stdin) stdin += chunk;
      const input = JSON.parse(stdin || '{}');
      // The plugin passes --plugin: its hook then gives way to a hook that the repo has itself.
      const decision = await hookDecision(input, { fromPlugin: takeFlag(rest, '--plugin') });
      if (decision) console.log(JSON.stringify(decision));
      // A control-hook ask or refusal is a usage event too (spec 5f).
      const verdict = decision?.hookSpecificOutput.permissionDecision === 'deny' ? 'control-refuse' : decision?.hookSpecificOutput.additionalContext?.startsWith('AppMap ASK') ? 'control-ask' : null;
      if (verdict) await runUsageHook({ ...input, hook_event_name: 'PreToolUse' }, verdict, runningCompanion).catch(() => {});
    } else {
      console.error(`Unknown command: ${command}`);
      printHelp();
      process.exit(1);
    }
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}

main();
