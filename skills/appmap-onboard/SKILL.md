---
name: appmap-onboard
description: Set up AppMap in a repo. Drafts the map (parts and modules with code pointers) and the app map (screens, actions and the ways between them), validates it, lists what was checked and what was guessed, records the first round of control, drafts the tool catalog, and adds the AppMap block to AGENTS.md or CLAUDE.md. Use when the developer asks to set up, onboard or refresh AppMap in a repo.
---

# AppMap onboarding

You set up AppMap in the repo that you are working in. Onboarding is done when the developer can confidently start calling agents on this project. At that point a fresh agent session can find its way, knows which tools exist, knows what is critical and who decides it, and attaches proof to every change.

## Rules

- **The code is the documentation.** The map only adds what makes the code fast to search: parts, modules and pointers. Do not describe how code works.
- **Never commit or push.** Leave every change in the working tree for the developer to review.
- **Never write secret values.** Record environment variables by name only. Do not open `.env` files that hold values. Read `.env.example` and code that reads variables.
- **Never invent a reason or a decision.** Never record a call for a person who did not make it. A decision or a control record names the person who made it and the date.
- **Ask about structure only.** Do not ask business-rule questions. Agents capture those later, when real work raises them. Do not ask anything that a two-minute code search answers.
- **Write map text in ASD-STE100 Simplified Technical English.** See "Writing map text" below.

Run map commands with `npx -y github:atralice/appmap <command>`. In this file, `map <command>` means that. The command needs read access to `atralice/appmap` (the same access that loaded this file). If it does not run, stop and tell the developer.

## Step 0. Look at what exists

- No `.map/`: start at step 1.
- `.map/appmap.yaml` has `schema_version: 3`: read "Migrating from v3" at the end of this file, then do steps 1 to 7. Use the old map as input. Do not trust it: check every pointer against the code.
- `schema_version: 4`: do "Migrating from v4" at the end of this file first. Then it is a refresh.
- `schema_version: 5`: this is a refresh. Run `map validate`, fix drift, map the new code, and do only the steps that are not complete.

Ask the developer two things now, in one message:
1. Their name and role.
2. The stakeholder: the person who owns the app and decides what matters (name and role). There can be none. The stakeholder is often not technical and has no agent.

## Step 1. Draft the map

Read the repo: README, CLAUDE.md or AGENTS.md, package manifests, the route tree (for example `app/`, `pages/`, `routes/`), navigation components, server actions and API handlers, the database schema, and the main library directories.

Then write these files.

**Parts** are what a user sees.
- A **surface** is a product area that a user enters, for example "Trainer app" or "Admin". Most apps have 3 to 8.
- A **feature** is a capability that a user sees, on exactly one surface. Name it in the words that a user would use.
- Every part has a `reach`: how a user gets there, in plain words with the labels on screen. Example: "Trainer app, open a client, then Programs."
- Every feature has an `entry`: the files or directories where it starts in the code. Use the route file or page, the main component, or the server action. Use plain paths, not globs. A path with square brackets (Next.js route folders such as `app/[id]/page.tsx`) must be quoted in YAML, or written as a block list: `entry: ["app/[id]/page.tsx"]`.

**Modules** are areas of the code. Each module has `paths` (globs) and `deps` (the modules it depends on). A zone is something else: an area of the app map (below). In `paths`, square brackets are a character class: for a Next.js `[id]` folder write `app/*/page.tsx` or `app/**`. Make modules that match how the code is organized, for example one per app section, one per domain library, and one for the database schema.

**Apps and audiences (roles)** let people see the map by where things appear and by who sees them. In `appmap.yaml`, declare `apps` (the apps or clients, for example web, admin, mobile, cli) and `audiences` (the roles: the kinds of users of the app, for example gym member, coach, gym admin; not the people who decide). Find them in the route tree, the separate apps of a monorepo, and the roles in the auth code. On each surface, set `appears_in` and `audiences`. Set them on a feature only when it differs from its surface. These are guesses: put them in the checked-versus-guessed list (step 3).

