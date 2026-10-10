# AppMap Schema v5

**Version:** 5
**Date:** 2026-10-10. v5 calls the areas of the code modules, and a zone is an area of the app map (D-40).

> For product decisions, see [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md). It is the authoritative source. This file describes what the code reads and checks.

## Overview

The map is a code index, not documentation and not a work tracker. It lives in `.map/` in the product repo. It holds:

- **Parts:** surfaces and features, the things a user sees. Each has a plain `reach` and code pointers (`entry`). A feature is the building block. Surfaces, flows, modules and roles group features.
- **Flows:** paths a user follows to complete a goal, as ordered features that can cross surfaces.
- **Modules:** areas of the code, as globs, with dependencies.
- **Control:** what is critical, who decides it, and the always-ask list. Every call records who made it and when.
- **Tool catalog:** what agents and the developer can connect to, by name only, and how a change produces proof.
- **Decisions:** what a person decided or confirmed, with who, when and scope.

The map stores no work status. A feature is present in the code, or it is deprecated. "In flight" will come from open pull requests (Phase 3).

```
.map/
  appmap.yaml          # name, schema_version: 4, people
  surfaces/<id>.yaml
  features/<id>.yaml
  modules/<id>.yaml
  flows/<id>.yaml
  decisions/<id>.yaml
  control.yaml         # developer, stakeholder, critical marks, always-ask items
  tools.yaml           # tool catalog and proof config
  requirements.yaml    # what a working setup needs, by name only
```

Every file under `surfaces/`, `features/`, `modules/`, `flows/` and `decisions/` has an `id` equal to its file name. Missing directories and files read as empty.

## appmap.yaml

| Field | Required | Notes |
|---|---|---|
| `schema_version` | yes | `4` |
| `name` | yes | |
| `github` | no | `owner/repo` |
| `description` | no | One sentence, 160 characters at most (longer is a warning) |
| `apps` | no | `[{id, title}]`: the apps or clients the product has (web, admin, mobile, cli). Parts reference them in `appears_in`. |
| `audiences` | no | `[{id, title}]`: the roles, the kinds of users of the product (gym member, coach, gym admin). Not the people who decide. Parts reference them in `audiences`. The web app shows them as roles. |
| `people` | no | `[{id, name, role?, github?, agent?}]`. `github` is the person's GitHub login, so the web app can tell who is signed in. `agent: true` marks a coding agent: it can propose decisions, never make them. Owners and every `by`, `who`, `recorded_by` and `granted_by` field reference these ids. |

Owners are people, not GitHub handles, and never come from CODEOWNERS.

## Surface

| Field | Required | Notes |
|---|---|---|
| `id`, `title`, `what` | yes | |
| `reach` | recommended | How a user gets there. Missing is a warning. |
| `entry` | no | Repo-relative files or directories. Each must exist. |
| `appears_in` | no | App ids from `apps`. |
| `audiences` | no | Audience ids from `audiences`. |
| `owners` | no | Person ids. None means "no owner yet". |
| `deprecated` | no | `true` hides it from views. |

## Feature

| Field | Required | Notes |
|---|---|---|
| `id`, `surface`, `title`, `what` | yes | `surface` must exist. |
| `reach` | yes, unless deprecated | "Trainer app, open a client, then Programs." |
| `entry` | yes, unless deprecated | Repo-relative files or directories, not globs. Each must exist, or it is drift. Brackets such as `[owner]` are fine. |
| `modules` | no | Module ids. |
| `tests` | no | Repo-relative e2e test files that check the feature, not globs. Each must exist, or it is drift. A feature is also covered when a flow it is a step of lists tests (D-25). A surface or module is covered when at least one of its features is. AppMap does not run the tests. |
| `appears_in` | no | App ids. Without it, the feature uses its surface's. |
| `audiences` | no | Audience ids. Without it, the feature uses its surface's. |
| `owners` | no | Person ids. |
| `deprecated` | no | `true` for a feature that is being removed. |

## Flow

A path a user follows to complete a goal, for example onboarding. A flow is an ordered list of features, and it can cross surfaces. Files are `.map/flows/<id>.yaml`.

