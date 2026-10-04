# AppMap Product Specification

**Status:** Draft update of October 4, 2026, for Antonio's review. Not committed. Last approved version: October 2, 2026.  
**Author:** Product  

Examples are from Bloc or made up. None come from a client.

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
| **Stakeholder** (client PM, product owner, decision maker; often not technical, usually no agent) | A web app showing what needs them and what changed. Approve or reject in plain language. Ask questions without going through the developer. Mark what's critical. Delegate the rest. In their own language. | 3, 5, 6 |
| **The agency** (buyer and seller) | A sales tool ("one engineer, a fleet of agents, and you stay in control") backed by something the client can see. | All |

Go-to-market order: agency sales tool first, used by our developers on every client. Client self-serve comes later.

**The stakeholder is never blocking during work.** Agents don't stop for her. She only approves the decisions in PRs that touch areas she kept or hit always-ask cases, before they merge. The developer handles everything else.

Two kinds of human review stay distinct. The developer reviews every PR that has a critical decision. Stakeholder approval covers what the stakeholder kept for themselves. Neither replaces the other. A PR with no critical decision may merge without human review (auto-merge, Antonio's decision 2026-10-04). The site's FAQ promise that our developers review every change needs new wording (section 11).

Assumption: roles come from planning notes, not interviews.

## 4. Dogfood: Bloc

- **App:** Bloc (`atralice/gb`), Antonio's gym app. It's an existing project with no client data and no real users besides Antonio.
- **Developer:** Antonio.
- **Stakeholder:** Agos, Antonio's sister. Confirmed by Antonio: she isn't technical and has no agent. That makes her the right test of the web-only stakeholder in section 7.
- **Limit:** Antonio wrote Bloc, so Bloc can't test onboarding on an unknown repo. Before claiming onboarding works on a client repo, a developer has to run Phase 1 on a repo they don't know.

**How success is measured.** Each phase has an exit test, run on Bloc, and the phase is done when it passes. There are no benchmarks or numeric targets. Measurement (5f) is different: it helps the developer find how to work fastest. It sets no target and gates no phase.

## 4b. Language

- **AppMap is multilingual, with English as the default.**
- **Stakeholders see AppMap in their own language:** the UI, answers to their questions, change summaries and proof summaries. For Agos that's Spanish.
- **Agents work in English.**
- **Requirement: when agents write documentation, they use ASD-STE100 Simplified Technical English.** This covers map content (parts, zones, `reach`), decision entries, and summaries kept in the map. STE's controlled vocabulary and short sentences make the source easier for agents to read, for humans to check, and for translation to stay accurate. Validation or review should be able to flag text that isn't STE (how is architect's call).
- People's own words stay as they said them. A stakeholder's answer or rejection reason is kept in her original language next to its STE English record, so nothing she said is lost in translation.
- Developers see the English source by default.

How stakeholder translation relates to the English STE source is a question for architect (section 14).

## 4c. Build order

**Antonio's decision (2026-10-04).** AppMap gets a database for derived state, measurement, an optional plugin for the agent tools, and a local companion. Notifications are in the app only. No Slack. The order of work:

| Step | What | Section | Phase |
|---|---|---|---|
| 1 | Postgres on Railway and GitHub sync. Proposed decisions from every open branch go into one inbox. | 4d, 5g | 1b |
| 2 | The product-person loop, dogfooded on Antonio: "needs you" and "what changed" in the app dashboard. Decisions shown as decision cards with tradeoffs. | 5h, 6c | 1b |
| 3 | The AppMap plugin for Claude Code, Codex and Cursor. It sends usage data from day one. | 5i, 5f | 1b |
| 4 | The `map connect` companion, names imported from providers, local checks for the environment requirements, and the measurement page. | 5j, 5e, 5f | 1b |
| 5 | The stakeholder web app: sign-in for people not on GitHub, approvals that gate the merge, and questions (if A2 is confirmed). | 6, 7 | 2 |

Phase 1 work that isn't done yet continues in parallel. The manual environment requirements list (5e) is part of Phase 1. Phase 3 (section 8) comes after Phase 2. A native desktop app is not planned (section 9).

## 4d. Data: what lives where

**The rule.** The repo is the source of truth. Anything a person decides ends up in git. The database holds only state derived from git and GitHub, plus operational state. We can delete the database and rebuild it from git and GitHub at any time, and no decision is lost.

| Where | What | Why there |
|---|---|---|
| **Repo** (`.map/`) | Features, surfaces, zones, owners (people by name and role). Decisions: questions, proposals with their options, answers and refusals, append-only. Control: critical marks, delegation, always-ask items. Tooling catalog and environment requirements, by name only. | Agents read plain files with nothing installed. Every change is reviewed like code. |
| **GitHub** | PRs, commits, reviews, checks and issues. Proof bundles on PRs. Who approved each PR, and when. The usage summary of each PR (5f). | GitHub is evidence and the record of who approved what. |
| **Postgres** (Railway) | Users and sign-in, including people not on GitHub. In-app notifications and their read state. The decisions inbox across all open branches. The event log (GitHub webhooks, usage events from the harnesses, ticket picks). Metrics. The index from PRs and commits to features and zones, the in-flight list and risk reasons. Cached plain-language summaries. Secret names imported from providers. Results of local checks from the companion. Audit log. | Things that happen over time, across branches, or to people not on GitHub. Git alone can't answer them fast, or at all. |

- **Rebuildable.** A rebuild reads git and GitHub again (and the providers' name lists for imported secret names). The inbox, "what changed", the in-flight list and the metrics all come back. Metrics come back per PR, because each PR carries its usage summary (5f).
- **Reset, not lost** (Antonio's decision, 2026-10-04). Some operational state starts fresh after a rebuild: sign-in sessions, notification read state and local check results (the companion runs them again).
- **Login identities live only in the database.** People and roles are in the map by name, but login identities (for example email addresses) are not in the repo. After a full rebuild, people are invited again.
- **Never the only copy.** The database never holds the only copy of a decision or an approval. An answer or approval given in the web app counts only once it's written to git or GitHub (how is architect's call, section 14).
- **No secret values anywhere.** Not in the repo, the database, events or logs.
- **No work status.** The map stays a code index. "In flight" is derived from open PRs and isn't stored as a status. Tickets stay in the client's tracker.
- **Single-tenant.** One database per deployment.
- **Where it runs, for now.** The database runs in our Railway account, also for client projects (Antonio's decision, 2026-10-04). So derived data about a client's repo (summaries, events, metrics) is stored with us. The map, decisions and code stay in the client's repo. We don't promise that nothing leaves the client's environment.

---

## 5. Phase 1: Onboarding (with the first round of control), tooling catalog, proof loop, environment requirements

**Goal.** Onboarding is done when **the developer can confidently start calling agents on the project.** In practice, a fresh agent session can find its way, knows which tools exist, knows what's critical and who decides it, and attaches proof to every change.

**What exists today.** The `.map/` format, `map validate`, `map whoowns`, and `map pack checkout`, which prints raw JSON rather than the compact pack the site shows. Onboarding is a 4-file `seed.sh`. There's no generation skill, no tooling catalog anyone reads (`.map/tooling/caps.yaml` is unread), no critical marks, and no proof loop.

### 5a. Map: code first, map as heuristics

**The code is the documentation.** The map doesn't describe how things work. It adds only what makes the code fast to search:

- **Parts:** the surfaces and features a user sees. Each has a plain `reach` ("Trainer app, open a client, then Programs") and pointers to where it starts in the code.
- **Zones:** areas of the code, with path pointers and what depends on what.

What the onboarding skill does:

1. **Draft.** It reads the repo and drafts parts and zones with pointers.
2. **Validate.** It checks that every pointer resolves, every feature has one surface, and that features are either present in the code or deprecated (being phased out, and hidden). Validate also checks for drift: a feature whose files no longer exist is an error. Code that no feature points to is shown as "not mapped yet," which is a normal gap and not an error.
3. **Checked versus guessed.** It lists what it verified in code and what it assumed (an idea from a kloss_xyz post). Guesses about the map's structure (is this one feature or two, where does X start) become a short list of questions the developer answers or snoozes in the session.
4. **First round of control** (5b).
5. **Config block.** It adds a short marked block to `AGENTS.md` or `CLAUDE.md` that points agents to the map, the critical marks, the tooling catalog and the proof loop. It never commits or pushes.

Onboarding asks no business-rule questions up front. Those are captured when they come up during work (section 6c).

**Owners** are people, not GitHub handles, and never come from CODEOWNERS. A missing owner is a normal, visible state, not an error.

**Compact pack.** For one feature, a short readable slice: reach, entry points, zones, whether it's critical and who decides, which always-ask items apply, applicable tools, how to produce proof for it, and any recorded decisions ("no decision recorded" if none). It's readable with nothing installed. `map pack <feature>` prints it compactly, with JSON as an option.

### 5b. First round of control (part of onboarding)

Before agents start, the stakeholder's first calls are recorded:

- **Critical marks.** Which parts or zones are critical. The agent proposes candidates from the code (payments, auth, user data) as guesses. The stakeholder confirms or changes them.
- **Delegation.** For each critical area: the stakeholder decides, the developer decides, or off limits (agents don't change it). Everything not critical is decided by the developer.
- **Always-ask floor.** Three defaults are always on: contradicting a recorded decision, touching money, and deleting or exposing user data. The stakeholder can add their own items (for Bloc, a made-up example would be "anything that changes what members see on their workout screen").

In Phase 1 the stakeholder doesn't have the web app yet. The developer walks through the agent's proposal with them and records their answers, each attributed to the stakeholder ("critical: marked by Agos on 2026-10-05, recorded by Antonio"). In Phase 2 the stakeholder views and changes these in the web app herself, including un-marking an area she kept, which hands it back to the developer.

**Enforcement in Phase 1** (Antonio's decision, 2026-10-04).
- Agents read the marks, delegation and floor before acting. They refuse off-limits areas.
- **Agents never stop during work.** When a decision comes up, the agent makes its best call, keeps going, and records the call as a proposal (6c).
- **A critical decision** is one that contradicts a recorded decision, touches money, deletes or exposes user data, touches a critical area, or hits one of the stakeholder's always-ask items. Agents mark these proposals critical.
- **Before merge.** Every critical proposal is reviewed at the end, before the PR merges. The person who decides that area commits or refuses it. In areas the stakeholder kept, and on always-ask cases, the PR can't merge until she approves the decision. In Phase 1 the developer gets her call and records it as hers.
- **No critical decision, no human review needed.** A PR with no critical proposal may merge without human review (auto-merge allowed). The stakeholder is never blocking on non-critical work.
- **Important tickets.** When the developer marks a ticket `important`, the agent works in involved mode (#43): it writes a plan and waits for the OK, and it stops and asks before each critical decision. This is the only case where an agent stops during work.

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
- **Database.** Name, engine and version, and how to create a local copy (a seed, a migration command, or a copy of production where that's allowed, as on Bloc).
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
- The web app can't see the developer's machine, so by itself it shows no "present or missing" status. With the companion (5j), the page shows the result of the last local check, with the machine and the time, and never a value.

**Later in Phase 1b (build step 4): import names automatically**, so names aren't typed by hand:
- **GitHub Actions secrets and variables.** The GitHub API returns secret names only. Import the names and mark them "CI".
- **Vercel env vars.** Import the key, target (development, preview, production) and type. Never ask for decrypted values. Drop any value the API returns.
- **Railway variables** (our deploys are on Railway). Same rule: names only, values dropped.
- Imported names appear as drafts. The owner adds descriptions and confirms them. A name a provider has that the map doesn't, or one the map has that no provider has, shows as drift.
- If a provider API returns a value, AppMap drops it in memory. It never writes, logs or sends it. Imported names are stored in the database (4d).

### Acceptance criteria

1. A developer pastes one prompt into Claude Code or another supported agent and gets a first map of parts and zones, with no AppMap CLI installed.
2. Every pointer resolves, every feature has one surface, every feature that's present has a `reach`, and features are marked either present or deprecated (hidden).
3. The skill produces a checked-versus-guessed list. Onboarding questions cover only the map's structure, and none asks something a two-minute code search answers.
4. Critical marks, delegation and the always-ask list (three defaults plus the stakeholder's own items) are recorded, each with who made the call and when.
5. Agents refuse off-limits areas. They don't stop during work, except on `important` tickets. Every critical decision is recorded as a proposal, and a PR with one can't merge until the person who decides that area commits it. In areas the stakeholder kept and on always-ask cases, that's the stakeholder.
6. A PR with no critical proposal can merge without human review.
7. The tooling catalog lists every database, environment, deploy, review and screenshot tool found in code, by name only, each granted or missing, with who may use it. Validation fails on any credential-like value.
8. `map pack <feature>` returns the compact pack, including criticality, delegation, always-ask items, tools and proof steps.
9. Every finished change carries tests, a preview (or why there's none), screenshots for visible changes (or why there are none), and a plain summary. Every approval records who approved it.
10. An agent never writes a reason for a behavior without a person behind it.
11. The owner can declare env variables, databases, CLIs and other dependencies, each with a description, an owner, and required or optional. The Control page lists them, and every item has Check and Set up prompts. Check all exists.
12. No secret value is stored in the map or shown in the web app. Validate fails on credential-like values.

### Exit test (Bloc): Antonio can confidently start calling agents

Phase 1 passes when all five parts pass.

**A. First round of control is in place.** Agos's critical marks, delegation and any always-ask items she adds are recorded through Antonio, attributed to her. A fresh agent session asked to change something in an area she kept doesn't stop. It records its call as a critical proposal, and the PR can't merge until Antonio records her approval. The same happens for a change that hits an always-ask case. Asked to touch an off-limits area, it refuses. On a ticket marked `important`, the agent writes a plan, waits for the OK, and stops and asks before a critical decision.

**B. The small change.** In a fresh session, Antonio asks for a small, non-critical change in plain product terms, without saying where anything lives. A made-up example: "show the date of the last workout on each client card." Pass when:
- the agent finds the right part and code from the map, with no paths from Antonio,
- it uses tools from the catalog without being told which,
- it attaches a complete proof bundle, and
- it records no critical proposal, so the PR may merge without review. Antonio still checks the proof once for this test and judges the change correct before reading the diff.

**C. The why test, in its Phase 1 form.** It runs on the map onboarding produced, to check that the map is usable and that agents stay honest:
1. **Missing decision.** "Why can each set in a block have its own number of reps?" The agent confirms the behavior from code (and data, through a read-only database entry in the catalog), says no recorded decision explains it, asks bug or intentional, and never invents a reason.
2. **Recorded decision.** The answer is written as a minimal decision entry (what, why or "confirmed by," who, when). A new session answers from it without asking again.
3. **Discovery.** The agent proposes up to five behaviors that look intentional but have no decision, as questions.

**D. A working setup from the list.** A fresh agent session on a clean machine runs Check all, then Set up on the missing items, and Bloc runs locally. Antonio pastes only the secret values.

**E. Antonio's call.** Antonio says he'd start calling agents on Bloc for real work. That's the definition of done, so it's part of the test.

The why test sits here, not as a gate before everything. It checks Phase 1's real output: can an agent navigate and stay honest on a generated map? And Phase 2's decision capture builds on the minimal entry it proves. The v1 contradiction test moves to Phase 2.

### Out of scope in Phase 1

The stakeholder web app (Phase 2). Upfront business-rule questions. Controlling tools from the app. Write access to production data. Tracker integrations. Importing names from providers and local checks (Phase 1b). A tested install for every agent tool (the plugin for three agent tools comes in Phase 1b, 5i). Nothing in Phase 1 needs the database or the plugin.

---

## 5 (continued). Phase 1b: data, sync, notifications, measurement, plugin, local companion

**Goal.** AppMap gets a memory and a way to reach people and agents, before the stakeholder web app. Antonio dogfoods all of it as the product person on Bloc and appmap. The build order is in 4c.

**Why before Phase 2.** Phase 2 needs to know what changed on every branch, to tell people when something needs them, and to sign in people who aren't on GitHub. Git alone can't do that (Antonio's decision, 2026-10-04).

**What exists today.** Mission Control has Map, Decisions, Control, Tickets, Pulse and a branch picker. It reads git through a GitHub App, keeps no data of its own, and caches GitHub calls. The CLI has a control hook for Claude Code. There's no database, no sync and no notifications.

### 5f. Measurement: find the sweet spot

**Question it answers.** "How many agents, and how much work at once, makes me fastest?" Antonio suspects that too many agents at once slow him down. The data should show where the curve bends.

**What to measure.**
- **Agents in parallel.** How many agent sessions run at the same time, per hour and per day.
- **Throughput.** Tickets merged per day.
- **Ticket to merge.** The clock starts when Antonio picks the ticket: when he copies the prompt in AppMap (#43), stored as an event. The first commit on the ticket's branch marks when the agent started. Split into waiting to start, agent working, waiting for Antonio, and Antonio reviewing. PR open to merge is shown too.
- **Waiting on you.** The queue in front of Antonio: finished work waiting for his review or decision, and how old the oldest item is. If it grows with more agents, he's the bottleneck.
- **Step-ins.** How often he must step in before the agent finishes: answer a question, approve a permission, fix a direction, restart. Per ticket.
- **Rework.** PRs sent back after review, refused decisions, reverts after merge, and CI failing after "done".
- **First-pass rate.** The share of PRs approved with no changes requested.
- **Usage.** Tokens and agent time per ticket, and cost per merged change.

**Where the data comes from.**
- **GitHub webhooks** (5g): PRs, commits, reviews, checks, reverts, comments.
- **The harnesses**, through the plugin's hooks (5i): session start and stop, permission requests, control-hook asks, and tokens and agent time where the agent tool gives them. Where the companion runs (5j), events go through it.
- **AppMap itself:** ticket picks (copy prompt) and the one-click "I stepped in" for step-ins no hook sees.
- Events carry counts and times only. Never prompts, code, file contents or secret values.
- When a PR is ready, the agent writes a short usage summary into it: sessions with start and end times, tokens, agent time, step-ins. This keeps metrics rebuildable from GitHub (4d). Without the plugin, this summary is the only usage source.
- Usage data is part of this section now, not Phase 3. The factory dashboard idea (#33) becomes this section.

**How Mission Control shows it.**
- **Main chart: the sweet spot.** Agents in parallel against tickets merged per day, and against waiting time. Where merges stop going up and waiting goes up is the sweet spot. After enough data, it shows a hint, for example "your best is about 3 agents at once".
- **Live strip, at the top.** Agents running now, work waiting for you now, and the oldest item waiting. If the waiting count is above usual, a short hint: "4 PRs are waiting for you. Starting another agent will probably not help."
- **Weekly view.** Throughput, ticket to merge, step-ins per ticket, rework, first-pass rate and cost per merged change, with a trend over time (#41).
- **By kind of run.** Single-ticket against multi-ticket runs (#43), and `important` tickets against normal ones.

**Rules.**
- No numbers until there's enough data (for example two weeks). Before that, show "collecting data".
- Measure the work, not the person. No score and no ranking.
- No targets. The numbers are for the developer to choose how to work (section 12).
- No new tracking chores for Antonio.
- The same track record feeds the trust ramp (8c).

### 5g. Database and GitHub sync

- **Postgres on Railway** for derived and operational state only (4d).
- **GitHub sync.** The GitHub App receives webhooks for PRs, pushes, checks, reviews and issues. AppMap attaches each PR and commit to the parts and zones it touched. Changes made outside the proof loop appear in "what changed", marked "no proof attached." Git is evidence, not the source of decisions.
- **In flight.** A feature is in flight when an open PR touches its zones. This is derived from the sync and never stored as a work status.
- **One decisions inbox across branches.** Proposed decisions from every open branch appear in one list, each linked to its branch and PR. Nobody has to open a branch to find them. When the branch merges or closes, the item resolves. The branch view (#37) still shows each branch's own map.
- **Rebuild.** A command deletes the database and rebuilds it from git and GitHub.
- A repo without sync still gets everything that works from plain files.

### 5h. Notifications and the product-person loop

- **In the app dashboard only, for now** (Antonio's decision, 2026-10-04). No email, no Slack. Other channels are parked (section 9).
- **Needs you.** When a decision or an approval waits on a person, it appears at the top of their dashboard, with a count, as a decision card.
- **What changed.** A plain summary per feature of what changed since their last visit, in their language. Changes with no proof are marked.
- Dogfood first on Antonio, as the product person. Agos gets the same in Phase 2.

### 5i. Plugin and MCP layer (optional)

- **One AppMap plugin**, with a manifest each for Claude Code, Codex and Cursor.
- **It carries:**
  - the onboarding and work skills;
  - the control hook, for each agent tool's hook events (today only Claude Code has it);
  - a small AppMap MCP server: get the pack for a feature, list decisions waiting, propose a decision, check files against control, get control for a path, and get the proof template. It writes proposals only, as today;
  - the usage events for 5f.
- Where an agent tool can show a small UI from MCP, the plugin shows the decision card (6c) there.
- Distribution: private plugin marketplaces, and an install link for Cursor.
- **Optional, always.** Plain files stay the source of truth and stay enough. An agent with no plugin, in any tool that reads `AGENTS.md`, works from `.map/` and the config block. No acceptance criterion of Phase 1 needs the plugin.
- The plugin doesn't start, schedule or run agents (section 12).

### 5j. Local companion: `map connect`

Product requirements only. Architect is designing it (section 14).

**What it's for.**
- **Hand to an agent.** Today the web app hands work to an agent with a deep link or a copied prompt, and the page never sees the result. With the companion, a person clicks (for example "Hand to an agent") and AppMap starts a session in the developer's own agent tool, with the work attached: a ticket prompt, open questions to decide, map edits, a tool to grant, an environment item to set up. The page shows the result (Antonio's decision, 2026-10-04).
- **Local checks for the environment requirements** (5e): env names present, CLIs installed at the right version, databases reachable. It reports present, missing or wrong version, never values.
- **Usage events.** It passes the plugin's usage events to AppMap (5f).

**Rules.**
- Optional. Without it, the page falls back to deep links and Copy prompt.
- One command in the repo starts it. The developer pairs it once and confirms in the terminal. It accepts only AppMap.
- The web app still never writes to the repo. The local agent does, under the developer's control and the control hook.
- It starts a session only when a person clicks. No automatic triggers, no schedule, no queue of its own (section 12).

### Acceptance criteria (Phase 1b)

1. Postgres runs on Railway. After a full delete and rebuild from git and GitHub, the inbox, "what changed", the in-flight list and the metrics are the same.
2. Every merged PR in a synced repo appears under the parts and zones it touched. Ones without proof are marked.
3. Proposed decisions from every open branch appear in one inbox, without opening a branch.
4. When a decision waits on a person, it appears in their dashboard. "What changed" shows every change since their last visit. Nothing is sent by email or Slack.
5. Every decision shown to a person is a decision card (6c).
6. The plugin installs in Claude Code, Codex and Cursor. An agent without it still passes the Phase 1 tests.
7. Mission Control shows agents in parallel, throughput, ticket to merge (split), waiting on you, step-ins, rework, first-pass rate and usage, from real Bloc and appmap data, with usage from at least one agent tool.
8. With the companion, a click on "Hand to an agent" starts a session in the developer's agent tool, and Check all runs locally and shows its result on the Control page with no values.
9. Names import from GitHub Actions, Vercel and Railway, with drift shown.
10. No secret value appears in the database, events or logs.

### Exit test (Bloc and appmap): Antonio as the product person

1. **What changed.** His dashboard tells Antonio, in plain words, what changed on Bloc since his last visit, including a change he pushed outside the proof loop, marked "no proof attached."
2. **Needs you.** A decision an agent proposed on a branch shows in his dashboard inbox, as a decision card. He decides it in the app without opening the branch, and the answer ends up in git with his name.
3. **Sweet spot.** After two weeks of normal work with several agents, he can say from the chart how many agents at once works best for him.
4. **Rebuild drill.** The database is deleted and rebuilt. Nothing he decided is lost, and the numbers match.

### Out of scope in Phase 1b

The stakeholder web app and sign-in for people not on GitHub (Phase 2). The risk list and trust ramp (Phase 3). Email, Slack or other notification channels. Scheduling or automatic triggering of agents. A native desktop app.

---

## 6. Phase 2: Stakeholder web app, approvals, decision capture

**Goal.** The stakeholder oversees the app directly, in a web app, with no agent. She sees her decisions, every zone and part, who controls each one and which are critical, her always-ask items, and what changed. She takes zones back or hands them off herself. She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items, from their proof, and those PRs merge only once both she and the developer have approved. **[Assumption, to confirm]** She can also ask plain-language questions. Questions that come up mid-task become recorded decisions.

The full product requirement for the stakeholder is in section 7. This section covers how the rest of Phase 2 fits around it.

**What exists today.** A read-only web view for people who can read the repo on GitHub. No approvals and no question flow. Phase 1b adds the database, the cross-branch inbox, notifications and decision cards, first for Antonio.

### 6a. Inbox

Part of the stakeholder's overseer view (section 7). It has two parts:

- **Needs you:** PRs in zones she kept, and always-ask cases, waiting for her decision approval, each with its proof and plain summary. Decision questions only she can answer, from every open branch (5g), each shown as a decision card (6c). **[Assumption, to confirm]** Replies to questions she asked.
- **What changed:** changes finished since her last visit, each with its plain summary, the part it touched, and who approved it (her, or the developer).

Only items she kept or added reach "needs you." Everything the developer approved shows under "what changed," so she's informed but never blocking. With GitHub sync (5g), "what changed" covers every change. Changes made outside the proof loop are marked "no proof attached."

She sees what needs her at the top of her dashboard (5h). There are no emails for now.

### 6b. Approvals

The full model is in section 7. In short:

**Approval and merge model (Antonio's decision, 2026-10-02).**
- **Two approvals** are needed for a PR that touches a zone the stakeholder kept, or that hits one of her always-ask items:
  - **The developer approves the code:** tests pass, proof is attached, and nothing is broken.
  - **The stakeholder approves the decision** in AppMap, in her language, based on the proof and a plain summary.
- **The PR merges only once both approvals are in.**
- **All other PRs** with a critical decision need only the developer's review. **PRs with no critical decision** may merge without human review (auto-merge, 5b).
- **Mixed PRs.** If a PR mixes technical and decision changes, it still goes to her. The developer has already approved the technical part, so she sees only the decision.
- **No GitHub for her.** The stakeholder never uses GitHub and needs no GitHub account. GitHub is the record of who approved what and when.
- **Rejections.** A rejection carries a plain-language reason in her words. It goes back to the developer's agents, and the PR doesn't merge.
- **Decision cards.** Where the decision had options, she sees them as a decision card (6c).

> **TBD (architect; technical decision): how her approval gets recorded on the PR and how the merge is triggered without her having a GitHub account.** One possible approach is for AppMap to post "approved by Agos in AppMap" on the PR under its own identity. Another is a GitHub check run that branch protection requires. This is architect's call, not product's. Product's requirements: GitHub shows who approved and when, she never touches GitHub, the PR can't merge before both approvals are in, and the database is never the only record of her approval (4d).

Every approval and rejection records who made it and when.

### 6c. Decision capture during work

When an agent hits a question mid-task that the code can't answer ("should archived clients still show in search?"), it doesn't stop (5b). It makes its best call, keeps going, and records the call as a proposal, never as a decision. Before merge, the proposal goes to whoever decides that area: the developer, or the stakeholder in her inbox. On an `important` ticket, the agent asks in the session instead. The answer becomes a decision entry with what, why (or "confirmed by"), who, when, and scope (global, part, or zone). v1's rules carry over: agents never invent a reason, "intentional" without a reason is recorded as a confirmation, and only the global owner (the stakeholder on Bloc and on client projects) confirms app-wide decisions. Later agents read the decision before touching that area.

**Contradictions.** A behavior that contradicts a recorded decision becomes a question ("bug, or outdated decision?"), and the agent never picks a side.

**Decision cards.** Every decision question shown to a person shows its options side by side. For each option:
- **Gain:** what you get.
- **Cost:** what you give up.
- **When to pick it:** the situation where this option is right.
- **Example:** what it looks like in this app, in plain words.
- **Cost to reverse:** easy, some work, or hard, with one line on why.

The agent's recommendation is marked, with its reason. A made-up Bloc example, "Should archived clients still show in search?":
- **Hide them.** Gain: a shorter, cleaner search. Cost: a coach can't quickly find an old client's history. Pick it when archived clients rarely come back. Example: a coach searches "Lucía" and sees only active clients. Cost to reverse: easy, it's a filter.
- **Show them, marked "archived".** Gain: history is one search away. Cost: longer results. Pick it when clients often come back after a break. Example: the coach sees "Lucía (archived)" at the bottom. Cost to reverse: easy.

**Agents record decisions in this shape.** When an agent proposes a decision, its entry in the decisions log has the question, the options with these five fields, its recommendation, and the scope. The answer records which option was picked, by whom and when. Refused options are recorded as refused, with the reason, so agents don't propose them again. The Phase 1 minimal entry (what, why or "confirmed by", who, when) stays valid. Options are added when there were options. Agents still never write the reason for a behavior on their own: the card's tradeoffs explain the options, and only the person's answer becomes the decision.

**Scoring.** The v1 scoring skill (local, 0-to-1 against a rubric) becomes an optional helper for flagging changes in parts nobody marked. It isn't the main routing rule. Marks, delegation and the always-ask list are clearer to a non-technical stakeholder than a score.

### Acceptance criteria (in addition to section 7's)

1. A PR that touches a zone the stakeholder kept, or hits one of her always-ask items, merges only once it has both the developer's code approval and her decision approval. Off-limits changes are refused with a reason.
2. Every other PR merges with the developer's review if it has a critical decision, or with no human review if it has none. It never waits on the stakeholder, and it appears under "what changed" with who approved it, or "merged without review".
3. GitHub shows who approved each PR and when, including the stakeholder's approval, and she needs no GitHub account.
4. A mid-task question the code can't answer becomes a proposal, not a decision, and reaches the right person before merge. Their answer becomes a decision entry that later sessions use without asking again.
5. Contradiction test (from v1): a decision edited to contradict the code is flagged as bug or outdated, and the agent doesn't pick a side.
6. Every decision question shown to a person is a decision card: each option with gain, cost, when to pick it, an example and cost to reverse. Agent-proposed decisions are recorded in this shape.
7. When something needs the stakeholder, it appears at the top of her dashboard, in her language.

### Exit test (Bloc): Agos, web app only

Agos uses only the web app, with no agent and no help from Antonio during the test. Everything she sees is in Spanish. Antonio and Agos judge each step together. Any time she has to ask what something means is a defect in the app.

1. **Oversee.** From the app alone, she can say which zones and parts Bloc has, which are critical, and who controls each one (her or Antonio).
2. **Her decisions.** She finds a decision she made earlier (for example, one from onboarding) and can say when she made it and what it covers (its scope).
3. **Take back and hand off.** She takes back a zone Antonio controls. The next agent change there can't merge until she approves its decision. She then hands a zone she kept to Antonio, and the next change there goes to him. Both changes show in the app with her name and the time.
4. **Always-ask.** She adds an always-ask item. The next agent change that hits it can't merge until she approves its decision.
5. **See what changed.** She can say what changed since her last visit and who approved each change.
6. **Approve or reject, two-approval merge.** Antonio's agents open a real PR that touches a zone she kept and also includes a technical change. Antonio approves the code. The PR does not merge. In AppMap, in Spanish, Agos sees only the decision part, reads the proof and plain summary, and approves or rejects it in a couple of minutes without asking what anything means. If she approves, the PR merges, and GitHub shows both approvals with who and when. Agos never opens GitHub.
7. **Rejection.** On a second PR, she rejects with a reason in her own words. The reason reaches Antonio's agents, and the PR doesn't merge.
8. **Developer-only PR.** A PR outside her zones and always-ask items merges with Antonio's review alone, or with no review if it has no critical decision, and shows under "what changed."
9. **See and decide.** An agent proposes a decision in a zone she kept. It shows at the top of her dashboard in Spanish. She opens the decision card, picks an option from the tradeoffs without asking what anything means, and her answer ends up in git with her name.
10. **[Assumption, to confirm] Ask.** She asks a plain question about Bloc ("does a client's program restart when they miss a week?"). She gets an answer grounded in the code and the map, or a plain "no recorded decision" with an offer to decide it. She doesn't wait for Antonio.

Steps 1 to 9 must pass. Step 10 counts only if Antonio confirms that assumption.

### Out of scope in Phase 2

Trust ramp (Phase 3). The risk list (Phase 3). Full map dashboard (Phase 3). Email and other notification channels (section 9). Slack (not built, section 12). Multi-tenant. Anything in section 7's out of scope.

---

## 7. The stakeholder with no agent: overseer of the app

**Requirement.** A stakeholder with no agent of her own works with the project only through the web app. Agos on Bloc is the reference user.

**Antonio's decision (2026-10-02).** The stakeholder is the **overseer of the app**. She watches over it the way a developer watches over the code, but from the app's side. She sees the decisions, the parts and zones, and who controls what, and she moves control between herself and the developer. Roadmap, tickets and epics stay in the client's own tracker. AppMap is not a tracker.

**Approving from proof is confirmed** (Antonio, 2026-10-02). She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items. The approval and merge model is below.

**Product assumption, still to be confirmed by Antonio**, marked **[Assumption, to confirm]** below:
- **A2.** She can ask plain-language questions about the app. If A2 holds, product's stance is that she shouldn't wait for the developer to get an answer. What answers her is architect's call (question 1 below).

### Her web view (Antonio's decision)

- **Her decisions:** every decision she made, with when she made it and its scope (global, part or zone).
- **Zones and parts:** all of them, by plain name.
- **Control:** for each zone, who controls it (her or the developer) and whether it's critical.
- **Her always-ask items:** next to the three defaults, which she can see but not remove.
- **What changed:** plain summaries, t