**Flows** are paths that a user follows to complete a goal, for example onboarding or a first payment. A flow is not a surface: it can cross surfaces (an invite email, then the web app). Put each flow in `.map/flows/<id>.yaml`, with the nodes of the app map (below) in the order that a user meets them (D-42). Draft the app map first. Mark a step that a user can skip with `optional: true`. Find flows in the code: redirects after sign-up or sign-in, wizards and multi-step forms, invite links, and emails that link back into the app. Draft only the flows that you can follow in the code. Each flow is a guess: put it in the checked-versus-guessed list (step 3). If an item looks like a surface but is a path across surfaces, make it a flow.

**The app map** shows how a person moves through the app: places (nodes) and the ways between them (arcs). A person enters by a door. Write one file for each node in `.map/nodes/<id>.yaml`. The fields are in the reference and the examples below. Read the code in this order:

1. **Doors, from the routes.** Each route with an address is a `screen` with `door: { address }`. Write the path only, as the person sees it, with `:name` for data that the door needs: `/store/:slug/orders/:orderId`, also for a Next.js `[slug]` folder. Two apps can both have `/`: their nodes are in different surfaces. Mark `main: true` on the entries that the product wants: the landing page, the sign-in page, the CLI. A reset link or an invitation link is `single_use: true`. When a layout, a guard or middleware checks the session or the role before the page, or loads its data, make that one `action` node and name it in `door.action`. One action holds every check of the door, also when two run one after the other. Its arcs go where a failed check sends the person (the sign-in page, a 403 or a 404 screen). A route that only sends the person on (a redirect) is an `action` with `door: { address }` and one arc for each place it sends them.
2. **Screens, from what a person sees.** The page component is the screen. A step of a wizard, an empty list, a "check your email" view, a modal or a drawer of the page, and an error view of the same page are its `states`. The screen itself is the default state: it is good, and only it has the address. A state with a failure has `error: true`. A screen that differs by role is two screens, not two states. A part that shows inside several pages is not a node. Do not make a state for each value of the data: the map holds no values.
3. **Arcs, from the controls.** Read each screen for links, buttons, menus and forms (`<Link>`, `href`, `router.push`, form actions, `onClick` that navigates or calls the server). Each control makes its own arc, also when two controls go to the same place. `name` is the text on the control, or its label when it is an icon. Pick `control` from how prominent the control is on its screen:
   - `cta`: the one main call to action of the screen (10). When every button is filled, only the main one is `cta`.
   - `button`: any other button, also an icon button (6).
   - `row`: a row of a table or a list, or a card (5).
   - `plain`: a tab, a select, a checkbox or a toggle (4).
   - `strong-link`, `link`, `faint-link`: a bold link, a text link, a small muted link (3, 2, 1.5).
   The fields of a form are the `inputs` of its submit arc: names only, never values. A control in a navigation bar or a sidebar gets `menu: true`; that is a guess for the checked-versus-guessed list. A control that stays on the same screen (an anchor, sorting, filters, pages of a list) makes no arc. The browser's Back is not an arc; a Back button in the app is.
