# AppMap CLI

Reads a repo's `.map/` (schema v4, see [`docs/SCHEMA.md`](../docs/SCHEMA.md)). Agents and developers use it; nobody has to install it.

## Run it

```bash
npx -y github:atralice/appmap init
node .map/bin/map.mjs <command>
```

`cli/bin/map.mjs` is a single committed file with core bundled in. `map init` copies it to `.map/bin/map.mjs` in the repo, so each command and the hook run with no network (D-57). Commit the copy. Run init again to update it. `npx` needs read access to `atralice/appmap` through git. The CLI walks up from the current directory to find `.map/`.

In this repo, `node cli/bin/map.mjs <command>` runs the same file.

## Commands

| Command | What it does |
|---|---|
| `map validate [--json] [--verbose]` | Checks fields, references, pointers and drift, control records, decision chains and credential-like values. Summarizes code that is "not mapped yet" (`--verbose` lists every file). Exit 1 on errors. |
| `map check <file>... [--json]` | What an agent must do before changing these files, with the zones, features, surfaces and flows of each file: `GO` (exit 0), `ASK` (exit 2: the stakeholder decides; the agent continues and records each call there as a proposal) or `REFUSE` (exit 3: off limits). |
| `map gate` | The merge gate for CI: the "Open proposals" workflow runs it on every push to every pull request, whatever files it changes, and not on pushes to the default branch (D-39). The default branch does not require it: the developer reads it and merges. Fails (exit 1) while a decision has `proposed` and no `answer` (the head of its chain), and names who must answer each one. Passes when the person who decides answers each proposal. To refuse one, they add the proposed option to `refused` and answer with another option. It reads the files, so it does not depend on the agent marking its work. With `--base <rev>` (the workflow passes the base branch), it also fails when the changes since `<rev>` touch a part that the stakeholder decides in the base map, or take control or a decision away from her, and the branch has no decision that she decides (D-96-2). Her answers are her approval. Skipped when one person is developer and stakeholder. In a repo with a blueprint it does nothing and exits 0: an open proposal stops no merge there (D-80). |
| `map proof [target]... [--commit <sha>]` | A proof bundle template for the pull request description. With no target, a template for a map-only change. Missing proof comes pre-filled with the reason. |
| `map init` | Sets up AppMap in a repo, or updates its copy of the CLI: copies the CLI to `.map/bin/map.mjs`, starts `.map/appmap.yaml` when there is none, and writes the AppMap block. |
| `map agents [--write] [--file <path>] [--cli <command>]` | Prints the AppMap block for `AGENTS.md` or `CLAUDE.md`, or writes it between its markers. A new `AGENTS.md` gets a `CLAUDE.md` that imports it. The block runs `node .map/bin/map.mjs` when the repo has that copy. |
| `map blueprint` | The plans and the decisions of a repo live on the `blueprint` branch, apart from the code (D-78). The command makes the folder `.blueprint/` next to the main checkout, with that branch, gets its newest commits, and prints the path. Every worktree of the repo shares the folder. With no blueprint yet, it starts one and pushes nothing. |
| `map blueprint move` | Moves every decision of `.map/decisions/` to a new blueprint, in one step. It pushes nothing and commits nothing on the code branch. |
| `map blueprint check [--base <rev>]` | The check of the blueprint (D-81): the decisions are valid, no answer changed or went away since `<rev>`, and each new answer has the words of a person. The workflow on the blueprint branch runs it on each push. It blocks nothing. |
| `map blueprint save "<message>"` | Sends what changed in the blueprint folder to the `blueprint` branch: one commit after the newest commits of the remote, then a push. It stops before the push when two decisions have the same id. |
| `map dev [<app folder>] [--port <n>]` | The map with live screens (D-72). A Vite server, rooted in the app's folder, renders the stories of `.map/scenes` with the app's own components, CSS and path aliases, and serves the map at `http://localhost:4400/__map/`. Next.js modules that need a server get small stand-ins, and server actions are mocks. The app does not change. The first run installs Vite into `~/.cache/appmap/dev` (D-75). In a repo with a blueprint, it opens on the Decisions page (D-83). The proposals that wait for an answer come first. A person who is signed in to `gh` and is in the people of the map answers there, and the answer goes to the blueprint branch at once (D-84). The Plans page shows each plan with its status from the pull requests that name it (D-85). |
| `map hook` | A Claude Code `PreToolUse` hook. It reads the hook JSON on stdin and runs `map check` on the edited file: ASK lets the edit go on and tells the agent to record its product calls as proposals (and shows the developer a note), REFUSE blocks the edit, GO prints nothing. Files outside a mapped repo, and maps that fail to load, are left alone. This repo uses it in `.claude/settings.json`. |

Targets are `feature:<id>`, `surface:<id>`, `zone:<id>`, `flow:<id>`, or a bare id (tried as feature, then surface, then zone, then flow).

## Develop

```bash
npm ci
npm run build:core
cd cli && npm test        # builds, then runs node --test
npm run bundle:cli        # from the repo root: rebuilds cli/bin/map.mjs
```

Commit `cli/bin/map.mjs` with any change to `cli/src` or `packages/core/src`. CI rebuilds it and fails when it is out of date. Keep `src/version.ts` equal to `version` in `package.json` (a test checks it).
