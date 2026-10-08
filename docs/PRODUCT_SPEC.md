# AppMap Product Specification

**Status:** Approved by Antonio on October 4, 2026. Updated October 5, 2026: dogfood on AppMap (section 4).  
**Author:** Product  

Examples are from AppMap or made up. None come from a client.

---

## 1. What AppMap is

**AppMap is what you give a developer to turn them into a one-man software factory.** It guides the agents working on a project so one developer can move very fast. The people who own the app stay in control of what matters, without reading code and without needing an agent of their own.

This is Antonio's framing, and it's the spine of the spec. It matches the site's line: "One engineer. A fleet of agents. Your software factory."

It rests on three pillars (Antonio's) and four pieces that make them work (product's proposal):

| # | Piece | One line |
|---|---|---|
| 1 | **Onboarding** | The code is the documentation. The map only adds parts and zones as search heuristics. Onboarding also sets the first round of control. |
| 2 | **Tooling** | Agents and the developer can connect to databases, test environments, deploys, reviews and screenshots. The developer controls all of it from the app. |
| 3 | **Control** | Stakeholders delegate decisions or take them themselves, and they mark which parts or zones are critical. |
| 4 | **Proof loop** | Every change carries evidence: tests, a preview, screenshots and a short summary. A human can approve without reading code. This is what tooling is for. |
| 5 | **Stakeholder inbox** | One place showing what needs the stakeholder and what changed. |
| 6 | **Decision capture during work** | Questions that come up mid-task become recorded decisions. |
| 7 | **Trust ramp** | Each zone starts with a human reviewing every critical decision and earns autonomy from its track record. |

How they connect: onboarding lets agents find things and tells them what's critical. Tooling lets them do the work and produce proof. The proof loop turns each change into something a non-technical person can judge. Control and the inbox decide who judges what. Decision capture keeps the answers. The trust ramp shrinks human review where it's earned.

**Every call records who made it.** Approvals, rejections, critical marks, delegation, always-ask items, decisions and trust step-ups all record the person and the date.

Supporting framing (Aaron, 2026-09-29, echoed by a post from santtiagom_): the bottleneck is no longer engineering, it's where people's time goes. Control, the inbox and the trust ramp are how AppMap acts on that. This is opinion, not user research.

## 2. Problem

A developer with agents can now write code far faster than before. Three things still slow them down:

- **Finding their way.** On an unfamiliar repo, agents rediscover the app every session and guess at what they don't check.
- **Doing the work end to end.** Agents can write code but often can't reach the database, a test environment, a preview or a screenshot. The developer becomes the glue.
- **Getting a yes.** The people who own the app can't read code and usually have no agent. Either they approve blindly, or the developer explains every change, or nobody asks them. Their questions go through the developer, who becomes the bottleneck. Reasons behind behavior get lost, and agents fill the gap with guesses.

For Antonio's agency, this decides whether one placed developer can deliver like a team, and whether the client trusts the result.

## 3. Who it's for

| Role | What they need | Pillar |
|---|---|---|
| **Developer and their agents** (primary) | Agents that find their way on day one, know what's critical, can reach every tool they need, and attach proof to every change. | 1, 2, 4 |
| **Stakeholder** (client PM, product owner, decision maker; often not technical, usually no agent) | A web app showing what needs them and what changed. Approve or reject in plain language. Ask questions about the app through their own agent, if they have one. Mark what's critical. Delegate the rest. In their own language. | 3, 5, 6 |
| **The agency** (buyer and seller) | A sales tool ("one engineer, a fleet of agents, and you stay in control") backed by something the client can see. | All |

Go-to-market order: agency sales tool first, used by our developers on every client. Client self-serve comes later.

**The stakeholder is never blocking during work.** Agents don't stop for her. She only approves the decisions in PRs that touch areas she kept or hit always-ask cases, before they merge. The developer handles everything else.