4. **Actions, from what runs.** A mutation that a control starts (a server action, a POST, PUT or DELETE handler, a client function that calls the server) is an `action` node with the modules that it runs through. The arc from the screen goes to the action. The action has one arc for each outcome that the person sees: a redirect or a next view is a good arc, and an error that the person sees is an arc to an error state or an error screen. A failure that the person does not see (only a log) has no arc. A control whose outcome a check on the page decides (a minimum amount, a missing field) goes to an action too: a branch happens at a node, never on an arc. Something that the action causes and the person does not go to (an email sent, an issue opened) is `kind: side-effect`. An action that only stores something and leaves the person where they are has no arcs. Reading data for a page is not an action: it is part of the door. A webhook receiver is an action with `door: { address }`. A scheduled job is an action with `door: { schedule }`.
5. **Messages.** Each email, chat message, bot comment, push or SMS that leads back in is a `message` node with `channel` (`email`, `slack`, `push`, `sms`, `github` or `other`, for example WhatsApp) and `modules`: the modules that build it, on the server or in the browser. Each link in it is an arc to the node it opens, with the link text as its name.
6. **Third-party pages.** An OAuth page, a checkout, a chat app or a form on another company's site that the person passes through is a `third-party` node with `owner` (the company). It has one arc for each way back: good and error. A page with no way back has no arcs. Plain links to social profiles are not part of the map.
7. **Roles.** Put the audiences that have a node in its `roles`, from the auth checks. A public node has no roles: everyone has it. Arcs and doors read their lock from it.
8. **Code and features.** Give each node its `entry` (the page, the action, the handler) and its `feature` when one feature holds it. A node with a feature gets control, decisions and e2e coverage from it.
9. **Modules and sources.** The app map needs modules that are small enough to show what runs behind one action: one for each app section, each domain library, each group of API routes and the database schema. Split a large module when you need to, and say so: a control mark on a split module needs the stakeholder again (D-96-1). Add `.map/sources/<id>.yaml` for each place where data lives (`kind: data`: the database, a bucket) and each external API (`kind: service`). On each module: `deps` lists the modules that it uses, `reads` and `writes` list data sources, and `calls` lists services.
10. **Zones and the start.** A zone (`.map/zones/<id>.yaml`, with `id`, `title` and `surface`) is an area of the app map inside one surface, such as everything about orders. A screen that leads into many zones, such as a search or a home, is in no zone. Set `start` in `appmap.yaml` to the main door where the map opens.
11. **Flows.** A step of a flow names a node. A flow can change who acts (a customer orders, then the seller opens the order): the steps stay in the order that the work happens.

Draft every screen and every action that a person can reach. Put the guesses in the checked-versus-guessed list: menu marks, a state that could be a screen, the roles of a node, the zone of a node and the modules that you split.

Reference. A node has `id` (no dot), `kind` (`screen`, `message`, `third-party`, `cli` or `action`), `title`, and these when they apply: `what`, `surface` (needed on a screen and a CLI), `zone`, `roles`, `error`, `entry`, `feature`, `modules`, `door`, `arcs`, `states` (screens only), `owner` (third-party pages), `channel` (messages). A door has `address`, or `schedule` (actions only), and `main`, `single_use`, `action`. An arc has `to` (a node id, or `<screen>.<state>`), `name` (needed unless it leaves an action or a third-party page), `control`, `weight`, `kind` (`move` or `side-effect`; a side effect leaves an action), `inputs` and `menu`. Quote any text that has a comma or `: ` in it.

```yaml
# .map/nodes/sign-up.yaml
id: sign-up
kind: screen                      # screen | message | third-party | cli | action
surface: trainer                  # a surface id, not an app id
zone: account                     # optional: an area of the app map in this surface
title: Sign up
roles: [member]                   # optional: audience ids. None: everyone has it
entry: [src/app/signup/page.tsx]
feature: signup                   # optional: control, decisions and e2e tests come from it
door: { address: /signup, main: true, action: check-session }
arcs:
  - { name: Create account, to: create-account, control: cta, inputs: [Name, Work email, Password] }
  - { name: Log in, to: log-in, control: link }
states:                           # the screen itself is the default state
  - { id: check-email, title: check your email }
  - { id: email-in-use, title: Email already in use, error: true }
```

```yaml
# .map/nodes/create-account.yaml
id: create-account
kind: action
title: Create account
entry: [src/app/signup/actions.ts]
modules: [accounts, email]
arcs:                             # one arc for each outcome; a branch happens here
  - { to: sign-up.check-email }
  - { to: sign-up.email-in-use }
  - { name: sends the confirm email, to: confirm-email, kind: side-effect }
```

```yaml
# .map/nodes/confirm-email.yaml
id: confirm-email
kind: message
channel: email                    # email | slack | push | sms | github | other
title: "Email: confirm"
modules: [email]
arcs:
  - { name: Confirm my email, to: dashboard, control: cta }
```

