# AppMap CLI

Reads a repo's `.map/` (schema v4, see [`docs/SCHEMA.md`](../docs/SCHEMA.md)). Agents and developers use it; nobody has to install it.

## Run it

```bash
npx -y github:atralice/appmap <command>
```

This runs `cli/bin/map.mjs`, a single committed file with core bundled in. It needs read access to `atralice/appmap` through git. It walks up from the current directory to find `.map/`.

In this repo, `node cli/bin/map.mjs <command>` runs the same file.

## Commands

| Command | What it does |
|---|---|
| `map validate [--json] [--verbose]` | Checks fields, references, pointers and drift, control records, decision chains, the tool catalog and credential-like values. Summarizes code that is "not mapped yet" (`--verbose` lists every file). Exit 1 on errors. |
| `map pack [--json]` | Every present part, zone and flow, one line each, with `reach` and critical marks. Use it to find the part a request is about. |
| `map pack <target> [--json]` | One feature, surface, zone or flow: reach, entry, zones, flows (with the step), owners, control (who decides, with who marked it and when), the always-ask list, tools, proof steps and decisions ("no decision recorded" when there are none). |
| `map check <file>... [--json]` | What an agent must do before changing these files, with the zones, features, surfaces and flows of each file: `GO` (exit 0), `ASK` (exit 2: the stakeholder decides; the agent continues and records each call there as a proposal, and stops only on an important ticket) or `REFUSE` (exit 3: off limits). |
| `map decisions [D-n] [--json]` | Open questions and current answers (the head of each chain), or the history of one decision. |
| `map decisions --prompt [--for <person id>]` | A prompt for any agent harness: decide the open questions with the person, one at a time. The agent explains each from the code, suggests an answer, and records only the person's answers. |
| `map doctor [--json]` | Which catalog tools are ready on this machine: granted, commands on the PATH, env vars set. Never prints values. |
| `map gate` | The merge gate for CI: the "Decisions gate" workflow runs it when a person submits a review on a pull request (not on pushes, and a run started by hand does not count for the pull request). Fails (exit 1) while a decision has `proposed` and no `answer` (the head of its chain), and names who must answer each one. Passes when the person who decides answers each proposal. To refuse one, they add the proposed option to `refused` and answer with another option. It reads the files, so it does not depend on the agent marking its work. With `--pr <n>` (the workflow passes it), it also fails until the stakeholder approved the pull request in AppMap when it changes a part that she decides, or has a decision that she decides. The base branch's map says who that is. Her approval holds until a later commit changes one of her parts; a rejection fails with her reason. Reads `GITHUB_TOKEN`, `GITHUB_REPOSITORY` and `APPMAP_APP_LOGIN` (the App's login, `<slug>[bot]`). |
| `map proof [target]... [--commit <sha>]` | A proof bundle template for the pull request description. With no target, a template for a map-only change. Missing proof comes pre-filled with the reason. |
| `map agents [--write] [--file <path>] [--cli <command>]` | Prints the AppMap block for `AGENTS.md` or `CLAUDE.md`, or writes it between its markers. |
| `map hook` | A Claude Code `PreToolUse` hook. It reads the hook JSON on stdin and runs `map check` on the edited file: ASK lets the edit go on and tells the agent to record its calls as proposals (and shows the developer a note), REFUSE blocks the edit, GO prints nothing. Files outside a mapped repo, and maps that fail to load, are left alone. This repo uses it in `.claude/settings.json`. |

Targets are `feature:<id>`, `surface:<id>`, `zone:<id>`, `flow:<id>`, or a bare id (tried as feature, then surface, then zone, then flow).

## Develop

```bash
npm ci
npm run build:core
cd cli && npm test        # builds, then runs node --test
npm run bundle:cli        # from the repo root: rebuilds cli/bin/map.mjs
```

Commit `cli/bin/map.mjs` with any change to `cli/src` or `packages/core/src`. CI rebuilds it and fails when it is out of date. Keep `src/version.ts` equal to `version` in `package.json` (a test checks it).
