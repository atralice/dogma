#!/usr/bin/env node

import { agentsBlock, approvalLines, loadMap, gateLines, formatCheck, summarizeByDir, DEFAULT_CLI, LOCAL_CLI, SCHEMA_VERSION } from '@appmap/core';
import { validate, check, brokenMapWarning, proof, writeAgentsBlock, hookDecision, load, init, defaultCli, repoRoot } from './cli-adapter.js';
import { VERSION, BUILD_ID } from './version.js';
import { staleCliWarning, update } from './update.js';
import { GitFS, changedFiles } from './git-fs.js';
import { blueprintSource, checkBlueprint, ensureBlueprint, moveToBlueprint, saveBlueprint } from './blueprint.js';
import { dev } from './dev.js';

function printHelp() {
  console.log(`
AppMap CLI v${VERSION} - Schema v${SCHEMA_VERSION}

Usage:
  map init                           Set up AppMap in this repo, or update its copy of the CLI: copies
                                     the CLI to .map/bin/, starts .map/appmap.yaml, writes the AppMap block
  map update                         Replace this repo's copy of the CLI with the latest one (runs init from the latest)
  map validate [--json] [--verbose]  Check .map/: fields, pointers, drift, control, credentials
                                     (--verbose lists every file that is not mapped yet)
  map check <file>... [--json]       Before a change: GO, ASK (continue and record proposals) or REFUSE
  map gate [--base <rev>]            The merge gate for CI: fails while a decision has a proposal and
                                     no answer (no open proposal reaches the default branch). With --base,
                                     also fails when the changes since <rev> touch the stakeholder's parts
                                     and have no decision that she decides
  map proof [target]... [--commit <sha>]
                                     A proof bundle template for a change to these parts (none: a map-only change)
  map agents [--write] [--file <path>] [--cli <command>]
                                     The AppMap block for AGENTS.md or CLAUDE.md
  map blueprint                      The plans and the decisions live on the blueprint branch, apart from the
                                     code. Makes a folder with that branch, gets its newest commits, and
                                     prints the path. With no blueprint yet, it starts one (nothing is pushed)
  map blueprint save "<message>" [<file>...]
                                     Sends what changed in the blueprint folder to the blueprint branch
                                     (with files: only those, relative to the folder)
  map blueprint move                 Moves every decision of .map/decisions/ to a new blueprint, in one step
  map blueprint check [--base <rev>] The check of the blueprint: the decisions are valid, no answer changed or
                                     went away since <rev>, and each new answer has the words of a person
  map dev [<app folder>] [--port <n>] The map with live screens: the stories of .map/scenes render the
                                     app's own components (default: this folder, port 4400). The first
                                     run installs Vite into ~/.cache/appmap/dev
  map hook                           Claude Code PreToolUse hook: reads the hook JSON on stdin,
                                     tells the agent to record proposals (ASK) or blocks the edit
                                     (REFUSE); warns when the map does not load
  map --help                         Show this help
  map --version                      Show version

Targets (map proof):
  feature:<id>, surface:<id>, module:<id>, flow:<id>, or a bare id (feature, then surface, then module, then flow)

Start in a repo:
  ${DEFAULT_CLI} init
Then run the repo's copy:
  ${LOCAL_CLI} <command>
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
    console.log(`${VERSION} (build ${BUILD_ID})`);
    process.exit(0);
  }

  const [command, ...rest] = args;
  const json = takeFlag(rest, '--json');
  const verbose = takeFlag(rest, '--verbose');
  const cwd = process.cwd();

  try {
    if (command === 'init') {
      for (const line of await init(cwd)) console.log(`✓ ${line}`);
      console.log(`Next: map the code (see the appmap-onboard skill), then run \`${LOCAL_CLI} validate\`.`);
    } else if (command === 'update') {
      process.exit(update(cwd));
    } else if (command === 'validate') {
      const result = await validate(cwd);
      const stale = staleCliWarning(cwd);
      if (stale) result.warnings.push(stale);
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
        // Which copy of the decisions was read: a stale local branch is then easy to see.
        const blueprint = blueprintSource(cwd);
        if (blueprint) console.log(`Decisions: ${blueprint.label}`);
        if (result.errors.length === 0) {
          console.log(result.warnings.length > 0 ? '✓ Validation passed with warnings' : '✓ Validation passed');
        }
      }
      process.exit(result.errors.length > 0 ? 1 : 0);
    } else if (command === 'check') {
      if (rest.length === 0) throw new Error('map check needs at least one file');
      const { map, result } = await check(cwd, rest);
      // A map that does not load gives no verdict: a GO from it would be false.
      const broken = brokenMapWarning(map);
      if (broken) {
        console.error(broken);
        process.exit(1);
      }
      console.log(json ? JSON.stringify(result, null, 2) : formatCheck(map, result));
      // Exit codes let scripts and hooks act on the verdict: 0 go, 2 ask, 3 refuse.
      process.exit(result.verdict === 'go' ? 0 : result.verdict === 'ask' ? 2 : 3);
    } else if (command === 'gate') {
      const baseRev = takeOption(rest, '--base');
      const { map, root } = await load(cwd);
      // A repo with a blueprint has no merge gate (D-80): a code change cannot change an answer there. The command
      // stays, so a CI step that still calls it does not fail.
      if (map.blueprint) {
        console.log('map gate does nothing in a repo with a blueprint: an open proposal stops no merge (D-80). Remove this step from CI.');
        process.exit(0);
      }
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
      const cli = takeOption(rest, '--cli') ?? defaultCli(cwd);
      if (takeFlag(rest, '--write')) console.log(`✓ AppMap block written to ${(await writeAgentsBlock(cwd, file, cli)).join(' and ')}`);
      else console.log(agentsBlock(cli, blueprintSource(cwd) !== undefined));
    } else if (command === 'blueprint') {
      const cli = takeOption(rest, '--cli') ?? defaultCli(cwd);
      // The repo root, also from a subfolder: the commands read and change `.map/` there.
      const root = repoRoot(cwd);
      if (rest[0] === 'save') console.log(saveBlueprint(root, rest[1] ?? '', rest.slice(2)));
      else if (rest[0] === 'move') {
        const { folder, moved } = moveToBlueprint(root, cli);
        console.log(`Moved ${moved} decisions to the blueprint: ${folder}`);
        console.log('Nothing is pushed, and nothing is committed on the code branch. Next:');
        console.log('1. Run map validate.');
        console.log('2. Run map blueprint save "<message>": it pushes the blueprint branch.');
        console.log('3. Run map agents --write, then commit the change on the code branch: .map/decisions/ is empty, and .map/appmap.yaml has `decisions: blueprint`.');
      } else if (rest[0] === 'check') {
        const base = takeOption(rest, '--base');
        const { lines, compared } = await checkBlueprint(root, base, async r => (await validate(r)).errors.filter(e => e.startsWith('decisions')));
        for (const line of lines) console.error(line);
        if (lines.length === 0) console.log(compared ? '✓ No answer changed, and each new answer has the words of a person' : '✓ The decisions are valid. No earlier commit to compare with');
        process.exit(lines.length > 0 ? 1 : 0);
      } else if (rest.length > 0) throw new Error(`Unknown: map blueprint ${rest[0]}. Use map blueprint, map blueprint save "<message>", map blueprint move, or map blueprint check.`);
      else {
        const { folder, started } = ensureBlueprint(root, cli);
        if (started) console.log('Started the blueprint: a branch of its own for the plans and the decisions. Nothing is pushed yet.\nAdded `decisions: blueprint` to .map/appmap.yaml: commit that change with your code.');
        console.log(folder);
      }
    } else if (command === 'dev') {
      const port = Number(takeOption(rest, '--port') ?? 4400);
      await dev(rest[0] ?? cwd, port);
    } else if (command === 'hook') {
      let stdin = '';
      for await (const chunk of process.stdin) stdin += chunk;
      const decision = await hookDecision(JSON.parse(stdin || '{}'));
      if (decision) console.log(JSON.stringify(decision));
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