```yaml
# .map/sources/database.yaml          # .map/zones/account.yaml
id: database                          # id: account
kind: data                            # title: Account
title: Our database                   # surface: trainer
what: users, sessions and payments
```

**People** go in `appmap.yaml`. Owners and every `by` field use a person id, never a GitHub handle. Do not take owners from CODEOWNERS. When you do not know the owner, leave `owners` out: "no owner yet" is a normal state.

Do not map tests, build configuration or tooling as parts. Modules may overlap. Test files are not reported as "not mapped yet", so you do not need modules for them. Code that no module or entry points to shows as "not mapped yet". That is a normal gap, not an error.

```yaml
# .map/appmap.yaml
schema_version: 5
name: bloc
github: atralice/gb             # optional: owner/repo on GitHub
description: Gym app for trainers and their athletes.   # one sentence, 160 characters at most
apps:
  - { id: web, title: Web app }
  - { id: admin, title: Admin }
audiences:
  - { id: trainer, title: Trainers }
  - { id: athlete, title: Athletes }
people:
  - id: antonio
    name: Antonio Tralice
    role: Developer
  - id: agos
    name: Agos
    role: Owner
```

```yaml
# .map/surfaces/trainer.yaml
id: trainer                       # same as the file name
title: Trainer app
what: The app that trainers use to manage athletes, programs and payments.
reach: Sign in as a trainer.
entry: [src/app/trainer/layout.tsx]   # optional for surfaces
appears_in: [web]
audiences: [trainer]
owners: [antonio]                 # optional
```

```yaml
# .map/features/membership-payments.yaml
id: membership-payments
surface: trainer
title: Membership payments
what: Trainers see which athletes paid the gym fee and record new payments.
reach: Trainer app, then Payments.
entry: [src/app/trainer/payments, src/lib/payments/cycle.ts]
modules: [trainer-app, payments, db]
owners: [antonio]                 # optional
# deprecated: true                # only for a feature that is being removed; it is hidden from views
```

```yaml
# .map/flows/onboarding.yaml
id: onboarding
title: Onboarding
what: A new athlete joins from an invite and does the first workout.
reach: Open the invite link in the email.
steps:                            # nodes of the app map, in the order that a user meets them
  - node: invite-email
  - node: accept-invite
  - node: program
    optional: true                # a user can skip this step
  - node: workout-day
owners: [antonio]                 # optional
```

```yaml
# .map/modules/payments.yaml
id: payments
title: Payments library
paths: [src/lib/payments/**]
deps: [db]
```

**Decisions** are questions with answers, in `.map/decisions/<uid>.yaml` (the file is named by a UUID; people use the `id`, like `D-12`):

```yaml
uid: 3f2b9c1e-…                      # a new UUID; never changes
id: D-12                             # the next free number
title: Grace period for fees         # a short name
question:
  type: choice                       # noul (yes/no) | choice | score
  instructions: How long does a membership stay active after its fee is due?
  criteria: { five-days: Five days., none: No grace period. }   # choice: option → text; score: levels, lowest first
scope: module:payments                 # global | surface:<id> | feature:<id> | module:<id> | flow:<id> | role:<id>
answer: { value: five-days, by: agos, at: 2026-10-05, why: "…only what the person said…" }
```

When an answer needs a code change, open a ticket for it and set `follow_up: <ticket URL>`; do not change the code in the same step. Onboarding records no decision unless the developer states one. A question nobody has answered yet has no `answer`; it waits for the person who decides that area (or `assignee`). To suggest an answer yourself, set `proposed: { value, by: <your agent id>, at }` and add yourself to `people` with `agent: true`.

The map stores no work status. Do not add `status`. A feature is present in the code, or it is `deprecated: true`. Do not add features that are not in the code yet.

## Step 2. Validate

Run `map validate`. Fix every error. Errors include missing fields, unknown references, pointers to files that do not exist (drift), and values that look like credentials. Fix warnings when the fix is clear, for example a sentence that is too long.

Read the "Not mapped yet" line. If a large directory is product code, add it to a module or a part. Leave the rest.