| Field | Required | Notes |
|---|---|---|
| `id`, `title`, `what` | yes | |
| `reach` | no | How a user starts the flow. |
| `steps` | yes | `[{feature, optional?}]`, in the order a user meets them. Each `feature` must exist. `optional: true` marks a step a user can skip. A deprecated feature is a warning; the views skip it. |
| `tests` | no | Repo-relative e2e test files that walk the flow, not globs. Each must exist, or it is drift. They check each feature in the flow, so each step counts as covered (D-25). A feature can also list its own tests. |
| `owners` | no | Person ids. |
| `deprecated` | no | `true` hides it from views. |

```yaml
id: onboarding
title: Onboarding
what: A new member joins from an invite and does the first workout.
reach: Open the invite link in the email.
steps:
  - feature: invite-onboarding
  - feature: session-auth
  - { feature: program-follow, optional: true }
  - feature: workout-day
tests: [e2e/onboarding.spec.ts]
```

Flows are part of the core schema (D-30). `loadMap` loads them like the other kinds, and `map validate` checks them: the required fields, the id and the file name, each step names a feature, the test files exist, the owners, credentials, and STE. A feature listed twice in one flow is a warning; the views show it once, at its first step. A step on a deprecated feature is a warning, and the views skip it.

- `map pack flow:<id>` (or a bare id that is not a feature, surface or module) prints the flow: its steps in order, the owners, control, e2e tests and decisions. A feature pack lists the flows of the feature, with its step.
- `map pack` with no target lists the present flows and their steps.
- `map check` names the flows of each file: the flows that have one of the file's features as a step. Flows give context only; they add no marks.
- A flow has no critical marks of its own. Its control is the strictest mark of its present steps, so a flow that crosses a critical feature is critical. Control marks in `control.yaml` take surfaces, features and modules only.
- A decision can have `scope: flow:<id>` or `scope: role:<id>`. A feature pack includes the decisions on its flows and on its roles.

**Roles** are the `audiences` in `appmap.yaml`. The web app shows each grouping as a view of the Map (surfaces, flows, roles, apps; modules are the right lane in every view and the Implementation page), and each flow and role has its own page.

## Module

