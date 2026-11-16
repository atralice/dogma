# AppMap Product Specification

**Status:** Sections 1 to 3 approved by Antonio on October 12, 2026 (D-46). Sections 4 to 14 are the specification of October 4 to 8. Where they conflict with sections 1 to 3, sections 1 to 3 win. They are cut down as the prune lands.  
**Author:** Product  

Examples are from AppMap or made up. None come from a client.

---

## 1. What AppMap is

**AppMap is rails for agents, generated from the code, and one window where a person who reads no code sees what the app is, what changed and what needs them.** (Cost and speed left with #175, D-175-2: the cost of each change is in its pull request.) Agents do the work and the analysis. The tracker owns the future.

Antonio's framing (2026-10-12): "like Ruby on Rails, but agents on rails". Agents build so fast that it is hard to keep track of what you are building, and easy to derail. The rails make agents faster on the code (to benchmark: the same ticket, a fresh agent, with and without `.map/`), and they keep a person in control without reading it.

Two jobs (D-181-5: the registry left with the tools catalog):

| # | Job | What it is | Where it lives |
|---|---|---|---|
| 1 | **Rails** | The map, control, decisions, proof and prompt templates. An agent generates them from the code. | Files in the repo, the CLI and the skills. Free. |
| 2 | **Window** | The app map at the centre. What changed with its proof, what needs you, decisions, control, and tickets from the tracker. | Hosted. Paid. |

### Who it's for

**One user.** A person who builds with agents and does not read code. Developer, designer and product owner are one person now (Antonio, 2026-10-12: "I don't read code anymore, I don't think anyone will read code in the future"). The bottleneck moves from making to judging: what to build, whether what came back is right, and who owns the consequences.

**An outside stakeholder is the same user with fewer areas.** A client, for example, opens the same window. `control.yaml` says which areas each person decides. There is no second app and no second view (Antonio, 2026-10-12: "same windows").

**How it sells** (product's proposal, as is free and paid in the table above). The rails are the lesson: the onboarding skill runs on the person's own repo and ends with their app mapped. The window is what they pay for, because it has to run somewhere. The first sale is a test: run the onboarding on a repo with its owner watching, and see whether they open the window the next day on their own.

## 2. Features that stay

Measured against section 1. Each line names its parts in the map, so the prune derives from this list.

### Rails: files in the repo, the CLI and the skills. Free.

- **The map** in `.map/`: surfaces, features, flows, nodes and zones, modules, control, sources and decisions. Module: map-files.
- **Onboarding.** An agent generates the map from the code, proposes the first round of control and adds the AGENTS block. Parts: onboard-skill, agents-block.
- **Control.** Critical marks, who decides each area, the always-ask floor. An agent records a proposal and keeps going, on every ticket (D-185-2). The control hook runs `map hook` before each edit, from the repo's own `.claude/settings.json`. Parts: map-check, control-hook.
- **Decisions.** Questions with answers, proposals from agents, supersede chains, links from every prompt and PR. There is no merge gate (D-80). A decision is about what the product does, not the technology that builds it: the decisions alone are enough to build the app again with another technology (D-77). A decision named to a person always carries its id, its title and its answer in one line, never a bare id (D-50, #163). Parts: map-gate, decisions-page.
- **Proof.** Tests, preview, screenshots and a plain summary in the PR description, from one template. Parts: proof-template.
- **Prompts.** AppMap's default prompts for one ticket, several tickets (D-145-1) and after review. No repo copies and no workflow file (D-183-5, D-183-9). Parts: ticket-prompt.
- **Validate.** The map is checked on every PR. Parts: map-validate.
- **Local preview**, internal, so agents can take the screenshots for proof. Parts: local-preview.
- **UI gallery**, internal and deployed, to iterate on designs and the map examples. Its unused components stay for later use (Antonio, 2026-10-12). Parts: component-gallery.

### Window: hosted. Paid.

- **Sign in** with GitHub, or with an invitation link for a person who has no GitHub account. One window for everyone. Roles differ only by the areas each person decides. An invited person opens the Map, the feature pages, Decisions and Control (D-172-1). Parts: sign-in, preview-sign-in.
- **Home is the app map.** The decisions hang off its nodes, and the map has the whole screen. Needs you (one list, each item with its age, D-185-1) and what changed with its proof and who approved it are on the Inbox tab. The stakeholder sees only her decisions, with no GitHub links. Parts: map-page, developer-dashboard, github-sync.
- **Feature pages**, in user words: what it does, who decides it, its flows and its decisions. No code: no files or modules (non-goal 3). Flows have no page: the map draws them (D-181-1). Parts: feature-page.
- **Decisions page** and one page per decision. Answer in the app. The answer is posted on the PR and the agent writes it into the file. Parts: decisions-page.
- **Control page.** People, who decides each part and module, always ask. The stakeholder takes back or hands off an area, marks it critical and adds always-ask items; Send to the developer opens a GitHub issue (D-95-1). Every change becomes a prompt or a GitHub issue, never a write to git. Parts: control-page, edit-as-prompt.
- **Tickets**, read from the tracker with its own labels. Pick one or several tickets (one prompt, one branch and one pull request, D-145-1), edit the prompt, hand off. AppMap guesses the parts of a ticket from its text (D-183-2). No batch names or lanes. Parts: ticket-prompt.
- **PR previews and branch decisions.** A pull request preview shows the map of its branch, and a decision page opens a proposal from its branch (`?branch=`, D-145-2). There is no branch picker (D-179-1). Parts: decisions-page.
- **Theme toggle**, internal. Parts: theme-toggle.
- **Database, webhook sync and rebuild**, internal. The database holds IDs, counts and times only, and can be rebuilt from git and GitHub (4d). Parts: database.

### What leaves

Everything not on the list above. As of 2026-10-12:

- Pulse, trends and the activity calendar on the home page.
- The Implementation lanes, the old map canvas and the map-graph code. One map only (section 3, item 4).
- Module, surface and role pages. They become details on the map.
- `docs/HANDOFF.md`. The four idea issues (#49, #107, #128, #141) were built and closed on 2026-10-12, so nothing to close.
- The E2E dashboard: the E2E tabs, the coverage count and the e2e-review flow (D-47). The `tests` fields in the map stay, so D-25 and D-26 stand.
- The `map connect` companion: the pairing, Hand to an agent and the local checks (D-48). Open in Claude Code and Copy prompt stay.

As of 2026-10-18 (#172):

- The Product page, with its flow cards and the Behind the scenes list (D-172-2). The home is the map.
- The Overseer view (D-172-1). Who decides each part is on the Control page, and Needs you is on the Inbox tab. Her decisions has no list of its own: the Decisions page lists the answers.
- The Copy agent pack button on the feature page.

As of 2026-10-18 (#175), the bare minimum that helps people and works for agents:

- The Claude Code plugin, its MCP server and the appmap-work skill (D-175-1). The control hook runs from the repo's own settings, and the onboarding skill stays.
- Usage collection: `map usage`, `map step` (D-175-3), the usage endpoint, Agents running now, ticket picks and I stepped in (D-175-2).
- The Measure page (D-175-2). The usage table in the proof of each pull request stays.

As of 2026-10-18 (#177):

- The technical layer of the app map, the files and modules in its details and inside an opened action, and the Entry row and Modules panel of the feature page (D-177-1). Non-goal 3: no code views for people.
- Feature actions: Ask about this, Suggest a change and Hand to an agent (D-177-2). A change that goes against a decision is caught in the pull request (D-177-3).
- `map pack` (D-177-4). Agents work from the files, the AGENTS.md block and `map check` (D-53).

As of 2026-10-19 (#179):

- The branch view: the branch picker in the top bar, the branch bar and the window on another branch (D-179-1). Needs you lists the decisions on open branches, and each pull request has its preview.

As of 2026-10-19 (#181):

- Flow pages (D-181-1). The map draws each flow as a line.
- `map decisions --prompt` and Decide with an agent (D-181-2). People answer in the app.
- The Changes panel of the feature page (D-181-3). What changed on the Inbox tab stays.
- The tools catalog: `.map/tools.yaml`, `map doctor`, the Tools and Proof panels on Control (D-181-4). The proof template asks which tests ran. AppMap is rails and a window, with no registry (D-181-5).

As of 2026-10-19 (#183):

- Setup requirements: `.map/requirements.yaml`, the Setup panel with its Check and Set up prompts, and the import of GitHub Actions names with its drift list (D-183-1). The env names live in the app's `.env.example` and README.
- Grooming and the Map parts section (D-183-2), the not-in-the-ticket flag (D-183-3) and its proof line (D-183-4).
- Repo-owned prompt templates: `map prompts` and `.map/prompts/` (D-183-5 to D-183-8). Every repo uses the defaults.
- `.map/workflow.yaml` and the step list in the work prompt (D-183-9, D-183-10).

As of 2026-10-19 (#185):

- The Waiting on you strip: Needs you is the one list of what waits, each item with its age (D-185-1).
- Important tickets: the mark, the involved prompt and "on an important ticket, stop and ask" (D-185-2). On ASK an agent always records a proposal and keeps going.
- `map decisions` (D-185-3). Agents read `.map/decisions/`, and people use the Decisions page.

## 3. Non-goals

For future decisions. A proposal that does one of these goes against this section.

1. **Not a tracker.** No tasks, statuses, priorities or roadmap. The tracker owns the future. AppMap reads it and shows its labels as they are.
2. **No data of the app, ever.** The map holds names only. AppMap never stores, queries or charts a source's data. Analysis runs in the person's agent and ends as a decision.
3. **No code views for people.** No diffs, file paths, module pages or coverage by file in the window. Agents read the files.
4. **One map.** One visualization of the app. A second view of the same thing is a prune, not a feature.
5. **No collectors.** AppMap collects no usage data (D-175-2). A new event type, chart or metric is a decision. No targets, scores, rankings or benchmarks of people.
6. **No orchestration.** AppMap does not start, schedule or run agents. It hands a prompt to the person's own agent, and a person presses Enter.
7. **No required plugin, MCP server or CLI.** Plain files are always enough.
8. **No process.** No steps or states a team must follow. It works the same when a step is skipped.
9. **No invented reasons.** Agents propose. Only a person answers, in their own words.
10. **No secrets anywhere.** Names only, in the map, the database, events and logs.
11. **No auto-merge.** A person merges from proof, even one who reads no code.
12. **One window, not one per role.** An outside stakeholder sees the same window with fewer areas.
13. **No second customer before the first works.** No multi-tenant, no Linear or Jira writes, no translation, until one person outside this repo runs it end to end.
14. **No channels.** In-app only. No Slack, no email, no desktop app.
15. **No docs about how the code works.** The code is the documentation. The map only helps agents search it.
16. **No new setting without a decision.** Zero config first. An env var or an option is a decision, not a default.
17. **No bare decision ids for people.** A person does not remember what D-43-1 was. Every mention refreshes the memory: id, title and answer in one line (D-50).

---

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

**Antonio's decision (2026-10-04).** AppMap gets a database for derived state, measurement, an optional plugin for the agent tools, and a local companion. Notifications are in the app only. No Slack.

**Done.** Phase 1b (database, GitHub sync, inbox, dashboard, plugin, measurement, `map connect`) shipped in PR #124. The stakeholder pieces of Phase 2 are in progress (#93 to #96).

**Next.** Antonio's themes of 2026-10-07, in his order. Decision links (step 2) came on 2026-10-08 in the place of "fewer decisions"; that position is Claude's proposal.

| Step | What | Section | Phase |
|---|---|---|---|
| 1 | Flows first: AppMap's own `.map/` gets six flows and marks its other features internal. Then `map validate` checks flow-or-internal, and the repo home shows flows in user words, with features, zones and surfaces one click deeper (#148). | 5a | 1 |
| 2 | Decision links: every decision that a prompt, a PR or a page names is a link to its page in AppMap (#147). | 6c | 1b |
| 3 | Grooming: a grooming prompt scopes a ticket (goal, map parts, importance, warnings). The result stays in the tracker. | 5g | 1 |
| 4 | Batch build: several tickets on one branch and one PR, commits grouped by ticket. Replaces the stacked PRs (#146). | 5k2 | 1 |
| 5 | Refine before handoff: the prompt is editable before Copy or Hand to an agent. | 5k2 | 1 |
| 6 | The stakeholder web app: finish Phase 2. | 6, 7 | 2 |

**Later** (section 9): environments and ticket stages (5f), and learning from outcomes (5k2).

Phase 1 work that isn't done yet continues in parallel. The manual environment requirements list (5e) is part of Phase 1. Phase 3 (section 8) comes after Phase 2. A native desktop app is not planned (section 9).

## 4d. Data: what lives where

**The rule.** The repo is the source of truth. Anything a person decides ends up in git. The database holds only state derived from git and GitHub, plus operational state. We can delete the database and rebuild it from git and GitHub at any time, and no decision is lost.

| Where | What | Why there |
|---|---|---|
| **Repo** (`.map/`) | Features, surfaces, zones, owners (people by name and role). Decisions: questions, proposals with their options, answers and refusals, append-only. Control: critical marks, delegation, always-ask items. Tooling catalog and environment requirements, by name only. | Agents read plain files with nothing installed. Every change is reviewed like code. |
| **GitHub** | PRs, commits, reviews, checks and issues. Proof bundles on PRs. Who approved each PR, and when. The usage summary of each PR (5h). | GitHub is evidence and the record of who approved what. |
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

- **Flows:** what a user can do, in plain language. The repo home shows flows first. Each flow lists its steps (features), in user words. AppMap's own map will have six flows (#148): Onboarding, Send work to agents, Answer decisions, Review and merge, Control, Understand the product.
- **Features:** the pieces a flow is made of. Each has a plain `reach` ("Trainer app, open a client, then Programs") and pointers to where it starts in the code.
- **Zones:** areas of the code, with path pointers and what depends on what. Zones and surfaces are one click deeper than the flow view.
- **Internal features.** Some features are not a step of any user flow: the database, a local preview, a component gallery. They are marked internal and are listed under "Behind the scenes" on the home screen.

What the onboarding skill does:

1. **Draft.** It reads the repo and drafts flows, features and zones with pointers.
2. **Validate.** It checks that every pointer resolves, every feature is a step of at least one flow or is marked internal (D-172-2; the check turns on only after the map has its flows and internal marks, #148), and that features are either present in the code or deprecated (being phased out, and hidden). Validate also checks for drift: a feature whose files no longer exist is an error. Code that no feature points to is shown as "not mapped yet," which is a normal gap and not an error.
3. **Checked versus guessed.** It lists what it verified in code and what it assumed (an idea from a kloss_xyz post). Guesses about the map's structure (is this one feature or two, where does X start, which flow does this feature belong to) become a short list of questions the developer answers or snoozes in the session.
4. **First round of control** (5b).
5. **Config block.** It adds a short marked block to `AGENTS.md` or `CLAUDE.md` that points agents to the map, the critical marks, the tooling catalog and the proof loop. It never commits or pushes.

Onboarding asks no business-rule questions up front. Those are captured when they come up during work (section 6c).

**Owners** are people, not GitHub handles, and never come from CODEOWNERS. A missing owner is a normal, visible state, not an error.

**Compact pack.** For one feature, a short readable slice: the flows it is a step of, reach, entry points, zones, whether it's critical and who decides, which always-ask items apply, applicable tools, how to produce proof for it, and any recorded decisions ("no decision recorded" if none). It's readable with nothing installed. `map pack <feature>` prints it compactly, with JSON as an option.

### 5b. First round of control (part of onboarding)

Before agents start, the stakeholder's first calls are recorded:

- **Critical marks.** Which parts or zones are critical. The agent proposes candidates from the code (payments, auth, user data) as guesses. The stakeholder confirms or changes them.
- **Delegation.** For each critical area: the stakeholder decides, the developer decides, or off limits (agents don't change it). Everything not critical is decided by the developer.
- **Always-ask floor.** Two defaults are always on: contradicting a recorded decision, and deleting or exposing user data. An app that handles money adds an item for it (D-54). The stakeholder can add their own items (a made-up example: "anything that changes what members see on their workout screen").

In Phase 1 the stakeholder doesn't have the web app yet. The developer walks through the agent's proposal with them and records their answers, each attributed to the stakeholder ("critical: marked by Agos on 2026-10-05, recorded by Antonio"). In Phase 2 the stakeholder views and changes these in the web app herself, including un-marking an area she kept, which hands it back to the developer.

**Enforcement in Phase 1** (Antonio's decision, 2026-10-04).
- Agents read the marks, delegation and floor before acting. They refuse off-limits areas.
- **A critical decision** is one that contradicts a recorded decision, deletes or exposes user data, touches a critical area, or hits one of the stakeholder's always-ask items.
- **Three cases:**

| Case | During work | Before merge |
|---|---|---|
| **The change touches nothing critical** | The agent works until the PR is ready. | The developer reviews and merges. |
| **Critical, ticket not `important`** | The agent doesn't stop. It makes its best call, keeps going, and records each call as a proposal (6c). It doesn't record calls that aren't critical: those go in the PR description. | The person who decides that area commits or refuses each proposal. Then the developer merges. |
| **Critical, ticket `important`** | The agent works in involved mode (#43): it writes a plan and waits for the OK. It stops and asks before each critical decision, and continues when the person decides. | The developer merges. |

- **No merge gate (D-80).** An open proposal stops no merge. The plans and the decisions live on the blueprint, apart from the code (D-78), so a code change cannot change an answer. An agent holds only a change whose proposed option is hard to reverse, until the answer is there (D-79).
- **A human always merges.** No auto-merge.
- **The stakeholder decides her areas.** In areas the stakeholder kept, and on always-ask cases, she answers the proposals. In Phase 1 the developer gets her call and records it as hers. The stakeholder is never blocking during work.
- **Where `important` comes from.** The developer marks a ticket `important` on the Tickets page, or with a label in the tracker. AppMap puts the flag in the prompt it gives the agent.
- **This changes the control hook.** Today ASK stops the agent (`map check` and AGENTS.md). In case 2, ASK records a proposal and the agent keeps going. Only case 3 still stops (migration in section 14).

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
- The web app can't see the developer's machine, so by itself it shows no "present or missing" status. With the companion (5l), the page shows the result of the last local check, with the machine and the time, and never a value.

**Later in Phase 1b (build step 4): import names automatically**, so names aren't typed by hand:
- **GitHub Actions secrets and variables, first.** The GitHub API returns secret names only. Import the names and mark them "CI".
- **Later, if needed: Vercel and Railway.** Same rule: names only, never ask for decrypted values, drop any value the API returns.
- Imported names appear as drafts. The owner adds descriptions and confirms them. A name a provider has that the map doesn't, or one the map has that no provider has, shows as drift.
- If a provider API returns a value, AppMap drops it in memory. It never writes, logs or sends it. Imported names are stored in the database (4d).

### 5f. Environments (later)

Deferred (Antonio, 2026-10-08). What we know for when it comes back:

- **Stages need no setting.** Railway already writes GitHub Deployments for each PR (`appmap / appmap-pr-N`) and for production (`appmap / production`). AppMap can show "preview" and "live" for a ticket from them, with nothing declared.
- **The link needs one field.** A deployment's `environment_url` points to the Railway dashboard, not to the app. An "Open preview" link needs a URL pattern in the repo, for example `web-appmap-pr-{N}.up.railway.app`. That's a new setting, so it's a decision when the work starts.
- **No staging today.** AppMap has production and per-PR previews only.

### 5g. Grooming

**Goal.** A grooming step before tickets go to agents helps write and scope tickets, so the work is clear and the ticket is neither too big nor touching a critical area without warning.

**What grooming produces.** For each ticket:
- **Goal:** what done looks like, in one sentence.
- **Map parts:** which flows, features and zones it touches.
- **Importance:** whether it needs the `important` flag (for example, because it touches a critical area or could break something users depend on).
- **Warnings:** when the ticket is too big (suggest splitting into two or three smaller tickets, each with its own goal), or when it touches a critical area (expect proposals, or consider marking the ticket `important` so the agent stops and asks).

**How it works.**
- **Grooming prompt.** On the Tickets page, when one ticket is picked, the Work prompt panel offers Groom next to the build prompt. The ticket rows get no new button. It builds a grooming prompt that the developer hands to their own agent. The agent reads the ticket and the map (flows, features, zones, critical marks) and proposes the result in the session.
- **The result goes back to the ticket.** When the developer agrees, the agent writes the result into the issue body and adds the `important` label if it applies. AppMap reads it from there: the map parts in the result replace the parts that AppMap guesses from the ticket text today.
- **Refine before handoff.** The developer can edit the grooming result or ask their agent to tighten the goal before the ticket goes to the builder agent.
- **Nothing stored in AppMap.** Groomed tickets stay in the client's tracker (GitHub issues today). The web app never writes to the tracker: the developer's agent does. AppMap writes nothing to its own database except ticket IDs when the developer picks them.
- **No "groomed" state in AppMap.** AppMap adds no step and no status that a team must follow. A team marks a ticket ready its own way: a label in GitHub, the Todo status in Linear, or nothing. The Tickets page shows the tracker's own labels as they are. Today that is GitHub labels only. Linear statuses and labels can be shown the same way later, with no change to the rule.

**Grooming is optional.** A developer can skip grooming and hand a ticket straight to their agent. Grooming helps, but isn't required.

Grooming fits with the existing Tickets page and the prompt templates (5k2). The grooming prompt is one of the templates AppMap generates.

### Acceptance criteria

1. A developer pastes one prompt into Claude Code or another supported agent and gets a first map of flows, features and zones, with no AppMap CLI installed.
2. Every pointer resolves, every feature is a step of at least one flow or is marked internal, every feature that's present has a `reach`, and features are marked either present or deprecated (hidden).
3. The skill produces a checked-versus-guessed list. Onboarding questions cover only the map's structure, and none asks something a two-minute code search answers.
4. Critical marks, delegation and the always-ask list (three defaults plus the stakeholder's own items) are recorded, each with who made the call and when.
5. Agents refuse off-limits areas. They stop during work only on `important` tickets. Otherwise every critical decision is recorded as a proposal, and each proposal gets an answer before the merge (a CI check enforces it when the developer adds the merge gate) from the person who decides that area. In areas the stakeholder kept and on always-ask cases, that's the stakeholder.
6. A human merges every PR. Nothing auto-merges.
7. The tooling catalog lists every database, environment, deploy, review and screenshot tool found in code, by name only, each granted or missing, with who may use it. Validation fails on any credential-like value.
8. `map pack <feature>` returns the compact pack, including the flows it is a step of, criticality, delegation, always-ask items, tools and proof steps.
9. Every finished change carries tests, a preview (or why there's none), screenshots for visible changes (or why there are none), and a plain summary. Every approval records who approved it.
10. An agent never writes a reason for a behavior without a person behind it.
11. The owner can declare env variables, databases, CLIs and other dependencies, each with a description, an owner, and required or optional. The Control page lists them, and every item has Check and Set up prompts. Check all exists.
12. No secret value is stored in the map or shown in the web app. Validate fails on credential-like values.
13. A grooming prompt helps scope tickets: goal, map parts touched, importance, and warnings for too-big tickets or critical areas. The developer's agent writes the result into the ticket, and AppMap stores none of it.
14. Someone who has never seen the code can say what the app does from the map's home screen (the flow view) in a couple of minutes.

### Exit test (AppMap): Antonio can confidently start calling agents

Phase 1 passes when all five parts pass.

**A. First round of control is in place.** AppMap's critical marks, delegation and always-ask items are recorded, each with who and when (Antonio recorded them on 2026-10-03). A fresh agent session asked to change something in a kept area doesn't stop. It records its call as a critical proposal, and the PR can't merge until the decider answers it. The same happens for a change that hits an always-ask case. Asked to touch an off-limits area, it refuses. On a ticket marked `important`, the agent writes a plan, waits for the OK, and stops and asks before a critical decision.

**B. The small change.** In a fresh session, Antonio asks for a small, non-critical change in plain product terms, without saying where anything lives. A made-up example: "show when each decision was answered on the Decisions page." Pass when:
- the agent finds the right code with no paths from Antonio, and it follows or flags the recorded decisions, which comments in the code name (D-53),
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

> Removed with #175 (D-175-2), except the usage table in each pull request's proof. Kept here as history.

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
- No targets. The numbers are for the developer to choose how to work (section 3).
- No new tracking chores for Antonio.
- The same track record feeds the trust ramp (8c).

### 5i. Database and GitHub sync

- **Postgres on Railway** for derived and operational state only (4d).
- **GitHub sync.** The GitHub App receives webhooks for PRs, pushes, checks, reviews and issues. AppMap attaches each PR and commit to the parts and zones it touched. Changes made outside the proof loop appear in "what changed", marked "no proof attached." Git is evidence, not the source of decisions.
- **In flight.** A feature is in flight when an open PR touches its zones. This is derived from the sync and never stored as a work status.
- **One decisions inbox across branches.** Proposed decisions from every open branch appear in one list, each linked to its branch and PR. Nobody has to open a branch to find them. When the branch merges or closes, the item resolves. The branch view (#37) still shows each branch's own map.
- **Rebuild.** A command deletes the database and rebuilds it from git and GitHub.
- A repo without sync still gets everything that works from plain files.

### 5j. Notifications and the product-person loop

- **In the app dashboard only, for now** (Antonio's decision, 2026-10-04). No email, no Slack. Other channels are parked (section 9).
- **Needs you.** When a decision or an approval waits on a person, it appears at the top of their dashboard, with a count, as a decision card. When a stakeholder answers a decision in AppMap, the answer appears in the developer's dashboard inbox as an item like "Agos answered D-43-1, send to your agent", with a one-click hand-off of the after-review prompt.
- **What changed.** The PR summaries merged since their last visit, grouped by feature. Each PR carries its own summary, written by the agent that did the work and checked in review. Nothing is generated when the page opens, and there is no weekly summary. A change pushed outside the proof loop shows its commit messages, marked "no proof attached, no summary."
- Dogfood first on Antonio, as the product person. The stakeholder gets the same in Phase 2.

### 5k. Plugin and MCP layer (optional)

> Removed with #175 (D-175-1). Kept here as history.

- **One AppMap plugin, for Claude Code first.** Codex and Cursor wait until we see how it works (Antonio's decision, 2026-10-04).
- **It carries:**
  - the onboarding and work skills;
  - the control hook (Claude Code has it today);
  - a small AppMap MCP server: get the pack for a feature, list decisions waiting, propose a decision, check files against control, get control for a path, and get the proof template. It writes proposals only, as today;
  - the usage events for 5h.
- Where an agent tool can show a small UI from MCP, the plugin shows the decision card (6c) there.
- Distribution: a private plugin marketplace.
- **Optional, always.** Plain files stay the source of truth and stay enough. An agent with no plugin, in any tool that reads `AGENTS.md`, works from `.map/` and the config block. No acceptance criterion of Phase 1 needs the plugin.
- The plugin doesn't start, schedule or run agents (section 3).

### 5k2. Per-project agent workflows and prompt templates

Each project defines its own agent rules and prompt templates. They replace the hard-coded "Done means" from the prompt templates and enable batch build and refine steps.

**What workflows and templates define.**
- **Done means.** What the agent must finish before the work is ready.
- **How to open a PR.** What to include in the PR description.
- **After-steps.** Steps the agent runs after the main work is done, as part of the same session. Example after-steps: a vercel-best-practices pass, then a cleanup pass. After-steps run inside the developer's own agent session, so they don't conflict with section 3: no orchestration, no scheduler, nothing runs on its own.
- **Verification.** How to verify the change works.
- **Tests.** Which tests to add for new behavior.

**Prompt templates.**
- **Single ticket:** the prompt for one ticket.
- **Batch build:** the prompt for several related tickets, built together on one branch with one PR. The tickets go in the order the developer picked them. Commits are grouped by ticket, each commit message starts with its ticket number, and the PR description has one section and one "Closes #N" for each ticket. Decisions follow the same rule as one ticket (5b). On the Tickets page, every ticket in the batch shows the same PR. There are no batch names or batch lanes.
- **Involved mode:** the prompt for `important` tickets, where the agent stops and asks before critical decisions.
- **After review:** the prompt that takes review feedback and applies it to the branch.
- **Grooming:** the prompt that scopes a ticket before handing it to the builder (5g).

**Refine before handoff.** AppMap shows the prompt in an editable box before Copy or Hand to an agent. The developer can change it, or ask their agent to tighten it. Edits apply to this handoff only and aren't saved. This applies to all templates.

**Learning from outcomes (later).** Once measurement (5h) has enough data on rework, step-ins and first-pass rate, AppMap can suggest a change to a template, and a human accepts it. Not now: the data isn't there yet.

**Where they live** (D-145-5, Antonio's decision, 2026-10-08). In files in each project's repo, versioned with its code and changed through review. AppMap reads them. They're never stored in Postgres. How a project starts from AppMap's default templates, and how it gets later changes to them, is architect's call (section 14).

**How they're built and shipped.** Workflows are built interactively in Antonio's skill library project and shipped as skills through the AppMap plugin (5k). Plain files in the repo still work without the plugin.

**Dogfood.** AppMap defines its own workflow and templates first, and Antonio tests them on his own work. Bloc gets them later, when tested (section 4).

**Batch build replaces stacked PRs** (D-145-1). Antonio's decision (2026-10-07, confirmed 2026-10-08): stacked PRs (one PR per ticket) proved hard to manage. The new rule is one branch and one PR for multi-ticket work, with commits grouped by ticket. This reverses the 2026-10-05 decision to drop batch build.

**Dropping a ticket from a batch** is best effort. Commit groups can be reverted while the branch is young. After main is merged in, or when a fix spans two tickets, the agent removes the ticket's changes by hand and says so in the PR.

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
- It puts the prompt into the agent only when a person clicks. The developer presses Enter to run it. No automatic triggers, no schedule, no queue of its own (section 3).

### Acceptance criteria (Phase 1b)

1. Postgres runs on Railway and holds no text derived from the client's code. After a full delete and rebuild from git and GitHub, the inbox, "what changed", the in-flight list and the metrics from PRs are the same.
2. Every merged PR in a synced repo appears under the parts and zones it touched. Ones without proof are marked.
3. Proposed decisions from every open branch appear in one inbox, without opening a branch.
4. When a decision waits on a person, it appears in their dashboard. "What changed" shows every change since their last visit. Nothing is sent by email or Slack.
5. Every decision shown to a person is a decision card (6c).
6. The plugin installs in Claude Code. An agent without it still passes the Phase 1 tests.
7. Mission Control shows agents in parallel, throughput, ticket to merge (split), waiting on you, step-ins, rework, first-pass rate and usage, from real AppMap data, with usage from at least one agent tool. Usage from Claude Code is broken down by model and by kind of work, and includes the developer's own time.
8. With the companion, a click on "Hand to an agent" puts the prompt into the developer's agent tool (the developer presses Enter to run it), and Check all runs locally and shows its result on the Control page with no values.
9. Names import from GitHub Actions, with drift shown.
10. No secret value appears in the database, events or logs.
11. AppMap defines its own agent workflow and prompt templates: single ticket, batch build, involved mode, after review, and grooming. The templates are files in AppMap's own repo, and AppMap builds its prompts from them.
12. The batch build prompt builds several tickets on one branch with one PR, commits grouped by ticket, and one "Closes #N" for each ticket. Each ticket on the Tickets page shows that PR.
13. Every prompt is editable before Copy or Hand to an agent.
14. Every decision that a prompt, a PR description or an AppMap page names is a link to its page in AppMap (6c).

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

The Inbox tab (section 2). It has two parts:

- **Needs you:** PRs in zones she kept, and always-ask cases, waiting for her decision approval, each with its proof and plain summary (in her language). Decision questions only she can answer, from every open branch (5i), each shown as a decision card (6c).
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

When an agent hits a question mid-task that the code can't answer ("should archived clients still show in search?"), it doesn't stop, unless the ticket is `important` (5b). It makes its best call, keeps going, and records the call as a proposal, never as a decision. It records only critical calls (D-14). Calls that aren't critical go in the PR description, not in the decision log (D-145-3). Before merge, the proposal goes to whoever decides that area: the developer, or the stakeholder in her inbox. On an `important` ticket, the agent asks in the session instead. The answer becomes a decision entry with what, why (or "confirmed by"), who, when, and scope (global, part, or zone). v1's rules carry over: agents never invent a reason, "intentional" without a reason is recorded as a confirmation, and only the global owner (the stakeholder on Bloc and on client projects) confirms app-wide decisions. Later agents read the decision before touching that area.

**How an answer reaches the branch** (Antonio's decision, 2026-10-04). The person answers in AppMap. AppMap posts the answer on the PR as a review comment under its own identity, so GitHub holds the record at once. The agent only writes the answer into the decision file once the developer sends it the "after review" prompt (#43) and presses Enter, because AppMap doesn't start agents on its own (section 3). Until then the CI check stays red. The answer shows in the developer's dashboard inbox as an item like "Agos answered D-43-1, send to your agent", with a one-click hand-off of the after-review prompt. Only the agent writes to its branch, and the web app never writes to the repo. A refusal goes back the same way and tells the agent what to change.

**Decision ids** (Antonio's decision, 2026-10-04). A decision raised during a ticket is named `D-{ticket}-{n}`, for example `D-43-1` for a GitHub issue or `D-ENG-123-1` for a tracker key. Two branches can't make the same id. The entry also has `raised_in`: the URL of the ticket that raised it. A decision with no ticket (onboarding, or recorded by hand) keeps the plain `D-n`. Existing ids don't change. `uid` stays the identity that `supersedes` points to. `follow_up` stays as it is: the ticket for the code change that comes after an answer.

**Decision links** (D-145-2, Antonio's decision, 2026-10-08). Every decision has a page in AppMap at `/r/<owner>/<repo>/decisions/<uid>`. The link uses `uid`, because the D-number can change (D-16). For a proposal on a branch, the link adds `?branch=<branch>`. When that branch no longer exists (merged or closed), the page shows the decision from the default branch, or says that the branch closed without it, so links in old PRs keep working. The page shows the question, the decision card, the answer or proposal, who and when, `raised_in`, `follow_up`, and what it supersedes.
- **Wherever a decision is named, it's a link.** The text shows the id and the link opens the page: `[D-14](<AppMap>/r/atralice/appmap/decisions/<uid>)`. This covers the prompts AppMap builds, the PR description, the comments AppMap posts on a PR, and every AppMap page.
- **Used, not only recorded.** The PR description lists the decisions the agent applied (read and followed) and the ones it recorded, each as a link.
- **The prompt carries the address.** The web app puts its production address in every prompt it builds, also when the prompt is built from a PR preview, because the links outlive the preview. In production that's the address the app already uses for sign-in (`NEXTAUTH_URL`). A preview already has production's address for its sign-in handoff (`AUTH_BASE_URL`). The agent copies links from the prompt. No new setting. Without an AppMap prompt (the CLI on its own), `map decisions`, `map pack` and the gate print the id and the file path.

**Contradictions.** A behavior that contradicts a recorded decision becomes a question ("bug, or outdated decision?"), and the agent never picks a side.

**Decision cards.** Every decision question shown to a person shows its options side by side. For each option:
- **Gain:** what you get.
- **Risk:** what can go wrong with this option.
- **Example:** what it looks like in this app, in plain words.
- **Cost to reverse:** easy, some work, or hard, with one line on why.

The proposal also has one **verify** line: how we will know that the chosen answer worked (D-65).

The agent's recommendation is marked, with its reason. A made-up example, "Should archived clients still show in search?":
- **Hide them.** Gain: a shorter, cleaner search. Risk: a coach can't quickly find an old client's history. Example: a coach searches "Lucía" and sees only active clients. Cost to reverse: easy, it's a filter.
- **Show them, marked "archived".** Gain: history is one search away. Risk: longer results. Example: the coach sees "Lucía (archived)" at the bottom. Cost to reverse: easy.

**Agents record decisions in this shape.** When an agent proposes a decision, its entry in the decisions log has the question, the options with these four fields, its verify line, its recommendation, and the scope. The answer records which option was picked, by whom and when. Refused options are recorded as refused, with the reason, so agents don't propose them again. The Phase 1 minimal entry (what, why or "confirmed by", who, when) stays valid. Options are added when there were options. Agents still never write the reason for a behavior on their own: the card's tradeoffs explain the options, and only the person's answer becomes the decision.

**Scoring.** The v1 scoring skill (local, 0-to-1 against a rubric) becomes an optional helper for flagging changes in parts nobody marked. It isn't the main routing rule. Marks, delegation and the always-ask list are clearer to a non-technical stakeholder than a score.

### Acceptance criteria (in addition to section 7's)

1. A PR that touches a zone the stakeholder kept, or hits one of her always-ask items, is merged by the developer only once it has both the developer's code approval and her decision approval. Off-limits changes are refused with a reason.
2. Every other PR merges with the developer's review alone. It never waits on the stakeholder, and it appears under "what changed" with the developer's name.
3. GitHub shows who approved each PR and when, including the stakeholder's approval, and she needs no GitHub account.
4. A mid-task question the code can't answer becomes a proposal, not a decision, and reaches the right person before merge. Their answer becomes a decision entry that later sessions use without asking again.
5. Contradiction test (from v1): a decision edited to contradict the code is flagged as bug or outdated, and the agent doesn't pick a side.
6. Every decision question shown to a person is a decision card: each option with gain, risk, an example and cost to reverse, and the decision has one verify line (D-65). Agent-proposed decisions are recorded in this shape.
7. When something needs the stakeholder, it appears at the top of her dashboard, in her language.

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

Trust ramp (Phase 3). The risk list (Phase 3). Full map dashboard (Phase 3). Email and other notification channels (section 9). Slack (not built, section 3). Multi-tenant. Anything in section 7's out of scope.

---

## 7. The stakeholder with no agent: overseer of the app

**Requirement.** A stakeholder with no agent of her own works with the project only through the web app. On AppMap, the Phase 2 stakeholder is the reference user (section 4). Later, Agos on Bloc.

**Antonio's decision (2026-10-02).** The stakeholder is the **overseer of the app**. She watches over it the way a developer watches over the code, but from the app's side. She sees the decisions, the parts and zones, and who controls what, and she moves control between herself and the developer. Roadmap, tickets and epics stay in the client's own tracker. AppMap is not a tracker.

**Approving from proof is confirmed** (Antonio, 2026-10-02). She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items. The approval and merge model is below.

**Asking questions needs an agent** (Antonio's decision, 2026-10-04, closes A2). The web app doesn't answer questions about the app. A person who wants to ask uses their own agent, which reads the map and decisions like any agent. Agos has no agent, so she doesn't ask questions in Phase 2.

### Her web view (Antonio's decision)

Since #172 she uses the same pages as the developer (D-172-1): Needs you and What changed on the home, who decides and always ask on the Control page, and her answers on the Decisions page.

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
- **Proposals are always answered.** No step removes this: a decision with no answer can't reach main (5b). The proof is still attached, and the changes still appear in "what changed." A human merges every PR. Auto-merge is not planned for now.
- Any bad outcome (a revert, a rejected change, an incident traced to the zone) steps the zone back down.
- Always-ask items, the defaults and the stakeholder's own, never become autonomous.
- How much track record earns a step is open. The track record comes from the metrics in 5h (rework, reverts, first-pass rate per zone) and from Phase 2's approvals.

### Acceptance criteria

1. The dashboard shows flows (what users can do), features, zones, owners, critical marks, delegation, the always-ask list and decisions, with the inbox first. The home screen shows flows first, with features and zones one click deeper.
2. The developer can grant, revoke and see missing tools from the app, with names only and never secret values.
3. Every change without proof, or without the approval it needed, appears in the risk list.
4. The risk list shows only the defined reasons, each linked to its part and zone.
5. Each zone shows its trust level and the record behind it. Step-ups need the decider's confirmation, a bad outcome steps the zone down, and always-ask items always ask.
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
- Email and other notification channels. Later, not decided. Slack stays out (section 3).
- A native desktop app (Mac or tray). Not now. Reconsider only if the companion (5l) shows people want one. If so, wrap the existing web UI.
- Testing on Bloc (`atralice/gb`) with Agos as the stakeholder. When the product is stable enough (Antonio's decision, 2026-10-05).
- A Linear agent (answers "what does this touch?" inside Linear). Parked: not needed now (Antonio's decision, 2026-10-04). Tickets stay in the tracker either way.

Added on 2026-10-08:
- **Environments and ticket stages** (5f). Preview and live from GitHub Deployments, and an "Open preview" link.
- **Learning from outcomes** (5k2). Template suggestions once measurement has the data.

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

Moved to section 3, Non-goals (2026-10-12).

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
- Measurement: yes, to gather data and learn, including usage data from the agent tools (5h). No targets and no sweet-spot goal
- Ticket clock: starts when Antonio picks the ticket. The first commit marks when the agent starts (5h)
- Plugin and MCP layer: yes, optional on top of plain files, Claude Code only to start (5k)
- Local companion `map connect`: yes, architect designs it, built last in Phase 1b (5l)
- Notifications: in the app dashboard only, for now. No email (5j); other channels parked (section 9)
- Rebuild limits: a rebuild resets sessions, notification state and local check results. Login identities live only in the database, and people are invited again after a full rebuild (4d)
- Where the database runs: in our Railway account, also for client projects. It keeps the least data possible, and nothing derived from the client's code. Summaries are made locally (4d)
- Three cases: nothing critical, the agent works and a human merges; critical, the agent records proposals and a human answers them before merge; critical and `important`, the agent stops and asks. No auto-merge. An optional CI check blocks open proposals from main (5b)
- Answers reach the branch as an AppMap review comment on the PR, and the agent writes them into the decision file (6c)
- Decision ids: `D-{ticket}-{n}` with `raised_in` (the ticket URL). Plain `D-n` when there's no ticket (6c)
- AppMap may put a prompt into the developer's agent when a person clicks. The developer presses Enter to run it. No scheduling or automatic triggers (5l, section 3)
- Slack: no, anywhere (section 3)
- Decision cards: each option shows gain, risk, an example and cost to reverse, and the decision shows its verify line (6c, D-65)
- **Summaries for people with no agent** (2026-10-04, to try): when the PR is ready, the developer's agent writes the plain summary into the PR description, in English for now. The web app reads it from GitHub when it shows the page and stores nothing. No server-side agent is needed for summaries.
- **Language** (2026-10-04): English only for now, including the Phase 2 exit test. Translation comes later (4b)
- **A2, questions:** no in the web app. A person who wants to ask about the app needs their own agent (section 7)
- **Linear agent:** parked, not needed now (section 9)
- **Token counts on by default** (2026-10-04): token counts and cost tracking are on by default. Counts only, never prompts or code (5h)
- **Usage tracking rollout** (2026-10-04): usage tracking starts with Claude Code only. Codex, Cursor and Grok are added later, with their plugin, not earlier (5h)

Resolved on 2026-10-05:
- **Dogfood:** AppMap on itself. Every exit test runs on AppMap. Bloc is tested later, when the product is stable enough (section 4)

Resolved on 2026-10-07, refined on 2026-10-08 (PR #145):
- **Flows first:** the repo home shows flows (what users can do, in user words). Features, zones and surfaces are one click deeper. Every feature is a step of at least one flow, or is marked internal (5a, D-145-4). Since #172 the home is the map, and the flows are on the map (D-172-2).
- **Decisions stay as they are:** agents record only critical product calls as proposals (D-14, D-77). About three proposals for each PR is fine. No auto-accepted entries (D-145-3).
- **Decision links:** every decision named in a prompt, a PR or a page is a link to its page in AppMap. The prompt carries AppMap's address (6c, D-145-2).
- **Grooming:** a grooming prompt scopes a ticket. The developer's agent writes the result into the ticket (5g).
- **Batch build:** one branch and one PR for several tickets, commits grouped by ticket. Replaces stacked PRs (5k2, D-145-1).
- **Refine before handoff:** every prompt is editable before it goes to the agent (5k2). Templates live in files in each repo (D-145-5).
- **Deferred:** environments and ticket stages (5f), learning from outcomes (5k2).

**Remaining:**
- Who is AppMap's Phase 2 stakeholder: a person who doesn't read code and has no agent (section 4).

## 14. Open questions for architect

**Stakeholder (section 7):**
1. **Translation:** how what the stakeholder sees in her language (UI, answers, change summaries) relates to the English STE source. Is it translated on the fly or stored? How does her original-language input sit next to its STE record? How is drift between the two avoided? And how are STE rules checked on agent-written text?
2. Sign-in for non-technical stakeholders beyond the people who can read the repo on GitHub, still single-tenant. Users live in the database (4d).

**Rest of the product:**
3. **Map as heuristics:** the smallest shape for flows, features and zones that helps an agent find code, and what can be dropped from schema v3 and v4. How the repo home renders flows, and how a feature is marked internal (5a).
4. **Control records:** how critical marks, delegation and the always-ask list (defaults plus stakeholder items) are stored, attributed and read by agents before acting, and whether this replaces `caps.yaml` along with the tooling catalog (rev 3 proposes `access/`).
5. **Tooling catalog:** its shape, how names-only is enforced, and how agents in each harness discover and use entries.
6. **Proof loop:** where the bundle lives, how previews and screenshots are produced for AppMap and for a typical client, and what happens when a tool is missing.
7. **Approvals and merge (TBD, technical decision):** how the stakeholder's decision approval is recorded on the PR and triggers the merge without her having a GitHub account (options: AppMap posting "approved by Agos in AppMap" under its own identity, or a check run that branch protection requires; architect's call). Answers reach git as an AppMap review comment on the PR, and the agent writes them into the decision file (6c). Also how approvals tie to a specific proof, how a mixed PR shows her only the decision part, and how this works for repos not on GitHub.
8. **Decision capture:** how a proposal reaches the right person before merge (inbox, or the session on `important` tickets), how a refusal goes back to the agent to change the code, and the entry shape across Phases 1 and 2, including the decision card fields (6c) and refused options.
9. **Trust ramp:** which track-record signals from 5h can be measured reliably and how step-ups and step-downs are recorded. Product sets thresholds once there's data.
10. **GitHub sync:** webhook intake, mapping PRs and commits to parts and zones, collecting proposed decisions from every open branch, and which v4 changes each phase needs.
11. **Migration note (product decision of 2026-10-02, addressing issue #18).** Existing maps currently use `building` and `candidate` as stored status words (appmap's own map and gb's). These stored work statuses are removed per the decision that the map is a code index with no work status. The migration covers: (a) existing map files that use these status words, (b) code paths in the formatters that write or read them, and (c) the dashboard display. This is an implementation follow-up, not part of this spec.
12. **Database (4d):** the schema, the rebuild command, and what counts as operational state that resets. Which metrics can't be rebuilt from GitHub without adding metadata to the repo, and whether that's acceptable.
13. **Plugin (5k):** packaging the plugin for Claude Code, the MCP tools, and the usage event shape. Which agent tools give tokens and agent time, and how the per-PR usage summary is written.
14. **Local companion (5l), in design:** putting a prompt into each agent tool on a click, pairing, the browser's private-network rules, accepting only AppMap, and how it reaches each agent tool (for example an MCP channel, an agent SDK or ACP).
15. **Environment requirements (5e):** where they live in the map (inside the tooling catalog or a separate file), and how AppMap reads names from GitHub Actions (later Vercel and Railway) with the least access.
16. **Measurement (5h):** how agent start and stop and step-ins are detected.
17. **Merge gate (5b):** the optional CI check that fails while a decision on the branch has a proposal and no answer.
18. **Control hook migration (5b):** ASK records a proposal and the agent continues, except on `important` tickets. Update the hook, `map check` output and AGENTS.md.
19. **Decision ids (6c):** accept `D-{ticket}-{n}` and `raised_in` in validation, the duplicate check and `map decisions` sorting.
20. **Usage breakdown (5h):** the usage event needs model, harness and kind-of-work fields, and the database table that holds usage needs the same columns.
21. **Per-project workflows (5k2):** where the workflow and the template files live in the repo (inside `.map/` or a separate directory), their format and validation, how AppMap reads them, how a project gets AppMap's default templates and later changes to them, and how AppMap's prompt points agents to the workflow before they start work.
22. **Decision links (6c):** the decision page route by `uid` with an optional branch and its fallback when the branch is gone, how a preview gets the production address for prompts, and how the CLI prints a decision without one.
23. **Grooming (5g):** where the result sits in the issue body, and how the Tickets page reads its map parts. Later: how Linear statuses and labels show on the Tickets page.