Run `map pack` and read the list of parts. A new agent must be able to find the right part from a request in product words. If two parts are hard to tell apart, make their titles and `reach` clearer.

## Step 3. Checked versus guessed

Tell the developer what you verified in the code and what you assumed. Use two short lists.

- **Checked:** facts that you confirmed in the code. Example: "Payments starts at src/app/trainer/payments/page.tsx."
- **Guessed:** decisions about the map's structure that the code does not settle. Example: "Programs and Program editor: one feature or two?" or "Where does onboarding start: the invite page or the sign-up action?"

Turn the guesses into at most seven questions: keep the ones that change the most of the map, and leave the rest in the guessed list. The developer answers each question or snoozes it. Update the map with the answers, and validate again. Do not ask what the app should do: those are business rules, and they are out of scope here.

## Step 4. First round of control

The stakeholder makes these calls. Before agents start, record them.

1. **Propose critical candidates.** From the code, list the parts and modules that look critical: money (prices, payments, billing), sign-in and sessions, user data (personal data, deletion, exports, sharing), permissions, and destructive database migrations. For each candidate, give the evidence (the file) and say that it is a guess.
2. **The developer walks the stakeholder through the list.** For each candidate, the stakeholder says whether it is critical. For each critical area, the stakeholder chooses who decides:
   - `stakeholder`: the stakeholder decides. Agents do not stop: they record each call there as a proposal, and the stakeholder answers it before the merge. On an important ticket, agents stop and ask the developer.
   - `developer`: the developer decides and approves from the proof.
   - `off-limits`: agents do not change it.
   Everything that is not critical is the developer's to decide.
3. **Always-ask items.** Three items are always on and nobody can remove them: a change that contradicts a recorded decision, a change that touches money, and a change that deletes or exposes user data. Ask the stakeholder for their own items. Example: "Anything that changes what members see on their workout screen."
4. **Record the answers** in `.map/control.yaml`. Each record has `by` (the stakeholder), `recorded_by` (the developer) and `at` (the date of the call, YYYY-MM-DD).

Record only what the developer tells you that the stakeholder said. If the stakeholder is not available yet, record `developer` and `stakeholder` only. Tell the developer that this step is open and that agents treat every area as the developer's until it is complete. Never fill in the stakeholder's answers yourself. If there is no stakeholder, the developer makes these calls and `by` is the developer.

```yaml
# .map/control.yaml
developer: antonio
stakeholder: agos
critical:
  - subject: module:payments           # surface:<id>, feature:<id> or module:<id>
    decides: stakeholder             # stakeholder | developer | off-limits
    by: agos
    recorded_by: antonio
    at: 2026-10-05
  - subject: module:db
    decides: developer
    by: agos
    recorded_by: antonio
    at: 2026-10-05
always_ask:                          # the stakeholder's own items; the three defaults are built in
  - id: workout-screen
    text: The change alters what members see on their workout screen.
    by: agos
    recorded_by: antonio
    at: 2026-10-05
```

A feature inherits the marks of its surface and its modules. A mark on a shared module, such as a core library, makes every feature that lists the module critical. Tell the stakeholder this before they mark a shared module. Run `map pack <id>` on a critical part and check that the control line is correct. Run `map check <file>` on one file inside the area and one outside it: the first must say ASK (or REFUSE), the second GO.

## Step 5. Tool catalog

List what agents and the developer can connect to: databases, test and preview environments, deploys, review tools and screenshot tools. Look at:
- environment variable names: `.env.example`, env schema files, and code that reads `process.env` or the same in other languages;
- SDKs and clients in the package manifests (for example Prisma, Stripe, Sentry, Playwright);
- MCP configuration: `.mcp.json`, `.claude/settings.json`, `.cursor/mcp.json`;
- CI workflows in `.github/workflows/`;
- deploy configuration: `railway.json`, `vercel.json`, `fly.toml`, `Dockerfile`.

