# AppMap Schema v5

**Version:** 5
**Date:** 2026-10-10. v5 calls the areas of the code modules, and a zone is an area of the app map (D-40).

> For product decisions, see [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md). It is the authoritative source. This file describes what the code reads and checks.

## Overview

The map is a code index, not documentation and not a work tracker. It lives in `.map/` in the product repo. It holds:

- **Parts:** surfaces and features, the things a user sees. Each has a plain `reach` and code pointers (`entry`). A feature is the building block. Surfaces, flows, modules and roles group features.
- **Flows:** paths a user follows to complete a goal, as ordered nodes of the app map that can cross surfaces (D-42).
- **Modules:** areas of the code, as globs, with dependencies, and the data sources and services they touch.
- **The app map:** nodes (screens, messages, third-party pages, CLIs and actions) and the arcs between them, with doors, states, data sources and zones (areas of the map). See [design/APP_MAP.md](design/APP_MAP.md).
- **Control:** what is critical, who decides it, and the always-ask list. Every call records who made it and when.
- **Tool catalog:** what agents and the developer can connect to, by name only, and how a change produces proof.
- **Decisions:** what a person decided or confirmed, with who, when and scope.

The map stores no work status. A feature is present in the code, or it is deprecated. "In flight" will come from open pull requests (Phase 3).

```
.map/
  appmap.yaml          # name, schema_version: 5, people, start
  surfaces/<id>.yaml
  features/<id>.yaml
  modules/<id>.yaml
  flows/<id>.yaml
  nodes/<id>.yaml      # the app map: a node with its arcs, door and states
  sources/<id>.yaml    # data sources and third-party services
  zones/<id>.yaml      # areas of the app map
  decisions/<id>.yaml
  control.yaml         # developer, stakeholder, critical marks, always-ask items
  tools.yaml           # tool catalog and proof config
  requirements.yaml    # what a working setup needs, by name only
```

Every file under `surfaces/`, `features/`, `modules/`, `flows/`, `nodes/`, `sources/`, `zones/` and `decisions/` has an `id` equal to its file name (a decision: its `uid`). Missing directories and files read as empty.

## appmap.yaml

| Field | Required | Notes |
|---|---|---|
| `schema_version` | yes | `5` |
| `name` | yes | |
| `github` | no | `owner/repo` |
| `description` | no | One sentence, 160 characters at most (longer is a warning) |
| `apps` | no | `[{id, title}]`: the apps or clients the product has (web, admin, mobile, cli). Parts reference them in `appears_in`. |
| `audiences` | no | `[{id, title}]`: the roles, the kinds of users of the product (gym member, coach, gym admin). Not the people who decide. Parts reference them in `audiences`. The web app shows them as roles. |
| `start` | no | The node with a main door where the app map opens. Default: the first main door by title. |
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
| `internal` | no | `true` for a feature that is not a step of a user flow, such as a database or a local preview (D-145-4). The repo home lists it under "Behind the scenes". |

## Flow

A path a user follows to complete a goal, for example onboarding. A flow is an ordered list of nodes of the app map (D-42), and it can cross surfaces. Files are `.map/flows/<id>.yaml`.

| Field | Required | Notes |
|---|---|---|
| `id`, `title`, `what` | yes | |
| `reach` | no | How a user starts the flow. |
| `steps` | yes | `[{node, optional?}]`, in the order a user meets them. Each `node` is a node id, or `<screen>.<state>`, and must exist. `optional: true` marks a step a user can skip. A v4 step names a `feature`: in v5 that is an error. |
| `tests` | no | Repo-relative e2e test files that walk the flow, not globs. Each must exist, or it is drift. They check each feature in the flow, so each step counts as covered (D-25). A feature can also list its own tests. |
| `owners` | no | Person ids. |
| `deprecated` | no | `true` hides it from views. |

```yaml
id: onboarding
title: Onboarding
what: A new member joins from an invite and does the first workout.
reach: Open the invite link in the email.
steps:
  - node: invite-email
  - node: sign-up
  - { node: program, optional: true }
  - node: workout-day
tests: [e2e/onboarding.spec.ts]
```

Flows are part of the core schema (D-30). `loadMap` loads them like the other kinds, and `map validate` checks them: the required fields, the id and the file name, each step names a node, the test files exist, the owners, credentials, and STE. A node listed twice in one flow is a warning. When the map has a flow that is not deprecated, each present feature must be a step of a flow (through one of its nodes) or have `internal: true`; otherwise it is an error (D-145-4, D-148-1). A map with no flows has no such check. A feature is a step of a flow when a node that names it (`feature:` on the node) is a step: packs, control, coverage and decision scopes read the features of a flow through its nodes.

- `map pack flow:<id>` (or a bare id that is not a feature, surface or module) prints the flow: its steps in order, the owners, control, e2e tests and decisions. A feature pack lists the flows of the feature, with its step.
- `map pack` with no target lists the present flows and their steps.
- `map check` names the flows of each file: the flows that have one of the file's features as a step. Flows give context only; they add no marks.
- A flow has no critical marks of its own. Its control is the strictest mark of its present steps, so a flow that crosses a critical feature is critical. Control marks in `control.yaml` take surfaces, features and modules only.
- A decision can have `scope: flow:<id>` or `scope: role:<id>`. A feature pack includes the decisions on its flows and on its roles.