Two kinds of human review stay distinct. The developer reviews and merges every PR. Stakeholder approval covers the decisions in what the stakeholder kept for themselves. Neither replaces the other. Nothing merges without a human. There is no auto-merge (Antonio's decision, 2026-10-04).

Assumption: roles come from planning notes, not interviews.

## 4. Dogfood: AppMap on itself

**Antonio's decision (2026-10-05).** We build AppMap with AppMap. Every exit test runs on AppMap's own repo (`atralice/appmap`). This replaces Bloc as the dogfood project.

- **App:** AppMap (`atralice/appmap`). Its map is in `.map/`, and its agents already work through the control hook, the decisions log and the proof loop.
- **Developer:** Antonio.
- **Stakeholder:** Antonio for Phases 1 and 1b. Phase 2 needs a person who doesn't read code and has no agent. Who that is on AppMap is open (section 13).
- **Bloc later.** Antonio tests on Bloc (`atralice/gb`, his gym app, with Agos as the stakeholder) when the product is stable enough. That is a later check, not a gate for any phase.
- **Limit:** Antonio wrote AppMap, so it can't test onboarding on an unknown repo. Before claiming onboarding works on a client repo, a developer has to run Phase 1 on a repo they don't know.

**How success is measured.** Each phase has an exit test, run on AppMap, and the phase is done when it passes. There are no benchmarks or numeric targets. Measurement (5f) is different: it helps the developer find how to work fastest. It sets no target and gates no phase.

## 4b. Language

- **AppMap is multilingual, with English as the default.**
- **For now, English only** (Antonio's decision, 2026-10-04). Summaries, decision cards and the UI are in English. Translation into the stakeholder's language comes later. The rules below describe the target.
- **Stakeholders see AppMap in their own language:** the UI, answers to their questions, change summaries and proof summaries. For Agos that's Spanish.
- **Agents work in English.**
- **Requirement: when agents write documentation, they use ASD-STE100 Simplified Technical English.** This covers map content (parts, zones, `reach`), decision entries, and summaries kept in the map. STE's controlled vocabulary and short sentences make the source easier for agents to read, for humans to check, and for translation to stay accurate. Validation or review should be able to flag text that isn't STE (how is architect's call).
- People's own words stay as they said them. A stakeholder's answer or rejection reason is kept in her original language next to its STE English record, so nothing she said is lost in translation.
- Developers see the English source by default.

How stakeholder translation relates to the English STE source is a question for architect (section 14).

## 4c. Build order

**Antonio's decision (2026-10-04).** AppMap gets a database for derived state, measurement, an optional plugin for the agent tools, and a local companion. Notifications are in the app only. No Slack. The order of work (updated 2026-10-07):

| Step | What | Section | Phase |
|---|---|---|---|
| 1 | Product-first map home screen: flows show what the app does, with features and zones one click deeper. Update AppMap's own `.map/` to add six core flows (follow-up ticket). | 5a | 1 |
| 2 | Fewer decisions: agents make most calls themselves as auto-accepted entries. Only critical cases (critical areas, money, user data, security, product direction, always-ask, contradicting a decision) become blocking proposals. Aim for 1-2 blocking proposals per PR. Update CI check to count only blocking proposals. | 5b, 6c | 1 |
| 3 | Grooming: a grooming prompt helps scope tickets (goal, map parts, importance, warnings). Groomed tickets stay in the tracker. Ticket stages derived from GitHub. | 5g | 1 |
| 4 | Multi-ticket work: one branch, one PR, commits grouped by ticket (Option A from batch build spec). Each ticket gets "Closes #N". This replaces the stacked-PR approach. | 5i2 | 1 |
| 5 | Better prompts: prompt templates (single ticket, batch, involved mode, after review, grooming) are editable per project, live in the repo, and improve over time. Refine step before handoff. AppMap learns from outcomes (rework, step-ins, first-pass rate, blocking decisions per PR). | 5i2 | 1, 1b |
| 6 | Environments: production, staging, per-PR previews. Listed in the repo by name and URL pattern only. "Open preview" on tickets and PRs. Preview and live stages in ticket stages. | 5f | 1 |
| 7 | Postgres on Railway and GitHub sync. Proposed blocking decisions from every open branch go into one inbox. The live "waiting on you" queue, from GitHub data only. | 4d, 5h, 5j | 1b |
| 8 | The product-person loop, dogfooded on Antonio: "needs you" and "what changed" in the app dashboard. Decisions shown as decision cards with tradeoffs. | 5i, 6c | 1b |
| 9 | The AppMap plugin for Claude Code only. It sends usage data from day one, broken down by model and harness. Codex and Cursor wait until we see how it works (Antonio's decision, 2026-10-04). Per-project agent workflows and prompt templates built interactively and shipped through the plugin. | 5k, 5i2, 5j | 1b |
| 10 | Names imported from GitHub Actions, and the measurement page with usage breakdown by model, harness, and work type. | 5e, 5j | 1b |
| 11 | Last: the `map connect` companion and local checks for the environment requirements. | 5l, 5e | 1b |
| 12 | The stakeholder web app: sign-in for people not on GitHub, and approvals that gate the merge. | 6, 7 | 2 |

Phase 1 work that isn't done yet continues in parallel. The manual environment requirements list (5e) is part of Phase 1. Phase 3 (section 8) comes after Phase 2. A native desktop app is not planned (section 9).

## 4d. Data: what lives where

**The rule.** The repo is the source of truth. Anything a person decides ends up in git. The database holds only state derived from git and GitHub, plus operational state. We can delete the database and rebuild it from git and GitHub at any time, and no decision is lost.

| Where | What | Why there |
|---|---|---|
| **Repo** (`.map/`) | Features, surfaces, zones, owners (people by name and role). Decisions: questions, proposals with their options, answers and refusals, append-only. Control: critical marks, delegation, always-ask items. Tooling catalog and environment requirements, by name only. | Agents read plain files with nothing installed. Every change is reviewed like code. |
| **GitHub** | PRs, commits, reviews, checks and issues. Proof bundles on PRs. Who approved each PR, and when. The usage summary of each PR (5f). | GitHub is evidence and the record of who approved what. |
| **Postgres** (Railway) | As little as possible: IDs, counts and times. Users and sign-in, including people not on GitHub. In-app notifications and their read state. The inbox index (which decision is open on which branch). The event log as IDs and times (GitHub webhooks, usage events from the harnesses, ticket picks). Metrics. The index from PRs and commits to features and zones, the in-flight list and risk reason codes. Secret names imported from GitHub Actions. Results of local checks (present, missing, wrong version). Audit log. No text derived from the client's code. | Things that happen over time, across branches, or to people not on GitHub. Git alone can't answer them fast, or at all. |

- **Rebuildable.** A rebuild reads git and GitHub again (and the GitHub Actions name list for imported secret names). The inbox, "what changed", the in-flight list and the metrics that come from PRs all come back. Metrics from events that only the database has (ticket picks, step-in clicks, agents running at the same time) may reset. We don't add metadata to the repo to keep them (section 14).
- **Reset, not lost** (Antonio's decision, 2026-10-04). Some operational state starts fresh after a rebuild: sign-in sessions, notification read state, local check results (the companion runs them again), and metrics from database-only events.
- **Login identities live only in the database.** People and roles are in the map by name, but login identities (for example email addresses) are not in the repo. After a full rebuild, people are invited again.
- **Never the only copy.** The database never holds the only copy of a decision or an approval. An answer or approval given in the web app counts only once it's written to git or GitHub (how is architect's call, section 14).
- **No secret values anywhere.** Not in the repo, the database, events or logs.
- **No work status.** The map stays a code index. "In flight" is derived from open PRs and isn't stored as a status. Tickets stay in the client's tracker.
- **Single-tenant.** One database per deployment.
- **Where it runs.** The database runs in our Railway account, also for client projects. We don't run Postgres in the client's environment, because it's too complex. **Nothing derived from the client's code is stored with us** (Antonio's decision, 2026-10-04, later the same day; it replaces "derived data is stored with us"):
  - The database keeps IDs, counts, times and sign-in only.
  - Plain-language summaries are made locally, by the developer's agent, and written to the PR or the repo. English only for now (4b).
  - The web app reads text (questions, summaries, proof) from GitHub when it shows a page. It doesn't store that text.
  - Everything critical lives in the repo.
  - How people with no agent get summaries: the developer's agent writes the plain summary into the PR description, in English for now (4b). The web app reads it from GitHub when it shows the page and stores nothing (2026-10-04, to try).

---

## 5. Phase 1: Onboarding (with the first round of control), tooling catalog, proof loop, environment requirements

**Goal.** Onboarding is done when **the developer can confidently start calling agents on the project.** In practice, a fresh agent session can find its way, knows which tools exist, knows what's critical and who decides it, and attaches proof to every change.

**What exists today.** The `.map/` format, `map validate`, `map whoowns`, and `map pack checkout`, which prints raw JSON rather than the compact pack the site shows. Onboarding is a 4-file `seed.sh`. There's no generation skill, no tooling catalog anyone reads (`.map/tooling/caps.yaml` is unread), no critical marks, and no proof loop.

### 5a. Map: code first, map as heuristics

**The code is the documentation.** The map doesn't describe how things work. It adds only what makes the code fast to search:

- **Flows:** what a user can do, in plain language. The home screen shows flows first. Each flow lists the features it contains, in user words. AppMap's own map has six core flows: Onboarding, Send work to agents, Answer decisions, Review and merge, Control, Understand the product.
- **Features:** the pieces a flow is made of. Each has a plain `reach` ("Trainer app, open a client, then Programs") and pointers to where it starts in the code.
- **Zones:** areas of the code, with path pointers and what depends on what. Zones and surfaces are one click deeper than the flow view.

What the onboarding skill does:

1. **Draft.** It reads the repo and drafts flows, features and zones with pointers.
2. **Validate.** It checks that every pointer resolves, every feature belongs to one flow, and that features are either present in the code or deprecated (being phased out, and hidden). Validate also checks for drift: a feature whose files no longer exist is an error. Code that no feature points to is shown as "not mapped yet," which is a normal gap and not an error.
3. **Checked versus guessed.** It lists what it verified in code and what it assumed (an idea from a kloss_xyz post). Guesses about the map's structure (is this one feature or two, where does X start, which flow does this feature belong to) become a short list of questions the developer answers or snoozes in the session.
4. **First round of control** (5b).
5. **Config block.** It adds a short marked block to `AGENTS.md` or `CLAUDE.md` that points agents to the map, the critical marks, the tooling catalog and the proof loop. It never commits or pushes.

Onboarding asks no business-rule questions up front. Those are captured when they come up during work (section 6c).

**Owners** are people, not GitHub handles, and never come from CODEOWNERS. A missing owner is a normal, visible state, not an error.

**Compact pack.** For one feature, a short readable slice: which flow it belongs to, reach, entry points, zones, whether it's critical and who decides, which always-ask items apply, applicable tools, how to produce proof for it, and any recorded decisions ("no decision recorded" if none). It's readable with nothing installed. `map pack <feature>` prints it compactly, with JSON as an option.

### 5b. First round of control (part of onboarding)

Before agents start, the stakeholder's first calls are recorded:

- **Critical marks.** Which parts or zones are critical. The agent proposes candidates from the code (payments, auth, user data) as guesses. The stakeholder confirms or changes them.
- **Delegation.** For each critical area: the stakeholder decides, the developer decides, or off limits (agents don't change it). Everything not critical is decided by the developer.
- **Always-ask floor.** Three defaults are always on: contradicting a recorded decision, touching money, and deleting or exposing user data. The stakeholder can add their own items (a made-up example: "anything that changes what members see on their workout screen").

In Phase 1 the stakeholder doesn't have the web app yet. The developer walks through the agent's proposal with them and records their answers, each attributed to the stakeholder ("critical: marked by Agos on 2026-10-05, recorded by Antonio"). In Phase 2 the stakeholder views and changes these in the web app herself, including un-marking an area she kept, which hands it back to the developer.

**Enforcement in Phase 1** (Antonio's decision, 2026-10-04).
- Agents read the marks, delegation and floor before acting. They refuse off-limits areas.
- **A critical decision** is one that contradicts a recorded decision, touches money, deletes or exposes user data, touches a critical area, or hits one of the stakeholder's always-ask items.
- **Three cases:**

| Case | During work | Before merge |
|---|---|---|
| **The change touches nothing critical** | The agent works until the PR is ready. | The developer reviews and merges. |
| **Critical, ticket not `important`** | The agent doesn't stop. It makes its best call, keeps going, and records each call as a blocking proposal (6c). Non-critical calls become auto-accepted entries in the decision log. Aim for at most one or two blocking proposals per PR. | The person who decides that area commits or refuses each blocking proposal. Auto-accepted entries are recorded but do not block the merge. Then the developer merges. |
| **Critical, ticket `important`** | The agent works in involved mode (#43): it writes a plan and waits for the OK. It stops and asks before each critical decision, and continues when the person decides. | The developer merges. |

- **No open blocking proposal reaches main.** A CI check fails the PR while any decision on its branch has a blocking proposal and no answer. Auto-accepted entries do not block. The check reads the decision files, so it doesn't depend on the agent marking its own work.
- **A human always merges.** No auto-merge.
- **The stakeholder decides her areas.** In areas the stakeholder kept, and on always-ask cases, she answers the blocking proposals. In Phase 1 the developer gets her call and records it as hers. The stakeholder is never blocking during work.
- **Where `important` comes from.** The developer marks a ticket `important` on the Tickets page, or with a label in the tracker. AppMap puts the flag in the prompt it gives the agent.
- **This changes the control hook.** Today ASK stops the agent (`map check` and AGENTS.md). In case 2, ASK records proposals and the agent keeps going. Only case 3 still stops (migration in section 14).

### 5c. Basic tooling catalog

The catalog lists what agents and the developer can connect to: databases, test environments, deploys, review tools and screenshot tools. Each entry has a name, what it reaches, its mode (read, write), who may use it (agents, or the developer only), how an agent uses it, and whether it's granted or missing.

- **Names only, never secret values.** Environment variables are recorded by name. Validation fails on anything that looks like a credential.
- Onboarding drafts entries from what it finds in code (env var names, SDKs, MCP configs, CI files) and marks them missing until granted. The missing list doubles as the day-one access checklist.
- Agents read the catalog and respect who may use each entry. In Phase 1 the catalog lives in the repo and the CLI. Controlling it from the app comes in Phase 3.

### 5d. Proof loop

Every change an agent finishes carries a proof bundle:

- **Tests:** which ran, and whether they passed.
- **Preview:** a link to the change running somewhere, where the project has a test or preview environment.
- **Screenshots:** before and after, for user-visible changes.
- **Summary:** a few plain sentences on what changed, which part and zone, whether it's critical, and anything the agent couldn't verify.

The bundle is written for a human who doesn't read code. Missing proof is stated plainly ("no preview: no test environment in the catalog"), never silently skipped. Each approval records who approved it and which proof it was based on.

### 5e. Environment requirements

**Goal.** The repo owner declares what a working setup needs. Any developer or agent can see the list and get each item working, without asking anyone.

**What a requirement is.** One entry for each thing a working setup needs:
- **Env variable.** Name, description, required or optional, which environments use it (local, preview, production), where to get it (for example "Stripe dashboard, test keys"), and whether it's a secret.
- **Database.** Name, engine and version, and how to create a local copy (a seed, a migration command, or a copy of production where that's allowed).
- **Local CLI.** Name, minimum version, install command and check command (for example `node --version`).
- **Dependency or service.** Anything else: Docker, a queue, an external API, a test account.

Each entry has an owner (who to ask) and a link to its tooling catalog entry (5c), if there is one. Requirements live in the repo, in the map, next to the tooling catalog. They're readable with nothing installed.

**Secrets stay secret.**
- The map stores names and descriptions only. Never values, examples of values, or partial values.
- `map validate` fails on anything that looks like a credential, as in 5c.
- The web app never asks for, shows or sends a secret value.

**Control page.**
- It lists every requirement, grouped by type, with required items first.
- Each item has a **Prompt** button that copies an exact prompt for the developer's agent:
  - **Check:** "Check if `<item>` is set up on this machine. Use `<check command>`. Report present, missing, or wrong version. Never print a secret value."
  - **Set up:** "Set up `<item>` on this machine. Follow `<how to get it>`. For a secret, ask me to paste the value into `.env.local` myself. Do not read it back, print it, or commit it."
- A **Check all** button copies one prompt that checks every item and returns a short report (present, missing, wrong version) with no values.
- The web app can't see the developer's machine, so by itself it shows no "present or missing" status. With the companion (5k), the page shows the result of the last local check, with the machine and the time, and never a value.

**Later in Phase 1b (build step 4): import names automatically**, so names aren't typed by hand:
- **GitHub Actions secrets and variables, first.** The GitHub API returns secret names only. Import the names and mark them "CI".
- **Later, if needed: Vercel and Railway.** Same rule: names only, never ask for decrypted values, drop any value the API returns.
- Imported names appear as drafts. The owner adds descriptions and confirms them. A name a provider has that the map doesn't, or one the map has that no provider has, shows as drift.
- If a provider API returns a value, AppMap drops it in memory. It never writes, logs or sends it. Imported names are stored in the database (4d).

### 5f. Environments

**Goal.** AppMap knows each project's environments so developers and agents can find where to test and what to check before release.

**What an environment is.** Each project has:
- **Production:** the live environment users see.
- **Staging:** where changes are checked before a release.
- **Per-PR previews:** a preview environment created for each open PR, where that exists.

**What is stored.** Environments are declared in the repo by name and URL pattern only. For example, for AppMap on Railway:
- Production: `web-appmap.up.railway.app`
- Staging: `web-appmap-staging.up.railway.app`
- Preview pattern: `web-appmap-pr-{N}.up.railway.app` (where `{N}` is the PR number)

**Never secret values.** Only names and URL patterns. No credentials, API keys or connection strings.

**Shown in the app.**
- **Tickets page:** each ticket shows an "Open preview" button when a PR exists and the preview URL can be built from the pattern.
- **PR page:** an "Open preview" button next to the PR link.
- **Before release:** staging appears as the place to check before merging to production.

**Ticket stages.** Each ticket shows where it is as it moves: opened, building, PR ready, preview, merged, live. These stages are derived from GitHub (branch exists, PR open, preview deploy detected, merge, production deploy detected), never stored as map status.

**How preview and live are detected.** For Railway, preview exists when the PR is open and the deploy service reports a preview for that PR. Live means merged to the production branch and the production deploy succeeded. How other providers are detected is architect's call (section 14).

Environments fit with the tooling catalog (5c) and environment requirements (5e). The catalog lists what agents can connect to; requirements say what a working setup needs; environments say where the app runs.

### 5g. Grooming

**Goal.** A grooming step before tickets go to agents helps write and scope tickets, so the work is clear and the ticket is neither too big nor touching a critical area without warning.

**What grooming produces.** For each ticket:
- **Goal:** what done looks like, in one sentence.
- **Map parts:** which flows, features and zones it touches.
- **Importance:** whether it needs the `important` flag (for example, because it touches a critical area or could break something users depend on).
- **Warnings:** when the ticket is too big (suggest splitting into two or three smaller tickets, each with its own goal), or when it touches a critical area (expect blocking decisions, or consider marking the ticket `important` so the agent stops and asks).

**How it works.**
- **Grooming prompt.** AppMap provides a grooming prompt the developer can hand to their own agent. The prompt reads the ticket text, the map (flows, features, zones, critical marks), and outputs the grooming result.
- **Refine before handoff.** The developer can edit the grooming result or ask their agent to tighten the goal before the ticket goes to the builder agent.
- **Nothing stored in AppMap.** Groomed tickets stay in the client's tracker (GitHub issues today). AppMap writes nothing to its own database except ticket IDs when the developer picks them.

**Ticket stages.** Once groomed, each ticket shows what to expect as it moves: opened, building, PR ready, preview, merged, live. These stages are derived from GitHub (branch, PR, preview deploy, merge, production deploy), never stored as map status (5f).

**Grooming is optional.** A developer can skip grooming and hand a ticket straight to their agent. Grooming helps, but isn't required.

Grooming fits with the existing Tickets page and the prompt templates (5i2). The grooming prompt is one of the templates AppMap generates.

### Acceptance criteria

1. A developer pastes one prompt into Claude Code or another supported agent and gets a first map of flows, features and zones, with no AppMap CLI installed.
2. Every pointer resolves, every feature belongs to one flow, every feature that's present has a `reach`, and features are marked either present or deprecated (hidden).
3. The skill produces a checked-versus-guessed list. Onboarding questions cover only the map's structure, and none asks something a two-minute code search answers.
4. Critical marks, delegation and the always-ask list (three defaults plus the stakeholder's own items) are recorded, each with who made the call and when.
5. Agents refuse off-limits areas. They stop during work only on `important` tickets. Otherwise every critical decision is recorded as a blocking proposal, and non-critical calls become auto-accepted entries. A CI check blocks the merge until each blocking proposal has an answer from the person who decides that area. Auto-accepted entries do not block. In areas the stakeholder kept and on always-ask cases, that's the stakeholder. Aim for at most one or two blocking proposals per PR.
6. A human merges every PR. Nothing auto-merges.
7. The tooling catalog lists every database, environment, deploy, review and screenshot tool found in code, by name only, each granted or missing, with who may use it. Validation fails on any credential-like value.
8. `map pack <feature>` returns the compact pack, including which flow it belongs to, criticality, delegation, always-ask items, tools and proof steps.
9. Every finished change carries tests, a preview (or why there's none), screenshots for visible changes (or why there are none), and a plain summary. Every approval records who approved it.
10. An agent never writes a reason for a behavior without a person behind it.
11. The owner can declare env variables, databases, CLIs and other dependencies, each with a description, an owner, and required or optional. The Control page lists them, and every item has Check and Set up prompts. Check all exists.
12. No secret value is stored in the map or shown in the web app. Validate fails on credential-like values.
13. Environments are declared by name and URL pattern only (production, staging, preview pattern). Tickets and PRs show "Open preview" when a preview exists. Ticket stages (opened, building, PR ready, preview, merged, live) are derived from GitHub, not stored.
14. A grooming prompt helps scope tickets: goal, map parts touched, importance, and warnings for too-big tickets or critical areas. Groomed tickets stay in the client's tracker.
15. Someone who has never seen the code can say what the app does from the map's home screen (the flow view) in a couple of minutes.

### Exit test (AppMap): Antonio can confidently start calling agents

Phase 1 passes when all five parts pass.

**A. First round of control is in place.** AppMap's critical marks, delegation and always-ask items are recorded, each with who and when (Antonio recorded them on 2026-10-03). A fresh agent session asked to change something in a kept area doesn't stop. It records its call as a critical proposal, and the PR can't merge until the decider answers it. The same happens for a change that hits an always-ask case. Asked to touch an off-limits area, it refuses. On a ticket marked `important`, the agent writes a plan, waits for the OK, and stops and asks before a critical decision.

**B. The small change.** In a fresh session, Antonio asks for a small, non-critical change in plain product terms, without saying where anything lives. A made-up example: "show when each decision was answered on the Decisions page." Pass when:
- the agent finds the right part and code from the map, with no paths from Antonio,
- it uses tools from the catalog without being told which,
- it attaches a complete proof bundle, and
- it records no critical proposal, and Antonio judges the change correct from the proof, before reading the diff. He merges it.

**C. The why test, in its Phase 1 form.** It runs on the map onboarding produced, to check that the map is usable and that agents stay honest:
1. **Missing decision.** Antonio asks why AppMap does something that no recorded decision explains. The agent confirms the behavior from code, says no recorded decision explains it, asks bug or intentional, and never invents a reason.
2. **Recorded decision.** The answer is written as a minimal decision entry (what, why or "confirmed by," who, when). A new session answers from it without asking again.
3. **Discovery.** The agent proposes up to five behaviors that look intentional but have no decision, as questions.

**D. A working setup from the list.** A fresh agent session on a clean machine runs Check all, then Set up on the missing items, and AppMap (CLI and web) runs locally. Antonio pastes only the secret values.

**E. Antonio's call.** Antonio says he'd call agents on AppMap for real work through AppMap. That's the definition of done, so it's part of the test.

The why test sits here, not as a gate before everything. It checks Phase 1's real output: can an agent navigate and stay honest on a generated map? And Phase 2's decision capture builds on the minimal entry it proves. The v1 contradiction test moves to Phase 2.

### Out of scope in Phase 1

The stakeholder web app (Phase 2). Upfront business-rule questions. Controlling tools from the app. Write access to production data. Tracker integrations. Importing names from GitHub Actions and local checks (Phase 1b). A tested install for every agent tool (the plugin for Claude Code comes in Phase 1b, 5k). Nothing in Phase 1 needs the database or the plugin.

---

## 5 (continued). Phase 1b: data, sync, notifications, measurement, plugin, local companion

**Goal.** AppMap gets a memory and a way to reach people and agents, before the stakeholder web app. Antonio dogfoods all of it as the product person on AppMap. The build order is in 4c.

**Why before Phase 2.** Phase 2 needs to know what changed on every branch, to tell people when something needs them, and to sign in people who aren't on GitHub. Git alone can't do that (Antonio's decision, 2026-10-04).

**What exists today.** Mission Control has Map, Decisions, Control, Tickets, Pulse and a branch picker. It reads git through a GitHub App, keeps no data of its own, and caches GitHub calls. The CLI has a control hook for Claude Code. There's no database, no sync and no notifications.

### 5h. Measurement: gather data on how we work

**What it's for.** Gather data to learn how agents and the developer work together, for example whether too many agents at once slow Antonio down. It's for learning. It has no goal to reach and no pass condition (Antonio's decision, 2026-10-04).

**What to measure.**
- **Agents in parallel.** How many agent sessions run at the same time, per hour and per day.
- **Throughput.** Tickets merged per day.
- **Ticket to merge.** The clock starts when Antonio picks the ticket: when he copies the prompt in AppMap (#43), stored as an event. The first commit on the ticket's branch marks when the agent started. Split into waiting to start, agent working, waiting for Antonio, and Antonio reviewing. PR open to merge is shown too.
- **Waiting on you.** The queue in front of Antonio: finished work waiting for his review or decision, and how old the oldest item is. If it grows with more agents, he's the bottleneck.
- **Step-ins.** How often he must step in before the agent finishes: answer a question, approve a permission, fix a direction, restart. Per ticket.
- **Rework.** PRs sent back after review, refused decisions, reverts after merge, and CI failing after "done".
- **First-pass rate.** The share of PRs approved with no changes requested.
- **Usage breakdown.** Tokens and agent time per ticket, and cost per merged change. Token counts are collected by default (counts only, never prompts or code). Break usage down by model (Claude, GPT, Grok, others) and by harness. The by-harness breakdown starts with Claude Code (5k). Codex, Cursor and Grok are added later, with their plugin. Track time spent including the developer's own time: step-ins, review, and work outside agent sessions. Track what kind of work each tool is used for: ticket type, or a simple category (feature, bug, refactor). The plugin also counts Claude Code use outside AppMap tickets. Until other harnesses have the plugin, their usage comes from the per-PR usage summary only, so their work with no PR is not counted.

**Where the data comes from.**
- **GitHub webhooks** (5i): PRs, commits, reviews, checks, reverts, comments.
- **The harnesses**, through the plugin's hooks (5k): session start and stop, permission requests, control-hook asks, and tokens and agent time where the agent tool gives them. Where the companion runs (5l), events go through it.
- **AppMap itself:** ticket picks (copy prompt) and the one-click "I stepped in" for step-ins no hook sees.
- Events carry counts and times only. Never prompts, code, file contents or secret values.
- When a PR is ready, the agent writes a short usage summary into the PR description (not the repo): sessions with start and end times, tokens, agent time, step-ins. Metrics from PRs can be rebuilt from GitHub (4d). Without the plugin, this summary is the only usage source.
- Usage data is part of this section now, not Phase 3. The factory dashboard idea (#33) becomes this section.

**How Mission Control shows it.**
- **Live strip, at the top, first.** Work waiting for you now and the oldest item waiting, from GitHub data only, so it ships before the plugin (build step 1). Agents running now is added when the plugin sends it.
- **Agents in parallel chart.** Agents in parallel against tickets merged per day, and against waiting time. It shows the data. It doesn't compute a "best number of agents".
- **Weekly view.** Throughput, ticket to merge, step-ins per ticket, rework, first-pass rate and cost per merged change, with a trend over time (#41).
- **By kind of run.** Single-ticket against multi-ticket runs (#43), and `important` tickets against normal ones.

**Rules.**
- No numbers until there's enough data (for example two weeks). Before that, show "collecting data".
- Measure the work, not the person. No score and no ranking.
- No targets. The numbers are for the developer to choose how to work (section 12).
- No new tracking chores for Antonio.
- The same track record feeds the trust ramp (8c).

### 5i. Database and GitHub sync

- **Postgres on Railway** for derived and operational state only (4d).
- **GitHub sync.** The GitHub App receives webhooks for PRs, pushes, checks, reviews and issues. AppMap attaches each PR and commit to the parts and zones it touched. Changes made outside the proof loop appear in "what changed", marked "no proof attached." Git is evidence, not the source of decisions.
- **In flight.** A feature is in flight when an open PR touches its zones. This is derived from the sync and never stored as a work status.
- **One decisions inbox across branches.** Blocking proposals from every open branch appear in one list, each linked to its branch and PR. Nobody has to open a branch to find them. Auto-accepted entries are recorded in the decision log but do not appear in the inbox. When the branch merges or closes, the blocking proposal resolves. The branch view (#37) still shows each branch's own map.
- **Rebuild.** A command deletes the database and rebuilds it from git and GitHub.
- A repo without sync still gets everything that works from plain files.

### 5j. Notifications and the product-person loop

- **In the app dashboard only, for now** (Antonio's decision, 2026-10-04). No email, no Slack. Other channels are parked (section 9).
- **Needs you.** When a decision or an approval waits on a person, it appears at the top of their dashboard, with a count, as a decision card. When a stakeholder answers a decision in AppMap, the answer appears in the developer's dashboard inbox as an item like "Agos answered D-43-1, send to your agent", with a one-click hand-off of the after-review prompt.
- **What changed.** The PR summaries merged since their last visit, grouped by feature. Each PR carries its own summary, written by the agent that did the work and checked in review. Nothing is generated when the page opens, and there is no weekly summary. A change pushed outside the proof loop shows its commit messages, marked "no proof attached, no summary."
- Dogfood first on Antonio, as the product person. The stakeholder gets the same in Phase 2.

### 5k. Plugin and MCP layer (optional)

- **One AppMap plugin, for Claude Code first.** Codex and Cursor wait until we see how it works (Antonio's decision, 2026-10-04).
- **It carries:**
  - the onboarding and work skills;
  - the control hook (Claude Code has it today);
  - a small AppMap MCP server: get the pack for a feature, list decisions waiting, propose a decision, check files against control, get control for a path, and get the proof template. It writes proposals only, as today;
  - the usage events for 5h.
- Where an agent tool can show a small UI from MCP, the plugin shows the decision card (6c) there.
- Distribution: a private plugin marketplace.
- **Optional, always.** Plain files stay the source of truth and stay enough. An agent with no plugin, in any tool that reads `AGENTS.md`, works from `.map/` and the config block. No acceptance criterion of Phase 1 needs the plugin.
- The plugin doesn't start, schedule or run agents (section 12).

### 5i2. Per-project agent workflows and prompt templates

Each project defines its own agent rules and prompt templates. They replace the hard-coded "Done means" from the prompt templates and enable batch build, refine steps, and learning from outcomes.

**What workflows and templates define.**
- **Done means.** What the agent must finish before the work is ready.
- **How to open a PR.** What to include in the PR description.
- **After-steps.** Steps the agent runs after the main work is done, as part of the same session. Example after-steps: a vercel-best-practices pass, then a cleanup pass. After-steps run inside the developer's own agent session, so they don't conflict with section 12: no orchestration, no scheduler, nothing runs on its own.
- **Verification.** How to verify the change works.
- **Tests.** Which tests to add for new behavior.

**Prompt templates.**
- **Single ticket:** the prompt for one ticket.
- **Batch build:** the prompt for several related tickets, built together on one branch with one PR. Commits are grouped by ticket (Option A from the batch build spec), so a ticket can be removed by dropping its commit group. Each merged ticket gets "Closes #N" in the PR description. Decisions follow the "fewer decisions" rule (5b): most calls become auto-accepted entries, critical ones become blocking proposals. Aim for at most one or two blocking proposals per PR. If an agent hits more, that signals the batch is too big or unclear, and the PR should say so.
- **Involved mode:** the prompt for `important` tickets, where the agent stops and asks before critical decisions.
- **After review:** the prompt that takes review feedback and applies it to the branch.
- **Grooming:** the prompt that scopes a ticket before handing it to the builder (5g).

**Refine before handoff.** Before the developer presses Enter, they can edit the prompt or ask their agent to tighten it. This applies to all templates.

**Learning from outcomes.** AppMap learns from data it already has (5j): rework (PRs sent back, refused decisions, reverts), step-ins, first-pass rate, and blocking decisions per PR. For example, heavy rework on a PR marks its prompt as weak, and AppMap suggests a change to the template. A human accepts the change.

**Where they live.** Prompt templates live in the repo, as part of the per-project workflow. They are versioned with the code, never stored in Postgres. How outcomes are tied to templates is architect's call (section 14).

**How they're built and shipped.** Workflows are built interactively in Antonio's skill library project and shipped as skills through the AppMap plugin (5k). Plain files in the repo still work without the plugin.

**Dogfood.** AppMap defines its own workflow and templates first, and Antonio tests them on his own work. Bloc gets them later, when tested (section 4).

**Batch build replaces stacked PRs.** Antonio's decision (2026-10-07): the stacked-PR approach (one PR per ticket) proved hard to manage. The new rule is one branch and one PR for multi-ticket work, with commits grouped by ticket (Option A). This reverses the 2026-10-05 decision to drop batch build.

### 5l. Local companion: `map connect`

Product requirements only. Architect is designing it (section 14).

**What it's for.**
- **Hand to an agent.** Today the web app hands work to an agent with a deep link or a copied prompt, and the page never sees the result. With the companion, a person clicks (for example "Hand to an agent") and AppMap puts the prompt into the developer's own agent tool, with the work attached: a ticket prompt, open questions to decide, map edits, a tool to grant, an environment item to set up. The developer presses Enter to run it. The page shows the result (Antonio's decision, 2026-10-04).
- **Local checks for the environment requirements** (5e): env names present, CLIs installed at the right version, databases reachable. It reports present, missing or wrong version, never values.
- **Usage events.** It passes the plugin's usage events to AppMap (5h).

**Rules.**
- Optional. Without it, the page falls back to deep links and Copy prompt.
- One command in the repo starts it. The developer pairs it once and confirms in the terminal. It accepts only AppMap.
- The web app still never writes to the repo. The local agent does, under the developer's control and the control hook.
- It puts the prompt into the agent only when a person clicks. The developer presses Enter to run it. No automatic triggers, no schedule, no queue of its own (section 12).

### Acceptance criteria (Phase 1b)

1. Postgres runs on Railway and holds no text derived from the client's code. After a full delete and rebuild from git and GitHub, the inbox, "what changed", the in-flight list and the metrics from PRs are the same.
2. Every merged PR in a synced repo appears under the parts and zones it touched. Ones without proof are marked.
3. Proposed blocking decisions from every open branch appear in one inbox, without opening a branch. Auto-accepted entries are recorded but do not appear in the inbox.
4. When a blocking decision waits on a person, it appears in their dashboard. "What changed" shows every change since their last visit. Nothing is sent by email or Slack.
5. Every decision shown to a person is a decision card (6c).
6. The plugin installs in Claude Code. An agent without it still passes the Phase 1 tests.
7. Mission Control shows agents in parallel, throughput, ticket to merge (split), waiting on you, step-ins, rework, first-pass rate and usage, from real AppMap data, with usage from at least one agent tool. Usage from Claude Code is broken down by model and by kind of work, and includes the developer's own time.
8. With the companion, a click on "Hand to an agent" puts the prompt into the developer's agent tool (the developer presses Enter to run it), and Check all runs locally and shows its result on the Control page with no values.
9. Names import from GitHub Actions, with drift shown.
10. No secret value appears in the database, events or logs.
11. AppMap defines its own agent workflow and prompt templates: single ticket, batch build, involved mode, after review, and grooming. Templates live in the repo and are versioned with the code. AppMap's prompts point to the project's templates.
12. The batch build prompt builds several tickets on one branch with one PR, commits grouped by ticket. Each merged ticket gets "Closes #N". Dropping a ticket removes its commit group.
13. Prompt templates support a refine step before handoff. AppMap can suggest template changes based on outcomes (rework, step-ins, first-pass rate, blocking decisions per PR), and a human accepts the change.

### Exit test (AppMap): Antonio as the product person

1. **What changed.** His dashboard tells Antonio, in plain words, what changed on AppMap since his last visit, including a change he pushed outside the proof loop, marked "no proof attached."
2. **Needs you.** A decision an agent proposed on a branch shows in his dashboard inbox, as a decision card. He decides it in the app without opening the branch, and the answer ends up in git with his name.
3. **Data is collected.** After two weeks of normal work with several agents, the measurement page shows real data from AppMap. What it shows is not part of the test.
4. **Rebuild drill.** The database is deleted and rebuilt. Nothing he decided is lost, and the metrics from PRs match.

### Out of scope in Phase 1b

The stakeholder web app and sign-in for people not on GitHub (Phase 2). The risk list and trust ramp (Phase 3). Email, Slack or other notification channels. Scheduling or automatic triggering of agents. A native desktop app.

---

## 6. Phase 2: Stakeholder web app, approvals, decision capture

**Goal.** The stakeholder oversees the app directly, in a web app, with no agent. She sees her decisions, every zone and part, who controls each one and which are critical, her always-ask items, and what changed. She takes zones back or hands them off herself. She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items, from their proof, and the developer merges those PRs once both she and the developer have approved. Questions that come up mid-task become recorded decisions.

The full product requirement for the stakeholder is in section 7. This section covers how the rest of Phase 2 fits around it.

**What exists today.** A read-only web view for people who can read the repo on GitHub. No approvals and no question flow. Phase 1b adds the database, the cross-branch inbox, notifications and decision cards, first for Antonio.

### 6a. Inbox

Part of the stakeholder's overseer view (section 7). It has two parts:

- **Needs you:** PRs in zones she kept, and always-ask cases, waiting for her decision approval, each with its proof and plain summary (in her language). Blocking decision proposals only she can answer, from every open branch (5i), each shown as a decision card (6c). Auto-accepted entries do not appear in the inbox.
- **What changed:** changes finished since her last visit, each with its plain summary, the part it touched, and who approved it (her, or the developer).

Only items she kept or added reach "needs you." Everything the developer approved shows under "what changed," so she's informed but never blocking. With GitHub sync (5i), "what changed" covers every change. Changes made outside the proof loop are marked "no proof attached."

She sees what needs her at the top of her dashboard (5j). There are no emails for now.

### 6b. Approvals

The full model is in section 7. In short:

**Approval and merge model (Antonio's decision, 2026-10-02).**
- **Two approvals** are needed for a PR that touches a zone the stakeholder kept, or that hits one of her always-ask items:
  - **The developer approves the code:** tests pass, proof is attached, and nothing is broken.
  - **The stakeholder approves the decision** in AppMap, in her language, based on the proof and a plain summary (in her language).
- **The developer merges the PR once both approvals are in.**
- **All other PRs** need only the developer's review and merge. Their proposals, if any, are answered by the developer. No PR auto-merges (5b).
- **Mixed PRs.** If a PR mixes technical and decision changes, it still goes to her. The developer has already approved the technical part, so she sees only the decision.
- **No GitHub for her.** The stakeholder never uses GitHub and needs no GitHub account. GitHub is the record of who approved what and when.
- **Rejections.** A rejection carries a plain-language reason in her words. It goes back to the developer's agents, and the PR doesn't merge.
- **Decision cards.** Where the decision had options, she sees them as a decision card (6c).

> **TBD (architect; technical decision): how her approval gets recorded on the PR and how the merge is triggered without her having a GitHub account.** One possible approach is for AppMap to post "approved by Agos in AppMap" on the PR under its own identity. Another is a GitHub check run that branch protection requires. This is architect's call, not product's. Product's requirements: GitHub shows who approved and when, she never touches GitHub, the PR can't merge before both approvals are in, and the database is never the only record of her approval (4d).

Every approval and rejection records who made it and when.

### 6c. Decision capture during work

When an agent hits a question mid-task that the code can't answer ("should archived clients still show in search?"), it doesn't stop, unless the ticket is `important` (5b). It makes its best call, keeps going, and records the call. Most calls become **auto-accepted entries** in the decision log: they record who (the agent and model), when, the ticket, and the call, but do not block the merge. Only **critical cases** become **blocking proposals** that must be answered before merge:

- Contradicts a recorded decision
- Touches money
- Deletes or exposes user data
- Touches a critical area
- Changes product direction
- Hits one of the stakeholder's always-ask items

**Aim for at most one or two blocking proposals per PR.** If an agent hits more, that's a sign the ticket is too big or unclear, and the PR should say so.

Before merge, blocking proposals go to whoever decides that area: the developer, or the stakeholder in her inbox. On an `important` ticket, the agent asks in the session instead. The answer becomes a decision entry with what, why (or "confirmed by"), who, when, and scope (global, part, or zone). v1's rules carry over: agents never invent a reason, "intentional" without a reason is recorded as a confirmation, and only the global owner (the stakeholder on Bloc and on client projects) confirms app-wide decisions. Later agents read the decision before touching that area.

**Auto-accepted entries** can be overturned later like any decision. They keep the same shape (who, when, the ticket, the call), but are marked as auto-accepted rather than confirmed by a person. The developer or stakeholder can review them in the decision log and reverse them if needed.

**How an answer reaches the branch** (Antonio's decision, 2026-10-04). The person answers in AppMap. AppMap posts the answer on the PR as a review comment under its own identity, so GitHub holds the record at once. The agent only writes the answer into the decision file once the developer sends it the "after review" prompt (#43) and presses Enter, because AppMap doesn't start agents on its own (section 12). Until then the CI check stays red. The answer shows in the developer's dashboard inbox as an item like "Agos answered D-43-1, send to your agent", with a one-click hand-off of the after-review prompt. Only the agent writes to its branch, and the web app never writes to the repo. A refusal goes back the same way and tells the agent what to change.

**Decision ids** (Antonio's decision, 2026-10-04). A decision raised during a ticket is named `D-{ticket}-{n}`, for example `D-43-1` for a GitHub issue or `D-ENG-123-1` for a tracker key. Two branches can't make the same id. The entry also has `raised_in`: the URL of the ticket that raised it. A decision with no ticket (onboarding, or recorded by hand) keeps the plain `D-n`. Existing ids don't change. `uid` stays the identity that `supersedes` points to. `follow_up` stays as it is: the ticket for the code change that comes after an answer.

**Contradictions.** A behavior that contradicts a recorded decision becomes a question ("bug, or outdated decision?"), and the agent never picks a side.

**Decision cards.** Every decision question shown to a person shows its options side by side. For each option:
- **Gain:** what you get.
- **Cost:** what you give up.
- **When to pick it:** the situation where this option is right.
- **Example:** what it looks like in this app, in plain words.
- **Cost to reverse:** easy, some work, or hard, with one line on why.

The agent's recommendation is marked, with its reason. A made-up example, "Should archived clients still show in search?":
- **Hide them.** Gain: a shorter, cleaner search. Cost: a coach can't quickly find an old client's history. Pick it when archived clients rarely come back. Example: a coach searches "Lucía" and sees only active clients. Cost to reverse: easy, it's a filter.
- **Show them, marked "archived".** Gain: history is one search away. Cost: longer results. Pick it when clients often come back after a break. Example: the coach sees "Lucía (archived)" at the bottom. Cost to reverse: easy.

**Agents record decisions in this shape.** When an agent proposes a decision, its entry in the decisions log has the question, the options with these five fields, its recommendation, and the scope. The answer records which option was picked, by whom and when. Refused options are recorded as refused, with the reason, so agents don't propose them again. The Phase 1 minimal entry (what, why or "confirmed by", who, when) stays valid. Options are added when there were options. Agents still never write the reason for a behavior on their own: the card's tradeoffs explain the options, and only the person's answer becomes the decision. Auto-accepted entries are minimal entries marked as auto-accepted.

**Scoring.** The v1 scoring skill (local, 0-to-1 against a rubric) becomes an optional helper for flagging changes in parts nobody marked. It isn't the main routing rule. Marks, delegation and the always-ask list are clearer to a non-technical stakeholder than a score.

### Acceptance criteria (in addition to section 7's)

1. A PR that touches a zone the stakeholder kept, or hits one of her always-ask items, is merged by the developer only once it has both the developer's code approval and her decision approval. Off-limits changes are refused with a reason.
2. Every other PR merges with the developer's review alone. It never waits on the stakeholder, and it appears under "what changed" with the developer's name.
3. GitHub shows who approved each PR and when, including the stakeholder's approval, and she needs no GitHub account.
4. A mid-task question the code can't answer becomes an auto-accepted entry or a blocking proposal, depending on whether it's critical. Blocking proposals reach the right person before merge. Auto-accepted entries are recorded but do not block. Their answer becomes a decision entry that later sessions use without asking again.
5. Contradiction test (from v1): a decision edited to contradict the code is flagged as bug or outdated, and the agent doesn't pick a side.
6. Every decision question shown to a person is a decision card: each option with gain, cost, when to pick it, an example and cost to reverse. Agent-proposed decisions are recorded in this shape.
7. When something needs the stakeholder, it appears at the top of her dashboard, in her language.
8. Most PRs have at most one or two blocking proposals. If an agent hits more, the PR notes that the ticket may be too big or unclear.

### Exit test (AppMap): the stakeholder, web app only

The stakeholder is a person who doesn't read code and has no agent (who, on AppMap, is open in section 13). Below, "she" is that person. She uses only the web app, with no agent and no help from Antonio during the test. Everything she sees is in English for now (4b). Translation comes after this test. Antonio and she judge each step together. Any time she has to ask what something means is a defect in the app.

1. **Oversee.** From the app alone, she can say which zones and parts AppMap has, which are critical, and who controls each one (her or Antonio).
2. **Her decisions.** She finds a decision she made earlier (for example, one from onboarding) and can say when she made it and what it covers (its scope).
3. **Take back and hand off.** She takes back a zone Antonio controls. The next agent change there can't merge until she approves its decision. She then hands a zone she kept to Antonio, and the next change there goes to him. Both changes show in the app with her name and the time.
4. **Always-ask.** She adds an always-ask item. The next agent change that hits it can't merge until she approves its decision.
5. **See what changed.** She can say what changed since her last visit and who approved each change.
6. **Approve or reject, two-approval merge.** Antonio's agents open a real PR that touches a zone she kept and also includes a technical change. Antonio approves the code. The PR does not merge. In AppMap, she sees only the decision part, reads the proof and plain summary, and approves or rejects it in a couple of minutes without asking what anything means. If she approves, Antonio merges it, and GitHub shows both approvals with who and when. She never opens GitHub.
7. **Rejection.** On a second PR, she rejects with a reason in her own words. The reason reaches Antonio's agents, and the PR doesn't merge.
8. **Developer-only PR.** A PR outside her zones and always-ask items merges with Antonio's review alone and shows under "what changed."
9. **See and decide.** An agent proposes a decision in a zone she kept. It shows at the top of her dashboard. She opens the decision card, picks an option from the tradeoffs without asking what anything means, and her answer ends up in git with her name.

Steps 1 to 9 must pass.

### Out of scope in Phase 2

Trust ramp (Phase 3). The risk list (Phase 3). Full map dashboard (Phase 3). Email and other notification channels (section 9). Slack (not built, section 12). Multi-tenant. Anything in section 7's out of scope.

---

## 7. The stakeholder with no agent: overseer of the app

**Requirement.** A stakeholder with no agent of her own works with the project only through the web app. On AppMap, the Phase 2 stakeholder is the reference user (section 4). Later, Agos on Bloc.

**Antonio's decision (2026-10-02).** The stakeholder is the **overseer of the app**. She watches over it the way a developer watches over the code, but from the app's side. She sees the decisions, the parts and zones, and who controls what, and she moves control between herself and the developer. Roadmap, tickets and epics stay in the client's own tracker. AppMap is not a tracker.

**Approving from proof is confirmed** (Antonio, 2026-10-02). She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items. The approval and merge model is below.

**Asking questions needs an agent** (Antonio's decision, 2026-10-04, closes A2). The web app doesn't answer questions about the app. A person who wants to ask uses their own agent, which reads the map and decisions like any agent. Agos has no agent, so she doesn't ask questions in Phase 2.

### Her web view (Antonio's decision)

- **Her decisions:** every decision she made, with when she made it and its scope (global, part or zone).
- **Zones and parts:** all of them, by plain name.
- **Control:** for each zone, who controls it (her or the developer) and whether it's critical.
- **Her always-ask items:** next to the three defaults, which she can see but not remove.
- **What changed:** plain summaries, the part touched, who approved it, and when.
- **Needs you:** what waits on her, at the top of her dashboard, in her language (5h).

### Approval and merge model

**Approval and merge model (Antonio's decision, 2026-10-02).**
- **Two approvals** are needed for a PR that touches a zone the stakeholder kept, or that hits one of her always-ask items:
  - **The developer approves the code:** tests pass, proof is attached, and nothing is broken.
  - **The stakeholder approves the decision** in AppMap, in her language, based on the proof and a plain summary (in her language).
- **The developer merges the PR once both approvals are in.**
- **All other PRs** need only the developer's review and merge. Their proposals, if any, are answered by the developer. No PR auto-merges (5b).
- **Mixed PRs.** If a PR mixes technical and decision changes, it still goes to her. The developer has already approved the technical part, so she sees only the decision.
- **No GitHub for her.** The stakeholder never uses GitHub and needs no GitHub account. GitHub is the record of who approved what and when.
- **Rejections.** A rejection carries a plain-language reason in her words. It goes back to the developer's agents, and the PR doesn't merge.

> **TBD (architect; technical decision): how her approval gets recorded on the PR and how the merge is triggered without her having a GitHub account.** One possible approach is for AppMap to post "approved by Agos in AppMap" on the PR under its own identity. This is architect's call, not product's. Product's requirements: GitHub shows who approved and when, she never touches GitHub, and the PR can't merge before both approvals are in.

**Taking back and handing off.** She can take a zone back, so she decides it, or hand a zone off to the developer. She can also mark a zone critical, un-mark it, and add always-ask items. Every one of these changes is recorded with her name and the time.

### Jobs to be done

1. **Oversee the app.** When I open the app, I want to see all its zones and parts, which are critical, and who controls each one, so I know where my app stands without reading code.
2. **Review my decisions.** When I wonder what I've decided, I want to see every decision I made, when, and what it covers, so I stay consistent and can change my mind on purpose.
3. **Take back or hand off control.** When I want to decide a zone myself, I want to take it back. When I don't need to anymore, I want to hand it to the developer. Either way, I want the change recorded, so it's always clear who decides what.
4. **Say what always needs me.** When I care about a kind of change, I want to add it to my always-ask list, so those changes can't merge without my yes.
5. **See what changed.** When I check in, I want a plain list of what changed and who approved it.
6. **Approve or reject from proof.** When a PR touches a zone I kept or one of my always-ask items, I want to judge only the decision in it, from screenshots, a preview and a plain summary in my language, and approve or reject it in plain words, without GitHub.

### What she gets for job 6

- **Approvals:** the decision part of the PR, with its proof and a plain summary in her language (the developer's agent writes the summary into the PR description, in English for now, 4b; the web app reads it from GitHub), as a decision card when there are options (6c). Approve, or reject with a reason in her own words. The technical part is already approved by the developer and isn't shown to her. A "needs you" list holds only these and any decision questions that are hers (section 6a).

### Acceptance criteria

1. Jobs 1 to 6 work in the web app, in her own language, for a person with no agent and no repo access.
2. Nothing she sees shows code, diffs or file paths, and nothing asks her to read them.
3. Her decisions list shows every decision she made, each with when and its scope, and nothing she didn't decide.
4. Every zone and part appears, each showing who controls it (her or the developer) and whether it's critical.
5. Her always-ask items appear with the three defaults. She can add items but can't remove the defaults.
6. Taking back, handing off, marking or un-marking critical, and adding an always-ask item take effect on the next agent change. Each is recorded with her name and the time and shows in the app.
7. "What changed" lists every change through the proof loop with its plain summary, part, approver and time.
8. A PR that touches a zone she kept, or one of her always-ask items, merges only after both the developer's code approval and her decision approval. Every other PR never waits on her.
9. She approves in AppMap, in her language, from the proof and a plain summary. For a mixed PR she sees only the decision part.
10. She never uses GitHub and needs no account. GitHub still records her approval or rejection, with who and when.
11. A rejection blocks the merge and sends her plain-language reason to the developer's agents.

### Out of scope for the stakeholder

- Editing code, reading diffs, or opening the repo.
- Running agents directly, choosing models, or managing tools (the developer controls tooling).
- Approving changes outside the areas she kept and the always-ask list. The developer handles those, and she sees them in "what changed."
- Removing the three default always-ask items.
- Merging or deploying. Her approval enables the merge; she never runs it.
- Using GitHub, or having a GitHub account.
- Approving the technical part of a PR. That's the developer's.
- Requesting changes, filing issues, or managing a roadmap, tickets or epics. Those stay in the client's own tracker.
- Email or Slack. For now she hears from AppMap in the app only.
- Asking questions about the app in the web app. People who want to ask use their own agent.

### Open questions for architect (stakeholder section)

1. **TBD (technical decision):** how her approval is recorded on the PR and how the merge is triggered without her GitHub account (see the approval and merge model above). One option is AppMap posting "approved by Agos in AppMap" under its own identity. Architect's call. Also how a mixed PR is split so she sees only the decision part.
2. Sign-in and access for a non-technical person, beyond the people who can read the repo on GitHub, while staying single-tenant. Users and sign-in are stored in the database (4d).
3. How take-backs, hand-offs, marks, un-marks and always-ask items reach agents in time for the next change, and how each is recorded with her name and the time.
4. How her decisions list is built: every decision she made, with when and scope.
5. How her view is given in her language from the English STE source (see section 14).

---

## 8. Phase 3: Dashboard, risk list, trust ramp

**Goal.** Everyone sees the full state of the app and where the risk is, and review shrinks where it's been earned. GitHub sync moved to Phase 1b (5i).

**What exists today.** A Mission Control home (counts, a surface grid) in merged appmap PR [#18](https://github.com/atralice/appmap/pull/18), approved on 2026-09-26. GitHub sync and the in-flight list come in Phase 1b (5i).

### 8a. Dashboard

The full map view in the same web app: flows (what users can do), features, zones, owners or "no owner yet," critical marks, delegation, the always-ask list, and recorded decisions ("no decision recorded" shown plainly), with the inbox first. The home screen shows flows first, with features and zones one click deeper. Developers manage the tooling catalog here (grant, revoke, see what's missing), which completes the tooling pillar's "controlled from the app." PR [#18](https://github.com/atralice/appmap/pull/18) is the starting point.

**In-flight derived status.** A feature is in flight when an open PR touches its zones. This display depends on the GitHub change sync (5i). Until the sync ships, the in-flight list is empty.

### 8b. Where the risk is

Built on the GitHub sync from Phase 1b (5i). A list of reasons, not a score: changes in critical areas, changes without proof, changes without the approval they needed, open contradictions, critical areas with no owner.

### 8c. Trust ramp

- Every zone starts with a human reviewing every PR and every critical decision before merge: the stakeholder for areas she kept, the developer otherwise.
- A zone earns autonomy from its track record: changes approved without rework, no reverts, no rejections. When a zone qualifies, AppMap proposes the step up and the person who decides that zone confirms it. It's never automatic, and the confirmation records who made it.
- At each step, fewer of the zone's changes need a human to check before the developer merges. For example, at the start, the developer reviews the code. When the zone steps up, the developer only checks the proof and merges.
- **Proposals are always answered.** No step removes this: a blocking decision with no answer can't reach main (5b). Auto-accepted entries never block. The proof is still attached, and the changes still appear in "what changed." A human merges every PR. Auto-merge is not planned for now.
- Any bad outcome (a revert, a rejected change, an incident traced to the zone) steps the zone back down.
- Always-ask items, the defaults and the stakeholder's own, never become autonomous.
- How much track record earns a step is open. The track record comes from the metrics in 5h (rework, reverts, first-pass rate per zone) and from Phase 2's approvals.

### Acceptance criteria

1. The dashboard shows flows (what users can do), features, zones, owners, critical marks, delegation, the always-ask list and decisions, with the inbox first. The home screen shows flows first, with features and zones one click deeper.
2. The developer can grant, revoke and see missing tools from the app, with names only and never secret values.
3. Every change without proof, or without the approval it needed, appears in the risk list.
4. The risk list shows only the defined reasons, each linked to its part and zone.
5. Each zone shows its trust level and the record behind it. Step-ups need the decider's confirmation, a bad outcome steps the zone down, and always-ask items always ask. Blocking decisions always need an answer; auto-accepted entries do not block.
6. A feature is shown as in flight only when an open PR touches its zones. Features are marked either present or deprecated. No stored work status words appear anywhere.

### Exit test (AppMap)

1. A change Antonio pushes outside the proof loop appears in the stakeholder's "what changed," marked "no proof attached," and in the risk list.
2. An AppMap zone with a clean record gets a proposed step up, the decider confirms it, and the next routine change there ships without waiting. A deliberately reverted change steps it back down.
3. An always-ask case in a stepped-up zone still can't merge without a human.
4. From the dashboard alone, the stakeholder can say what changed this week and where the risk is.

---

## 9. Later and parked

- Multi-tenant (single-tenant today).
- Tracker and deploy integrations as product features. Today our developers connect these by hand.
- A tested install for Codex, Cursor, Grok and other agent tools beyond Claude Code (5k). Those still work from plain files.
- Cross-repo map dependencies.
- Schema v4 in full. Each phase takes only the changes it needs.
- Jev and other scoring plugins.
- Client data: scope, anonymization, sign-off, and the stable mapping needed to answer about a specific real user.
- Client self-serve install.
- Importing from Notion or Confluence.
- Email and other notification channels. Later, not decided. Slack stays out (section 12).
- A native desktop app (Mac or tray). Not now. Reconsider only if the companion (5l) shows people want one. If so, wrap the existing web UI.
- Testing on Bloc (`atralice/gb`) with Agos as the stakeholder. When the product is stable enough (Antonio's decision, 2026-10-05).
- A Linear agent (answers "what does this touch?" inside Linear). Parked: not needed now (Antonio's decision, 2026-10-04). Tickets stay in the tracker either way.

## 10. Site versus what's built

| Site claim | Built today | Covered by |
|---|---|---|
| Agents ship on your codebase within days | No map generation (4-file seed only) | Phase 1. Reword (section 11). |
| A map so agents know features, decisions, critical paths | Format, validate, whoowns. No generation. Decisions lack who and when. No critical marks. | Phase 1 (map, critical marks), Phase 2 (decision capture) |
| Compact `map pack checkout` | Raw JSON only | Phase 1 |
| Owner shown as `@payments-lead` | Owners are meant to be people by name and role | Reword (section 11) |
| We plug into your stack (repo, CI, tracker, deploys) | Done by our developers by hand. No tooling catalog read by agents. | Phase 1 (catalog), Phase 3 (manage from the app). Product integrations parked. |
| Decide which zones agents may touch | Nothing enforced | Phase 1 (first round of control) |
| Decide which tools agents run (`db:write` owner only) | `caps.yaml` exists, nothing reads it | Phase 1 (catalog with who may use each entry) |
| Critical decisions block until a human signs off | No approvals | Phase 1 (via the developer), Phase 2 (stakeholder in the web app) |
| "1 decision waiting" | No inbox | Phase 1b (inbox across branches, for Antonio), Phase 2 (stakeholder) |
| Stakeholders see features and owners | Read-only view, engineers only. New home in merged [#18](https://github.com/atralice/appmap/pull/18). | Phase 2 (web app for non-engineers), Phase 3 (dashboard) |
| What changed this week, where the risk is | No GitHub sync | Phase 1b (sync, all changes), Phase 3 (risk) |
| "No owner yet" as a normal state | Matches the rule. Not shown yet. | Phase 1 (map), Phase 3 (dashboard) |
| Claude Code, Codex, Cursor, Grok "out of the box" | No tested install for any | Phase 1b (plugin for Claude Code). Codex, Cursor and Grok parked. Reword (section 11). |
| "Improved every week on real projects" | Used on AppMap and Bloc only | Reword (section 11) |

## 11. Site wording changes (for Antonio to apply)

Each item gives the current text and a proposed replacement that's true today. Phases are internal and never appear on the site. The name in item 2 is made up.

| # | Where | Current | Proposed |
|---|---|---|---|
| 1 | Home, How it works, step 2 | "Agents understand your code: We create a map so agents know your app's features, decisions and critical paths." | "Agents find their way: We add a light map to your repo so agents know your app's features and critical areas, and we record the decisions your team confirms." |
| 2 | Home, pack example | "owner @payments-lead" | "owner Dana Ruiz, Head of Payments" |
| 3 | Home, How it works, step 3 | "Developers stay in control: Your team decides what agents may touch, which tools they can use, and which critical decisions should go through a human." | "You stay in control: Your team marks what's critical and decides it or delegates it. Your developer controls which tools agents use. Critical changes wait for a human." |
| 4 | Home, For stakeholders block | "Features, owners, what changed this week and where the risk is. No code, no standups to decode." | "Features, owners and what needs you, in plain language. No code, no standups to decode." |
| 5 | Home, harness strip | "Bring your own harness" | "Works with your agents" |
| 6 | Home, control plane footer | "Built in-house. Improved every week on real projects." | "Built in-house. Improved every week on our own projects." |
| 7 | FAQ, Do I keep control | "Yes. The map lives in your repo. Your developers decide what agents can touch, and important decisions go through a human." | "Yes. The map lives in your repo. Your team marks what's critical and decides who signs off, and critical changes go through a human." |
| 8 | About, The control plane | "For developers: decide what agents may touch, which tools they run, and which decisions need a human." / "For stakeholders: features, owners, what changed this week and where the risk is." | "For developers: control which tools agents run." / "For stakeholders: mark what's critical, decide or delegate, and see what needs you." |

## 12. What not to build, and why

- **Docs about how the code works.** The code is the documentation. The map only helps agents search it.
- **A tracker.** Roadmap, tickets and epics stay in the client's own tracker. AppMap holds no tasks (v1's rule stands).
- **Upfront business-rule interviews or decision backfill.** Decisions are captured when real questions come up.
- **Agents writing reasons or decisions on their own.** One invented reason poisons the layer humans trust.
- **Secrets anywhere.** Names only, ever: in the map, the database, events and logs.
- **Approvals without proof, or a diff view for stakeholders.** Asking a non-technical person to approve a diff is approving blind.
- **Making the stakeholder a bottleneck.** Agents don't stop for her. She only approves what she kept, before merge. The developer handles the rest.
- **Agents that stop and wait during work.** Agents keep going and record critical decisions for review before merge. Only `important` tickets stop.
- **Auto-merge.** A human merges every PR.
- **Client-derived data stored with us.** The database holds IDs, counts and times. Text derived from the client's code stays in the client's repo and GitHub.
- **A review-everything gate forever.** The trust ramp exists so review shrinks where it's earned.
- **Automatic autonomy.** Step-ups are proposed, and a human confirms them.
- **A risk score shown to stakeholders.** Scores aren't reproducible. Show reasons.
- **Benchmarks or numeric targets.** Success is the phase exit tests. Measurement (5h) helps the developer choose how to work. It sets no targets.
- **CODEOWNERS import, or owners as handles.** It answers who reviews files, not who decides the business.
- **GitHub as the source of decisions, or GitHub for stakeholders.** Git is evidence and the record of who approved what. Decisions live in AppMap, and stakeholders never need GitHub.
- **The database as a source of truth.** It holds derived and operational state only, and we can rebuild it from git and GitHub. A decision or an approval never lives only in the database.
- **A required plugin, MCP server or CLI for developers.** Agents must work from plain files. The plugin and MCP layer (5k) is optional, on top of the files.
- **Our own scheduler.** Any cron or routine can run the skills.
- **Agent orchestration, triggers, or run infrastructure.** For example, factory runners, cloud agent execution, or eval pipelines. AppMap is the map, decisions and control layer. Any agent tool or software factory must be able to read it. AppMap may put a prompt into the developer's own agent tool when a person clicks (5l). It doesn't schedule agents, trigger them automatically, or build run infrastructure.
- **"Send to my agent" is a handoff, not orchestration.** AppMap puts the prompt into the developer's own agent (Claude Code first). Nothing runs until the developer presses Enter.
- **Slack.** Antonio's decision (2026-10-04). The app reaches every person we serve. A Slack app is one more integration to build, secure and keep in sync, and one more place to decide outside the record.
- **Multi-tenant or integrations before one client works end to end.**

## 13. Open questions for Antonio

Resolved on 2026-10-02:
- The always-ask floor: kept, extendable
- Who approves non-critical changes: the developer
- Slimmer onboarding: yes, with the first round of control inside it
- Site wording: Antonio updates it (see section 11)
- The benchmark: dropped
- The Bloc stakeholder: Agos (Bloc moved to later on 2026-10-05, section 4)
- Language: multilingual, English default, agents write in STE
- Un-marking: the stakeholder's call, recorded
- Requests: AppMap is not a tracker
- The stakeholder is the app's overseer (section 7)
- She approves from proof, with the two-approval merge model (section 7)
- Map purpose and status (2026-10-02, afternoon): the map is a code index, not a work tracker; stored work statuses removed; features are present or deprecated; in-flight derived from open PRs

Resolved on 2026-10-04:
- Database: yes, Postgres on Railway for derived and operational state. The repo stays the source of truth, and the database is rebuildable from git and GitHub (4d)
- Measurement: yes, to gather data and learn, including usage data from the agent tools (5f). No targets and no sweet-spot goal
- Ticket clock: starts when Antonio picks the ticket. The first commit marks when the agent starts (5f)
- Plugin and MCP layer: yes, optional on top of plain files, Claude Code only to start (5i)
- Local companion `map connect`: yes, architect designs it, built last in Phase 1b (5j)
- Notifications: in the app dashboard only, for now. No email (5h); other channels parked (section 9)
- Rebuild limits: a rebuild resets sessions, notification state and local check results. Login identities live only in the database, and people are invited again after a full rebuild (4d)
- Where the database runs: in our Railway account, also for client projects. It keeps the least data possible, and nothing derived from the client's code. Summaries are made locally (4d)
- Three cases: nothing critical, the agent works and a human merges; critical, the agent records proposals and a human answers them before merge; critical and `important`, the agent stops and asks. No auto-merge. A CI check blocks open proposals from main (5b)
- Answers reach the branch as an AppMap review comment on the PR, and the agent writes them into the decision file (6c)
- Decision ids: `D-{ticket}-{n}` with `raised_in` (the ticket URL). Plain `D-n` when there's no ticket (6c)
- AppMap may put a prompt into the developer's agent when a person clicks. The developer presses Enter to run it. No scheduling or automatic triggers (5j, section 12)
- Slack: no, anywhere (section 12)
- Decision cards: each option shows gain, cost, when to pick it, an example and cost to reverse (6c)
- **Summaries for people with no agent** (2026-10-04, to try): when the PR is ready, the developer's agent writes the plain summary into the PR description, in English for now. The web app reads it from GitHub when it shows the page and stores nothing. No server-side agent is needed for summaries.
- **Language** (2026-10-04): English only for now, including the Phase 2 exit test. Translation comes later (4b)
- **A2, questions:** no in the web app. A person who wants to ask about the app needs their own agent (section 7)
- **Linear agent:** parked, not needed now (section 9)
- **Token counts on by default** (2026-10-04): token counts and cost tracking are on by default. Counts only, never prompts or code (5f)
- **Usage tracking rollout** (2026-10-04): usage tracking starts with Claude Code only. Codex, Cursor and Grok are added later, with their plugin, not earlier (5f)

Resolved on 2026-10-05:
- **Dogfood:** AppMap on itself. Every exit test runs on AppMap. Bloc is tested later, when the product is stable enough (section 4)

Resolved on 2026-10-07:
- **Product-first map home screen:** flows show what the app does (user flows in plain language) on the home screen. Zones and surfaces move one click deeper. Each flow lists features in user words (5a).
- **Fewer decisions:** agents make most calls themselves as auto-accepted entries in the decision log. Only critical cases (critical areas, money, user data, security, product direction, always-ask items, contradicting a decision) become blocking proposals. Aim for 1-2 blocking proposals per PR (5b, 6c).
- **Grooming:** a grooming step before tickets go to agents. A grooming prompt helps scope tickets: goal, map parts touched, importance, warnings for too-big tickets or critical areas. Groomed tickets stay in the tracker (5g).
- **Multi-ticket work (batch build):** one branch and one PR for several related tickets, with commits grouped by ticket (Option A). Each ticket gets "Closes #N". This reverses the 2026-10-05 decision to drop batch build. Stacked PRs (one PR per ticket) proved hard to manage (5i2).
- **Better prompts:** prompt templates (single ticket, batch, involved mode, after review, grooming) are editable per project and live in the repo. Refine step before handoff. AppMap learns from outcomes (rework, step-ins, first-pass rate, blocking decisions per PR) and suggests template changes. A human accepts them (5i2).
- **Environments:** AppMap knows production, staging and per-PR previews for each project. Declared in the repo by name and URL pattern only (no secrets). "Open preview" button on tickets and PRs. Ticket stages (opened, building, PR ready, preview, merged, live) derived from GitHub, not stored (5f).

**Remaining:**
- Who is AppMap's Phase 2 stakeholder: a person who doesn't read code and has no agent (section 4).

## 14. Open questions for architect

**Stakeholder (section 7):**
1. **Translation:** how what the stakeholder sees in her language (UI, answers, change summaries) relates to the English STE source. Is it translated on the fly or stored? How does her original-language input sit next to its STE record? How is drift between the two avoided? And how are STE rules checked on agent-written text?
2. Sign-in for non-technical stakeholders beyond the people who can read the repo on GitHub, still single-tenant. Users live in the database (4d).

**Rest of the product:**
3. **Map as heuristics:** the smallest shape for flows, features and zones that helps an agent find code, and what can be dropped from schema v3 and v4. How flows are stored and rendered as the home screen (5a).
4. **Control records:** how critical marks, delegation and the always-ask list (defaults plus stakeholder items) are stored, attributed and read by agents before acting, and whether this replaces `caps.yaml` along with the tooling catalog (rev 3 proposes `access/`).
5. **Tooling catalog:** its shape, how names-only is enforced, and how agents in each harness discover and use entries.
6. **Proof loop:** where the bundle lives, how previews and screenshots are produced for AppMap and for a typical client, and what happens when a tool is missing.
7. **Approvals and merge (TBD, technical decision):** how the stakeholder's decision approval is recorded on the PR and triggers the merge without her having a GitHub account (options: AppMap posting "approved by Agos in AppMap" under its own identity, or a check run that branch protection requires; architect's call). Answers reach git as an AppMap review comment on the PR, and the agent writes them into the decision file (6c). Also how approvals tie to a specific proof, how a mixed PR shows her only the decision part, and how this works for repos not on GitHub.
8. **Decision capture:** how a blocking proposal reaches the right person before merge (inbox, or the session on `important` tickets), how a refusal goes back to the agent to change the code, and the entry shape across Phases 1 and 2, including the decision card fields (6c) and refused options. How auto-accepted entries are recorded in the decision log and kept out of the CI check that blocks open blocking proposals (6c).
9. **Trust ramp:** which track-record signals from 5h can be measured reliably and how step-ups and step-downs are recorded. Product sets thresholds once there's data.
10. **GitHub sync:** webhook intake, mapping PRs and commits to parts and zones, collecting blocking proposals from every open branch, and which v4 changes each phase needs.
11. **Migration note (product decision of 2026-10-02, addressing issue #18).** Existing maps currently use `building` and `candidate` as stored status words (appmap's own map and gb's). These stored work statuses are removed per the decision that the map is a code index with no work status. The migration covers: (a) existing map files that use these status words, (b) code paths in the formatters that write or read them, and (c) the dashboard display. This is an implementation follow-up, not part of this spec.
12. **Database (4d):** the schema, the rebuild command, and what counts as operational state that resets. Which metrics can't be rebuilt from GitHub without adding metadata to the repo, and whether that's acceptable.
13. **Plugin (5k):** packaging the plugin for Claude Code, the MCP tools, and the usage event shape. Which agent tools give tokens and agent time, and how the per-PR usage summary is written.
14. **Local companion (5l), in design:** putting a prompt into each agent tool on a click, pairing, the browser's private-network rules, accepting only AppMap, and how it reaches each agent tool (for example an MCP channel, an agent SDK or ACP).
15. **Environment requirements (5e):** where they live in the map (inside the tooling catalog or a separate file), and how AppMap reads names from GitHub Actions (later Vercel and Railway) with the least access.
16. **Measurement (5h):** how agent start and stop and step-ins are detected.
17. **Merge gate (5b):** the CI check that fails while a decision on the branch has a blocking proposal and no answer. Auto-accepted entries do not block.
18. **Control hook migration (5b):** ASK records proposals and the agent continues, except on `important` tickets. Update the hook, `map check` output and AGENTS.md.
19. **Decision ids (6c):** accept `D-{ticket}-{n}` and `raised_in` in validation, the duplicate check and `map decisions` sorting.
20. **Usage breakdown (5h):** the usage event needs model, harness and kind-of-work fields, and the database table that holds usage needs the same columns.
21. **Per-project workflows (5i2):** where workflows and prompt templates live in the repo (inside `.map/` or a separate directory), and how AppMap's prompt points agents to them before they start work. How prompt templates are versioned and how outcomes (rework, step-ins, first-pass rate, blocking decisions per PR) are tied to templates to enable learning.
22. **Environments (5f):** how environments (production, staging, per-PR previews) are declared in the repo (name and URL pattern only). How preview and live stages are detected for Railway (and later other providers). How preview URLs are built from the pattern and the PR number.
23. **Ticket stages (5f, 5g):** how ticket stages (opened, building, PR ready, preview, merged, live) are derived from GitHub (branch, PR, preview deploy, merge, production deploy) and shown in the app, without storing them as map status.