| Field | Required | Notes |
|---|---|---|
| `id`, `title` | yes | |
| `paths` | yes | Repo-relative globs ([picomatch](https://github.com/micromatch/picomatch)). Each must match at least one file, or it is drift. In globs, `[...]` is a character class: escape literal brackets as `\[owner\]`, or use `**`. |
| `deps` | no | Module ids. |
| `owners` | no | Person ids. |

Code that no module or entry points to is reported as "not mapped yet". That is a normal gap, not an error.

## Decision

A decision is a question with an answer, in the same shape as a TypeSafe Jev question, so a person or (later) Jev can answer it. Files are `.map/decisions/<uid>.yaml`.

```yaml
uid: 31f64793-7e2d-410f-b103-2625aa895ba4   # stable; links use it
id: D-6                                     # what people say; can be renumbered. D-{ticket}-{n} when a ticket raised it
title: Where proof goes
question:
  type: choice                              # noul (yes/no) | choice | score
  instructions: Where do a proof bundle and its screenshots go?
  criteria:                                 # choice: option id → text; score: levels, lowest first; noul: optional text
    pr-branch: Committed on the pull request branch.
    gh-attach: In the pull request description, with screenshots attached by gh --attach.
scope: global                               # global | surface:<id> | feature:<id> | module:<id> | flow:<id> | role:<id>
assignee: antonio                           # optional; default: whoever decides the scope in control.yaml
answer:                                     # absent while the question is open
  value: gh-attach                          # "yes"/"no", an option id, or a level (1-based)
  by: antonio                               # a person, or jev; never an agent
  at: 2026-10-03
  why: The GitHub CLI can upload screenshots to a pull request.   # only a reason the person gave
  said: { lang: en, text: "…" }             # their own words
  recorded_by: claude
  # Jev answers may add: probabilities, confidence
proposed: { value: gh-attach, by: claude, at: 2026-10-03, why: "…" }   # a suggestion, never the answer
supersedes: <uid of the decision this one replaces>
follow_up: https://github.com/atralice/appmap/issues/27   # the ticket for the code change this answer needs
raised_in: https://github.com/atralice/appmap/issues/43   # the ticket that raised the question (with a D-{ticket}-{n} id)
options:                                    # decision card: one card for each option id of criteria
  gh-attach:
    gain: Proof sits next to the code review.
    cost: Screenshots live on GitHub, not in the repo.
    when: Pick it when every change goes through a pull request.
    example: The PR description has the bundle, with screenshots below it.
    reverse: { cost: easy, why: "Only the template and the agents block change." }   # easy | some-work | hard; quote text with a comma
  pr-branch: { … }
refused:                                    # options a person refused, with their reason
  - { value: pr-branch, why: Screenshots make the repo heavy., by: antonio, at: 2026-10-03 }
```

- **Ids:** a decision raised during a ticket is `D-{ticket}-{n}`: `D-43-1` for GitHub issue 43, `D-ENG-123-1` for tracker key ENG-123. Two branches cannot make the same id. `raised_in` is the URL of that ticket (`map validate` warns when it is missing). A decision with no ticket (onboarding, or recorded by hand) is plain `D-n`. Existing ids do not change. `uid` stays the identity that `supersedes` points to, and `follow_up` stays the ticket for the code change after an answer. `map validate` checks the form and duplicates; `map decisions` lists plain ids by number, then ticket ids by ticket and number.
- **Decision card:** an agent that proposes a decision adds `options`: for each option id of `criteria`, `gain`, `cost`, `when` (when to pick it), `example` (what it looks like in this app) and `reverse` (`cost`: `easy`, `some-work` or `hard`, and `why` in one line). `proposed` is the agent's recommendation, with its reason. The answer records the option picked, by whom and when. `refused` keeps options a person refused, with their reason, so agents do not propose them again; a refused option cannot be the answer, and only a person (not an agent) refuses. The tradeoffs explain the options; they are never the reason for a behavior. Only the person's answer (and its `why`) is. A minimal entry (question, answer with `by`, `at`, and `why` or "confirmed by") stays valid with no card. `map validate` checks the fields; an agent proposal with no card, or an option with no card, is a warning. The Decisions page shows a card as the options side by side, with the recommendation marked.
- **State:** answered (has `answer`), proposed (only `proposed`), or open. Packs, agents and the web app treat only answered decisions as rules.
- **Log:** a changed answer never edits the old decision. It is a new decision (next free D-number, same question and scope) with `supersedes` set to the old uid. Chains cannot fork or loop, and a successor's answer is not dated before its predecessor's. `reduceDecisions` folds the log to the head of each chain; `map decisions` lists open questions and answers; `map decisions D-6` shows a chain.
- **Merge gate:** `map gate` fails (exit 1) while the head of a chain has `proposed` and no `answer`, or while a map file does not load. The "Open proposals" workflow runs it on every push to every pull request, whatever files it changes, and not on pushes to the default branch (D-39, which replaces D-72-2). A pull request with an open proposal shows red. The default branch does not require the check: the developer reads it and decides the merge. It reads the files, so it does not depend on the agent marking its own work. A proposal passes only when the person who decides answers it. To refuse the proposed option, they add it to `refused` with the reason and answer with another option; the agent then changes the code to match the answer. A person merges every pull request; nothing auto-merges.
- **Stakeholder approval (D-96-2, D-96-3, D-96-1):** her answers to the decisions on the branch are her approval. With `--base <rev>`, the gate fails when a pull request changes a part that the stakeholder decides (from the base map), removes or weakens her marks in `.map/control.yaml`, names another stakeholder, removes her always-ask items, or removes her decision, and the branch has no decision that she decides. A decision in her part counts as hers even when the branch names another assignee. When one person is developer and stakeholder, the check is skipped: their review is the approval.
- **Contradiction:** a change that goes against an answered decision adds an open question that supersedes it (D-34). `map validate` fails while the head of a chain is open and an earlier decision in it is answered, and `map proof` lists it. To accept the change, the person who decides answers the new decision; otherwise the change is rejected.
- **People:** `answer.by` must be a person who is not an agent (or `jev`). An agent (`people[].agent: true`) may only set `proposed`. Only the global owner (the stakeholder, or the developer when there is none) answers `global` decisions.
- **Follow-up:** when an answer needs a code change, the change is tracked work: a ticket (a GitHub issue, or the client's tracker) holds the decision id, the answer, what must change and how to check it. The decision stores only the ticket's URL in `follow_up`. Whether the code follows the answer comes from the ticket being open or closed, never from a stored status. Packs tell agents about the ticket, and the Decisions page shows its state when the GitHub App can read issues (Issues: read).
- **Scope:** `global`, a surface, feature or module, a flow (`flow:<id>`), or a role (`role:<id>`, an audience id from `appmap.yaml`). `map validate` reports a scope that names nothing.
- **Assignment:** an open question waits for `assignee`, or by default for whoever decides its scope: the stakeholder for areas they kept, the developer otherwise. A flow's scope is decided like its steps. A role's scope is the developer's.

## control.yaml

```yaml
developer: antonio            # person id; decides everything the stakeholder did not keep
stakeholder: agos             # person id; optional
critical:
  - subject: module:payments    # surface:<id>, feature:<id> or module:<id>
    decides: stakeholder      # stakeholder | developer | off-limits
    by: agos
    recorded_by: antonio
    at: 2026-10-05
always_ask:                   # the stakeholder's own items
  - id: workout-screen
    text: The change alters what members see on their workout screen.
    by: agos
    recorded_by: antonio
    at: 2026-10-05
```

- A feature inherits the marks of its surface and its modules. The strictest call wins: `off-limits`, then `stakeholder`, then `developer`. Anything not marked is the developer's.
- `decides: stakeholder` needs a `stakeholder`.
- Three always-ask items are built in and can't be removed or redefined: `contradicts-decision`, `money`, `user-data`.
- `map check <file>...` applies module marks to files in the module, and feature and surface marks to files under their `entry`. It answers `GO` (exit 0), `ASK` (exit 2) or `REFUSE` (exit 3), and names the modules, features, surfaces and flows of each file. `map hook` gives the same answer to Claude Code: on REFUSE it blocks the edit (`deny`); on ASK it lets the edit go on and tells the agent to record its calls as proposals (`additionalContext`, and a `systemMessage` for the developer).

## tools.yaml

```yaml
tools:
  - id: test-db
    name: Test database
    kind: database            # database | environment | deploy | review | screenshot | plugin | setup | other
    reaches: The local Postgres test database
    mode: read                # read | write | read-write
    who: agents               # agents | developer
    how: Load .env.test, then run psql "$DATABASE_URL".
    env: [DATABASE_URL]       # names only: ^[A-Z][A-Z0-9_]*$, what must be set in the agent's shell
    requires: [psql]          # commands needed on the PATH
    status: missing           # missing | granted
    granted_by: antonio       # optional
    granted_at: 2026-10-05    # optional
proof:
  tests: pnpm test            # a command, or a list of commands
  preview: railway-preview    # tool id
  screenshots: playwright     # tool id
```

`plugin` is an MCP server or agent plugin; `setup` is a script that prepares a fresh clone or worktree. Agents use only tools with `status: granted` and `who: agents`. `map doctor` reports which tools are ready on a machine: granted, commands on the PATH, env vars set (presence only, never values). The pack states missing proof plainly ("Railway preview is missing (not granted yet)").

## requirements.yaml

What a working setup needs (spec 5e). Any developer or agent can see the list and get each item working without asking anyone. Names and descriptions only: never values, examples of values, or parts of values.

```yaml
requirements:
  - id: stripe-key               # lowercase letters, digits and dashes
    kind: env                    # env | database | cli | service
    name: STRIPE_SECRET_KEY      # env: ^[A-Z][A-Z0-9_]*$; else the database, command or service
    description: Charges cards in checkout.
    required: true               # false: optional
    environments: [local, preview]   # env only: local | preview | production
    secret: true                 # env only
    get: Stripe dashboard, test keys   # where to get it, or how to set it up
    check: test -n "$STRIPE_SECRET_KEY"   # optional for env and service; never prints a value
    owner: agos                  # person id: who to ask
    tool: stripe                 # optional: the tool id in tools.yaml
  - { id: db, kind: database, name: Bloc database, engine: Postgres, version: "16", description: …, required: true, get: Run pnpm db:seed }
  - { id: node, kind: cli, name: node, version: "22", install: nvm install 22, check: node --version, description: …, required: true, get: … }
```

- `map validate` checks the fields: `cli` needs `install` and `check`, `database` needs `engine`, `env` needs `environments` and `secret`. It fails on anything that looks like a credential, and on a secret item whose text describes its value ("starts with", "prefix", "looks like").
- The Control page lists the items grouped by kind, required first. Each has **Check** and **Set up** buttons that copy a prompt for the developer's agent, and **Check all** copies one prompt that reports present, missing or wrong version with no values. The web app cannot see the machine, so it shows no status of its own.

## Checks

`map validate` reports errors (exit 1) and warnings (exit 0):

- **Errors:** missing required fields, wrong enum values, unknown references (surface, module, flow step, person, scope, subject, tool), duplicate ids, an id that does not match its file name, malformed YAML, drift (an `entry` that does not exist, or a module glob that matches no file), invalid control records, and **any value in any map file that looks like a credential** (known token prefixes, private keys, JWTs, URLs with passwords, `password: …` assignments, long random-looking strings).
- **Warnings:** unknown fields (with a hint for v3 fields such as `status` and `kind`), a surface with no `reach`, a description longer than 160 characters, no control recorded yet, a critical area with no owner, a critical area with no e2e tests, and STE sentence length (more than 25 words).

Pointer and drift checks need the repo's file list. The CLI reads it with `git ls-files`, or walks the disk outside git. The web app has no file list and skips these checks.

## Proof bundle

Every finished change carries a proof bundle in its pull request description, between `<!-- appmap:proof v1 -->` and `<!-- /appmap:proof -->`. `map proof <part>...` prints a template: summary, parts, modules, control, tests, preview, screenshots, what was not verified, and the commit. Screenshots are attached with `gh pr create --attach` or `gh pr comment --attach`. The developer approves with a GitHub review that names the commit, which records who approved which proof.

The template has two more blocks, also in the pull request description and never in the repo (spec 4d):
- **Plain summary**, between `<!-- appmap:summary v1 -->` and `<!-- /appmap:summary -->`: what changed, for a person who does not read code, in English for now. The web app reads it from GitHub when it shows a page and stores nothing.
- **Usage**, between `<!-- appmap:usage v1 -->` and `<!-- /appmap:usage -->`: a table with one row for each agent session: `| Session | Start | End | Tokens | Agent time | Step-ins |`. Times are `YYYY-MM-DDTHH:MMZ`, tokens a whole number or `unknown`, agent time in minutes (`42m`, `1h 5m`). Without the plugin, this is the only usage source (spec 5f).

## Migrating from v4

v5 renames the areas of the code from zones to modules (D-40). In v5, `.map/zones/` holds the areas of the app map, so a v4 map must move. `map validate` reports a v4 map with a pointer here. Until it moves, AppMap still reads it: the loader reads `zones/` as modules and `zone:<id>` as `module:<id>`, in memory, so old commits, base maps and pull requests stay readable.

1. Move `.map/zones/` to `.map/modules/`.
2. In each feature, rename `zones:` to `modules:`.
3. In `control.yaml`, change each `subject: zone:<id>` to `module:<id>`.
4. In each decision, change `scope: zone:<id>` to `module:<id>`. Do not change the question, the answer or the reasons: a decision is history.
5. In map text (`what`, `reach`), say module for an area of the code.
6. Set `schema_version: 5` in `appmap.yaml`. Run `map validate`, then `map agents --write` so the AGENTS.md block uses the new word.

## Migrating from v3

`map validate` stops on a v3 map with a pointer to this section. The onboarding skill ([`skills/appmap-onboard/SKILL.md`](../skills/appmap-onboard/SKILL.md)) does the migration as part of onboarding:

- `appmap.yaml`: `schema_version: 4`; remove `modes`; add `people`.
- Features: remove `status` (`shipped`/`building` are present; delete `candidate`; `deprecated` becomes `deprecated: true`). Remove `depends_on`, `phases`, `linear_links`, `why`, `journey`. Add `reach` and `entry`.
- Surfaces: remove `status`; delete `planned` surfaces.
- Modules: remove `kind`; delete modules with no paths.
- `ownership.yaml`: removed. Put person ids in `owners`.
- `criticality.yaml`: removed. Its marks have no person or date, so they are candidates for the first round of control, not records.
- Decisions: questions with answers (see Decision). Keep an old decision only when a person and a date can be named.
- `env/`, `tooling/`, `patterns/`: removed. Draft `tools.yaml` from them.