Write `.map/tools.yaml`. Every entry is `status: missing` until the developer grants it. Use `kind: plugin` for MCP servers and agent plugins, and `kind: setup` for a script that prepares a fresh clone or worktree (make one if the repo needs several commands before work can start). In `requires`, list the commands a tool needs on the PATH. In `env`, list only the variables that must be set in the agent's shell to use the tool; leave out variables that the app reads from its own env files or that only the deploy needs. Then run `map doctor`: it shows which tools are ready on this machine. Default `who` to `developer` for anything that writes to production or deploys. Use `agents` for read-only test databases, previews and screenshot tools.

```yaml
# .map/tools.yaml
tools:
  - id: test-db
    name: Test database
    kind: database                   # database | environment | deploy | review | screenshot | other
    reaches: The local Postgres test database, gb_test
    mode: read                       # read | write | read-write
    who: agents                      # agents | developer (developer only)
    how: Load .env.test, then run psql "$DATABASE_URL".
    env: [DATABASE_URL]              # names only, never values: what must be set in the agent's shell
    requires: [psql]                 # commands it needs on the PATH; map doctor checks them
    status: missing                  # missing | granted
    # granted_by: antonio            # add both when the developer grants it
    # granted_at: 2026-10-05
proof:
  tests: pnpm test                   # the command, or a list of commands, that runs the tests
  preview: railway-preview           # tool id of the preview environment
  screenshots: playwright            # tool id of the screenshot tool
```

Show the developer the missing tools as a day-one access checklist. Change an entry to `granted` only when the developer says so. Then add `granted_by` and `granted_at`.

Then write `.map/requirements.yaml`: what a working setup needs, so any developer or agent can get it working without asking. Use the same sources (env names, manifests, CI, deploy files, the README setup steps). One item for each env variable, database, command-line tool, and other dependency or service. Names and descriptions only: never a value, an example of a value, or a part of a value ("starts with sk_" is a part). `map validate` fails on credential-like text. See "requirements.yaml" in docs/SCHEMA.md for the fields. Ask the developer which items are required and who to ask for each one. The Control page then lists them with Check and Set up prompts.

## Step 6. Agent instructions

Run `map agents --write`. It adds a marked block to `AGENTS.md`, or to `CLAUDE.md` when only that file exists. The block points agents to the map, control, the tool catalog and the proof loop. It changes nothing outside its markers. To pick the file, use `--file CLAUDE.md`.

If the developer uses Claude Code, do two more things:
1. Claude Code reads `CLAUDE.md`, not `AGENTS.md`. When the block went into `AGENTS.md`, add the line `@AGENTS.md` to `CLAUDE.md` (create the file if needed).
2. Offer the control hook. If `.claude/settings.json` already has a PreToolUse hook that runs `map hook`, leave it. With it, Claude Code runs `map check` before every file edit. An edit in an area the stakeholder kept goes on, and the hook tells the agent to record its calls as proposals. An edit in an off-limits area is blocked. If the developer agrees, merge this into `.claude/settings.json`. Keep every setting that is already there.

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write|MultiEdit|NotebookEdit",
        "hooks": [{ "type": "command", "command": "npx -y github:atralice/appmap hook", "timeout": 60 }]
      }
    ]
  }
}
```

The hook starts to work in the next Claude Code session. It does not see edits made through shell commands.

Add the merge gate, for every agent tool. Agents do not stop in a critical area: they record each call as a proposal, and the person who decides answers it before the merge. This CI check shows each open proposal on its pull request. It runs on every push to a pull request, whatever files it changes. Write `.github/workflows/decisions-gate.yml`:

```yaml
name: Decisions gate
on:
  pull_request:
  workflow_dispatch:
jobs:
  open-proposals:
    name: Open proposals
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 2
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
      - run: npx -y github:atralice/appmap gate ${{ github.event_name == 'pull_request' && '--base HEAD^1' || '' }}