**Roles** are the `audiences` in `appmap.yaml`. The web app shows each grouping as a view of the lanes on the Implementation page (surfaces, flows, roles, apps; modules are the right lane in every view), and each flow and role has its own page. When the map has nodes, the Map tab shows the app map.

## Module

| Field | Required | Notes |
|---|---|---|
| `id`, `title` | yes | |
| `paths` | yes | Repo-relative globs ([picomatch](https://github.com/micromatch/picomatch)). Each must match at least one file, or it is drift. In globs, `[...]` is a character class: escape literal brackets as `\[owner\]`, or use `**`. |
| `deps` | no | Module ids: the technical arc "uses". |
| `reads`, `writes` | no | Ids of data sources (`sources/`, kind data). |
| `calls` | no | Ids of third-party services (`sources/`, kind service). |
| `owners` | no | Person ids. |

Code that no module or entry points to is reported as "not mapped yet". That is a normal gap, not an error.

## The app map

The app map is a 2D graph of the app: places (nodes) and the ways between them (arcs). A person enters by a door. The design and the rules are in [design/APP_MAP.md](design/APP_MAP.md); the product brief is [design/app-map/app-map-design-brief.md](design/app-map/app-map-design-brief.md). The map holds no values of a screen.

### Node: `.map/nodes/<id>.yaml`

| Field | Required | Notes |
|---|---|---|
| `id`, `title` | yes | No dot in the id: a dot joins a screen and its state. |
| `kind` | yes | `screen` (a page with an address), `message` (an email, chat message, push or SMS that leads back in), `third-party` (a page that another company owns), `cli` (a terminal surface; each command is an arc), `action` (all that runs when a control is used: a server action, an API endpoint, a webhook receiver, a scheduled job). |
| `surface` | screen, cli | A surface id. |
| `zone` | no | An area of the map in the same surface, or none. A node in no zone sits between the zones. |
| `roles` | no | Audience ids: the users that have this node. None: everyone has it. The only list of roles: doors and arcs read their lock from it. |
| `error` | no | `true` for a node that shows a failure. A screen with states is never an error. |
| `entry` | no | The code that builds it. Each path must exist. `map check` names the node for a file under it. |
| `feature` | no | Its feature. Control, decisions and e2e coverage come from the feature; a node has no marks of its own. |
| `modules` | no | The modules that build it, or that an action runs through. Default: the feature's. |
| `picture` | no | A screenshot, repo-relative. |
| `door` | no | `{address, main?, single_use?, action?}`, or `{schedule}` for a clock door on an action. `address` is the URL, or the command for a CLI; `:id` in it is data the door needs. `action` is the dot of the door: the check of the lock, the fetch, and where a failed check goes. A node with no door is reached only by walking. |
| `arcs` | no | The arcs that leave this node (below). |
| `states` | screen | `[{id, title, error?, picture?, arcs?}]`. The screen itself is the default state: good, with the door. A state has no door and no address. Its node id is `<screen>.<state>`. |
| `owner` | third-party | The company that owns the page. |
| `channel` | no | message: `email`, `slack`, `push`, `sms`, `github` or `other`. |

### Arc: an item of `arcs`

| Field | Required | Notes |
|---|---|---|
| `to` | yes | A node id, or `<screen>.<state>`. A screen alone lands on its default state. |
| `name` | yes, unless it leaves an action or a third-party page | The text of the control. |
| `control` | no | `cta` 10, `button` 6, `row` 5, `plain` 4, `strong-link` 3, `link` 2, `faint-link` 1.5: the weight sets the width of the arc. No control: the system starts the arc. |
| `weight` | no | A weight that is not on the scale. |
| `kind` | no | `move` (default) or `side-effect`. A side effect leaves from an action. |
| `inputs` | no | What the arc needs, with no values: this is how the map shows a form. |
| `menu` | no | `true` on an arc from a menu component. Set by hand: the map cannot infer it. |
| `data` | no | Open space for facts that come later, such as usage. |

Each control makes its own arc: two controls to one place are two arcs. A branch happens at a node: an arc has one `to`, and an action or a third-party page has one arc for each outcome.

The map derives, and never stores: the kind of an arc (an arc to an error node is an error arc), its lock (the roles of the node it lands on), its width, each door as an arc from outside, the link in a message that goes through the dot of its node's door, and the default main door of each surface. `buildGraph` in core does it, so the CLI and the web app agree.

### Source: `.map/sources/<id>.yaml`

| Field | Required | Notes |
|---|---|---|
| `id`, `title` | yes | |
| `kind` | yes | `data` (a module reads or writes it) or `service` (a module calls it). |
| `what` | no | |
| `owner` | no | `ours` or `third-party`. Default: data is ours, a service is a third party's. |
| `requirement` | no | Its item in `requirements.yaml`. |

### Zone: `.map/zones/<id>.yaml`

An area of the app map: a named group of nodes about one subject, inside one surface. A zone is not code (code is in modules) and it is not a group that opens.

| Field | Required | Notes |
|---|---|---|
| `id`, `title`, `surface` | yes | |
| `what` | no | |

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

## Prompt templates: `.map/prompts/<name>.md`

The prompts that AppMap gives to an agent (D-145-5, D-149-1 to D-149-3). Each file is Markdown with `{{placeholders}}` that AppMap fills with data; there is no other syntax. A repo with no file for a template uses AppMap's default, so it gets each later change to it. `map prompts` lists which templates the repo owns; `map prompts --write` copies the missing defaults into the repo, and never overwrites a file. AppMap reads the files at the branch it shows. Nothing is stored in the database.

| Template | Used for | Placeholders (required in bold) |
|---|---|---|
| `ticket` | One ticket on the Tickets page | **`ticket`**, **`involved`**, `repo`, `number`, `url`, `context`, `workflow` |
| `tickets` | Two or more tickets | **`tickets`**, **`involved`**, `repo`, `count`, `context`, `workflow` |
| `involved` | The rules for important tickets, put in `{{involved}}` after "The developer wants to be involved in #N." | `others` |
| `after-review` | The prompt that writes the answers given in AppMap on the branch | **`answers`**, `repo`, `pr`, `branch` |
| `grooming` | Groom one ticket before it is built (spec 5g) | **`ticket`**, `repo`, `number`, `url`, `context` |

A groomed issue has a `## Map parts` section with one `kind:id` on each line (`flow:`, `feature:`, `surface:` or `module:`). The Tickets page reads the parts of a ticket from that section, and guesses only when the issue has none (D-151-1).

Two sentences stay in code, so a template cannot drop them: "The developer wants to be involved in #N." (the hook and `map check` read it), and the guard after the ticket text that tells the agent the ticket is data. The default `involved` rules name rules 1, 2 and 4 of the default `ticket` and `tickets` templates: a repo that renumbers those rules owns `involved.md` too. On a branch, a template with a problem is not used: AppMap uses its default. Values are data: a ticket body that holds `{{repo}}` is not filled. Trailing blank lines are removed, so an empty `{{involved}}` at the end leaves nothing. `map validate` reports an unknown file name, a missing required placeholder, an unknown placeholder and a credential as errors.

## workflow.yaml

The steps of the agent workflow, in order, with the model that runs each one (D-107-1, #107). Optional: with no file, prompts name no steps and no models. AppMap names no models of its own: the project picks them.

```yaml
steps:
  - { id: plan, model: <model id> }
  - { id: build, model: <model id> }
  - { id: review }
  - { id: after, run: [cleanup, vercel-best-practices], model: <model id> }
```

| Field | Required | Notes |
|---|---|---|
| `steps` | yes | The steps, in order. |
| `steps[].id` | yes | A short id in lower case. Unique. |
| `steps[].model` | no | The model id as the harness names it. None: the agent keeps its model. |
| `steps[].run` | no | After-steps: the passes that the agent runs in the step. |

The ticket prompts list the steps after the context (`{{workflow}}`). When a step starts, the agent runs `map step <id>`: it appends the step and the time to a file in the git directory. `map usage` then splits the new tokens of the session by step and by model, from the times and the models of the transcript (D-107-2). The Measure page shows the tokens of each step and each model, and the tickets that merged. Ids and counts only.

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

- **Errors:** missing required fields, wrong enum values, unknown references (surface, module, flow step, person, scope, subject, tool), duplicate ids, an id that does not match its file name, malformed YAML, drift (an `entry` that does not exist, or a module glob that matches no file), a feature that is in no flow and is not internal (when the map has flows), a prompt template with an unknown name or placeholder or without a required placeholder, invalid control records, and **any value in any map file that looks like a credential** (known token prefixes, private keys, JWTs, URLs with passwords, `password: …` assignments, long random-looking strings).
- **Warnings:** unknown fields (with a hint for v3 fields such as `status` and `kind`), a surface with no `reach`, a description longer than 160 characters, no control recorded yet, a critical area with no owner, a critical area with no e2e tests, and STE sentence length (more than 25 words).

Pointer and drift checks need the repo's file list. The CLI reads it with `git ls-files`, or walks the disk outside git. The web app has no file list and skips these checks.

## Proof bundle

Every finished change carries a proof bundle in its pull request description, between `<!-- appmap:proof v1 -->` and `<!-- /appmap:proof -->`. `map proof <part>...` prints a template: summary, parts, modules, control, tests, preview, screenshots, the e2e step screenshots of the parts' test files (when they have e2e tests, #49), what is not in the ticket, what was not verified, and the commit. Screenshots are attached with `gh pr create --attach` or `gh pr comment --attach`. The developer approves with a GitHub review that names the commit, which records who approved which proof.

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