```

On a pull request, the gate also checks the stakeholder's parts: a pull request that changes them must have a decision that she decides. Her answers are her approval.

- If the repo already has `.github/workflows/decisions-gate.yml` that runs on `pull_request_review` (an older AppMap setup), replace it with the file above. Then tell the developer to remove "No open proposals" from the required status checks of the default branch: `gh api -X DELETE repos/<owner>/<repo>/branches/<default branch>/protection/required_status_checks` removes all required checks, so check first that it is the only one. While that check stays required, each new commit waits for a review.
- Run `map gate` now. If the map already has proposals with no answer, list them for the developer: the person who decides answers each one before the gate can pass.
- Tell the developer: the check is red while a proposal waits for its answer. Merge when "Open proposals" passes. Do not make it a required check: the developer reads it and decides the merge.
- A person merges every pull request. Do not turn on auto-merge, and tell the developer not to use it in this repo.

## Step 7. Connect Mission Control

Mission Control is the AppMap web app, at https://web-production-c47e8.up.railway.app. It shows the map, the control record and the tool catalog. It reads `.map/` from the default branch on GitHub. Tell the developer to do these steps. You cannot do them, because they need the developer's GitHub account:
1. Install the AppMap GitHub App on the account that owns the repo. Select only this repo. The app needs read access to contents and metadata, and nothing more. Antonio has the install link.
2. Ask Antonio to add the developer's GitHub login to the sign-in allowlist.
3. When the map is on the default branch, open `https://web-production-c47e8.up.railway.app/r/<owner>/<repo>/map`.

## Step 8. Report

Run `map validate` one last time. Then tell the developer:
- the number of surfaces, features and modules, and of nodes and main doors in the app map, and the main "not mapped yet" gaps;
- the checked and guessed lists, with the questions that are still snoozed;
- the control status: recorded, or open and waiting for the stakeholder;
- the missing tools checklist;
- the Mission Control steps from step 7 that are still open;
- the files you changed. You did not commit or push anything.

Then suggest a test. In a fresh session, the developer asks for a small change in product words, without paths. The agent must find the code, run `map check` before each edit, follow or flag the recorded decisions, use catalog tools, and attach a proof bundle.

## Writing map text

Write `what`, `reach`, decision text and always-ask items in ASD-STE100 Simplified Technical English:
- Keep sentences short: 20 words at most for instructions, 25 for descriptions.
- Write one topic in each sentence.
- Use the active voice and the simple present tense.
- Use one word for one thing. Use the words on screen for screen elements.
- Keep articles ("the", "a"). Do not use slang or jargon that a new reader cannot know.

`map validate` warns about long sentences. A person reviews the rest.

## Migrating from v4

v5 calls the areas of the code modules (D-40). A zone is now an area of the app map. Move the map:
1. `git mv .map/zones .map/modules`.
2. In each feature, rename `zones:` to `modules:`.
3. In `control.yaml` and in each decision `scope`, change `zone:<id>` to `module:<id>`. Change nothing else in a decision: it is history.
4. In map text, say module for an area of the code.
5. Set `schema_version: 5`. Run `map validate` and `map agents --write`.

## Migrating from v3

- `appmap.yaml`: set `schema_version: 5`. Remove `modes`. Add `people`.
- Features: remove `status`. `shipped` and `building` become present. Delete `candidate` features: they are not in the code. `deprecated` becomes `deprecated: true`. Remove `depends_on`, `phases`, `linear_links` and `why`. Use `journey` steps to write `reach`. Add `entry`.
- Surfaces: remove `status`. A `planned` surface is not in the code: delete it.
- Modules: remove `kind`. A module with no paths is not code: delete it, or move it to the tool catalog.
- Owners: change GitHub handles to person ids in `people`. `ownership.yaml` goes away: put owners on the items.
- `criticality.yaml` goes away. Its marks have no person or date, so do not copy them into `control.yaml`. Use them as candidates in step 4.
- Decisions: the v4 shape is `what`, `why` (optional), `who`, `when` and `scope`. Keep an old decision only when the developer names the person who made it and the date. Otherwise ask the developer, or drop it.
- `env/catalog.yaml`, `tooling/caps.yaml` and `tooling/clis.yaml` go away. Use their variable names and tools to draft `tools.yaml`.
