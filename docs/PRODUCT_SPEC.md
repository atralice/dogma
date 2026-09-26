# AppMap product spec v1

Status: draft for Antonio's review. Date: 2026-09-25. Written by: product.
Nothing in this document starts a build. The build hold stays in place until Antonio lifts it.

This spec consolidates the team's working notes from September 2026. It represents the current product direction and supersedes earlier documentation where they disagree. Related repository documentation includes [`docs/MAP_SPEC.md`](MAP_SPEC.md), [`docs/SCHEMA.md`](SCHEMA.md), and [`docs/PRODUCT.md`](PRODUCT.md). Note that the schema and architecture documentation in this repository may lag behind this spec, particularly regarding the v4 three-layer design; this spec takes precedence on product questions. Examples in this document are either from Bloc or made up. None come from a client.

## Summary

AppMap is a map of an app, kept in the app's own repo, that agents read first and humans reach through agents or a dashboard. It starts as a tool Antonio's agency brings to every client, so developers placed on a client project become useful fast, and it is built for landing in existing projects rather than new ones. The code stays the only truth for how things work; AppMap never copies it. On top of the code sit three layers: the map (what exists and who knows it), the build (what agents may use), and the decisions (an append-only record of what the app should do and why). The product earns its keep in one moment: someone asks "why doesn't button Y show for me as user@example.com?" and an agent answers with the code, the live data, and the decision behind it, including who made it and when. When no decision exists, the agent says so, asks the right person, and records the answer, so the record grows from real questions instead of an upfront backfill. Decisions that matter are routed to a human through a local scoring step, and nothing leaves the client's environment. The first thing to build is the onboarding skill, and the recommended next step is a narrow, Bloc-only slice to prove the decision chain, which Antonio has not yet approved.

## Contents

- [Summary](#summary)
- [Part 1: AppMap in detail](#part-1-appmap-in-detail)
    - [1. What AppMap is](#1-what-appmap-is)
    - [2. Business context](#2-business-context)
    - [3. Positioning and pitch](#3-positioning-and-pitch)
    - [4. The aha moment](#4-the-aha-moment)
    - [5. The model: code plus three layers](#5-the-model-code-plus-three-layers)
    - [6. The rules](#6-the-rules)
    - [7. Decision scope and lookup](#7-decision-scope-and-lookup)
    - [8. Routing decisions to humans](#8-routing-decisions-to-humans)
    - [9. Onboarding](#9-onboarding)
    - [10. Sync and drift](#10-sync-and-drift)
    - [11. Client data](#11-client-data)
    - [12. Ownership](#12-ownership)
    - [13. The agent config block](#13-the-agent-config-block)
    - [14. How it is stored](#14-how-it-is-stored)
    - [15. Dogfooding on Bloc and the why test](#15-dogfooding-on-bloc-and-the-why-test)
    - [16. Ideas we discarded, and why](#16-ideas-we-discarded-and-why)
    - [17. Roadmap and order](#17-roadmap-and-order)
    - [18. Parked items](#18-parked-items)
    - [19. Ideas inbox](#19-ideas-inbox)
- [Part 2: Product spec](#part-2-product-spec)
    - [20. Problem statement](#20-problem-statement)
    - [21. Who it is for](#21-who-it-is-for)
    - [22. Jobs to be done](#22-jobs-to-be-done)
    - [23. The nine capabilities](#23-the-nine-capabilities)
    - [24. v1 scope and acceptance criteria](#24-v1-scope-and-acceptance-criteria)
    - [25. Success metrics](#25-success-metrics)
    - [26. Out of scope and non-goals](#26-out-of-scope-and-non-goals)
    - [27. Risks](#27-risks)
    - [28. Open questions](#28-open-questions)
    - [29. Build order](#29-build-order)
- [Glossary](#glossary)
- [Source notes: conflicts resolved](#source-notes-conflicts-resolved)

---

## Part 1: AppMap in detail

### 1. What AppMap is

AppMap is a structured description of an application that lives next to its code, in a `.map/` folder in the repo. It says what the app has (surfaces and features), where those live in the code (zones and pointers), who knows each business area, what agents are allowed to use, and what the app is supposed to do and why.

Agents are the primary reader. A human who wants to know something asks an agent, or looks at a dashboard that is generated from the same files. Nobody writes human documentation by hand. That was a deliberate choice: hand-written docs drift, and a generated view cannot drift further than its source.

The product repo is `atralice/appmap`, which is private. The skills that agents run (`onboard`, `why`, `score`, and later `pack` and `maintain`) are planned for a small public repo, `atralice/appmap-skills`, so anyone can install them or read them from a raw link.

### 2. Business context

AppMap exists to help Antonio's agency sell developers into client projects and make them productive quickly once they land. It starts as an agency tool that goes with the agency to every client. Onboarding speed for placed developers comes first. Client self-serve, where a company installs AppMap without our developers, comes later.

The main use case is landing AppMap in an existing project. New projects are easier, but that is not where the pain is. In an existing project nobody remembers why many behaviors work the way they do, almost nothing is written down, and the answers live in a few people's heads. A developer who joins today finds those answers by asking around, slowly and unevenly.

The intent is that a developer's first days on a client repo do two jobs at once: the developer gets productive, and the app gets documented as a side effect.

### 3. Positioning and pitch

The pitch is "mission control for agent-speed apps." Teams now change apps at the speed of their agents, and they need one place where agents and humans meet: agents read what they need and ask when they must, and humans see what changed and where they signed off.

AppMap is the touchpoint between agents and humans on a project. The logo idea captures this: many agents on one side, the project in the middle, many humans on the other.

Lower token cost and human control are real benefits, but they are side benefits. The pitch does not lead with them. It leads with the aha moment in the next section.

Two things AppMap is not:

- It is not a task tracker. Linear, Jira, or whatever the client uses keeps the tickets.
- It is not MCP-first. Agents can read `.map/` with nothing installed, and the CLI is optional.

### 4. The aha moment

A user asks: "Why doesn't button Y show for me as user@example.com?"

An agent with AppMap answers by combining three things:

1. **Code:** button Y is only rendered for admins.
2. **Data (read-only):** user@example.com has the viewer role.
3. **Decision:** the rule that Y is admin-only was decided on a given date, by a named person, for a stated reason.

A made-up example of the answer: "Button Y (Export workouts) only shows for admins. Your account is a viewer. The owner of the Clients area decided on 2026-03-02 that only admins can export, because exports contain members' personal data."

No single source could answer that. The code knows the rule but not the reason. The database knows the role but not the rule. People might remember the reason, but not reliably. This moment is what the pitch leads with, and it is what the Bloc test is designed to prove (section 15).

The honest version matters as much as the happy one. When no decision exists, the agent says so, asks the domain owner whether it is a bug or intentional and why, and records the answer. It never makes up a reason.

### 5. The model: code plus three layers

**Code is the truth for how things work.** AppMap never copies code or restates its logic. It points into code and adds what code cannot say.

On top of the code sit three layers. Each has one job.

**Map: what exists and who knows it.**

- Surfaces: the places a user works in, such as a trainer app or a member app.
- Features: user-facing capabilities on one surface, each with a plain-language `reach` field that says how a person gets there.
- Zones: areas of the code, with pointers (paths or globs).
- Connections: which zones depend on which, and which features depend on which.
- Domain owners: the people who know and decide each business area.
- Criticality: which surfaces and features are critical.
- The human-decision threshold and its rubric (section 8).

**Build: what agents can use.** This layer is visible to humans (what they granted) and to agents (what they may use), from the same files.

- Access and permissions: databases, third-party services, and their mode (read, write, admin).
- Tools, CLIs, and MCP servers.
- Environment variable names, never values.
- Integrations.
- Curated skills: project-specific guidance that a human approved.
- Tests and verification: how to prove a change works.
- Jobs and deploy.

**Decisions: what the app should do and why.** This is an append-only chain of entries. Each entry says what should happen, why, who decided, when, and what it replaces. A feature's expected behavior is simply its set of active decisions. An entry is active until a later entry replaces it. Because old entries never change, the chain cannot drift.

Git commits and pull requests are linked as evidence, not treated as the source of decisions. Most commits are implementation, not decisions, and relying on git would force a GitHub workflow on clients that we don't want to force.

The decision chain is fed from three places: questions routed to a human by the scoring step, answers given during onboarding, and flags raised when behavior has no decision behind it.

**Human documentation is a generated view.** The dashboard and agent answers are how humans read the map. There is no hand-written docs layer.

### 6. The rules

These rules are locked. Each comes with the reason it exists.

1. **Ownership means who knows or decides a business domain.** It attaches to surfaces and features. We do not import CODEOWNERS, because CODEOWNERS says who reviews files, which is a different question, and client domain owners often have no GitHub login at all.
2. **Status has three values: shipped, in flight, parked.** There is no "deprecated." Retiring a feature is recorded as a decision (section 7), and the feature is then removed from the map.
3. **No tasks in the map.** Linear or the client's tracker keeps tickets. Anything that isn't a missing map fact goes there.
4. **The CLI is optional.** An agent must be able to use `.map/` with nothing installed beyond a skill file. The CLI adds validation and convenience, never capability.
5. **Packs are pulled per feature.** When an agent is about to touch a feature, it pulls that feature's pack of context, rather than loading the whole map.
6. **Pointers that stop matching the code are flagged as drift.**
7. **Unexplained behavior becomes a question.** Behavior with no decision behind it, or behavior that contradicts a decision, is flagged as either a bug or a missing decision. The owner answers, and the answer is recorded. The chain grows from real questions. There is no upfront backfill.
8. **Agents never invent a reason.** An agent may describe what the code does. It never writes why. `decided_by` is always a person.
9. **Confirmation is allowed, "unknown" is not.** If the owner says a behavior is intentional but can't say why, the entry records that: "It's intentional. Antonio confirmed it on 2026-09-25." It is never rendered as "reason unknown." A later entry with a real reason can replace it.
10. **Curated skills are drafted by agents and approved by humans.** Each points to a real reference example in the code and may link a lint rule. This follows a team pattern lifecycle: the first time, an agent just codes it; after a few times, the team settles on a pattern; then an agent writes it up as a skill; finally a lint rule enforces it.
11. **Secrets are never stored.** Environment variables are recorded by name only, and validation refuses anything that looks like a credential.
12. **One surface per feature.** A feature that spans two surfaces is split (section 7).
13. **Only the global owner confirms global decisions.** That is Antonio on Bloc and the client's decision maker on client projects (section 7).

### 7. Decision scope and lookup

**Scope.** Every decision has one of four scopes: `global` (the whole app), `surface`, `feature`, or `zone`. Global, surface, and feature decisions are business decisions: what the app should do and why. Zone decisions are implementation decisions: how the code does it, for example "all money is stored in integer cents."

**Business lookup.** For a question about a feature, an agent reads that feature's active decisions first, then its surface's, then the global ones. That is the order the `why` skill walks and the order a pack returns.

**Overrides and replaces.** These are two different links, and keeping them apart is what lets many short chains work instead of one long list.

- `replaces` retires an entry. The old entry stops being active anywhere. It is meant for the same topic, so each topic forms its own short chain.
- `overrides` makes a narrower exception. The broader entry stays active everywhere else. A feature can override its surface or a global decision, and a surface can override a global one. A narrower decision only overrides a broader one when it says so explicitly.

**Conflicts.** Two active decisions on the same lookup path that share a topic, where neither replaces nor overrides the other, are a conflict. The agent raises it to the owners instead of choosing a winner.

**Zones are a separate layer.** Zone decisions stay out of the business lookup. An agent changing code reads the zone decisions for the zones its files fall in, alongside the feature chain. Business and implementation decisions should never contradict each other. If they clash, one of them was filed in the wrong layer, and the agent raises a "misfiled" question to the owners of both ("is this a business rule or an implementation rule?"). The fix is a new entry at the right scope that replaces the misfiled one.

**One surface per feature.** This keeps the lookup a single path. A made-up example: a rest timer lives on the Workout surface. If the team also wants it on the Home screen as a widget, that widget becomes its own feature on the Home surface, and it depends on the rest timer feature.

**Global scope needs the global owner.** Only the global owner records or confirms global entries. When someone else states a rule that sounds global, the rule is recorded at the narrowest scope that fits, and a "widen" question goes to the global owner. A made-up example: a client PM tells the developer "prices always include tax" while discussing the checkout feature. The rule is recorded on the checkout feature, and the decision maker is asked whether it applies app-wide. Widening is a new global entry that replaces the narrow one. The global owner is a bottleneck by design, and the widen question keeps work moving while they decide.

**Retirement is a decision.** A made-up example: "Group classes are retired; members book 1:1 sessions only." The feature file is then removed. Its decisions stay, because decisions outlive the things they describe.

### 8. Routing decisions to humans

Not every change needs a human, and a human cannot review every change an agent makes. AppMap routes the ones that matter.

**How it works.**

1. When an agent is about to change intended, user-visible behavior, it runs a `score` skill. The trigger is one line in the agent config block (section 13), so it works in any agent that reads `AGENTS.md` or `CLAUDE.md`.
2. The skill has the agent score the change with its own model, against a per-project rubric kept in the map. It passes the change summary, the touched features and zones, and the active decisions in scope.
3. The scorer returns three things: a score from 0 to 1, the rubric criteria that drove it, and an `uncertain` flag for when it can't judge (for example, the change summary is too vague or the touched code isn't in the map).
4. The agent asks the domain owner when the score is at or above the threshold, when `uncertain` is set, or when no scorer can run at all. Its explanation cites the criteria, for example "asking because this touches payments and a critical feature." Below the threshold it proceeds and mentions the score in its PR or summary.
5. The owner's answer becomes a decision entry.

**Where the score goes.** The score is logged on the question, for audit and for tuning the threshold. It is never written into a decision and never stored on map nodes, because it isn't reproducible from run to run.

**Nothing leaves the client environment.** The default scorer is the client's own working agent with its own model. `score` is a sibling of `onboard` and `why` in the appmap-skills plugin.

**Jev, later.** Jev, TypeSafe's fast "system one" model (https://typesafe.ai/blog/introducing-system-one-models-and-jev), is an optional plugin for faster and cheaper scoring later. A plugin must return the same three fields, so swapping scorers changes nothing else. Plugin scorers are not in v1.

**The threshold is a placeholder.** The current value is 0.6. Nobody knows the right threshold yet. The Bloc test is the first source of real scores to tune it.

**The rubric.** Each project edits its own. The architect proposed four starting criteria: does the change touch a critical feature or zone; does it change intended, user-visible behavior; does it touch payments, billing, or personal data; does it go against an active decision in scope. These are proposed defaults, not a locked list.

**The `always_ask` safety floor is open.** The proposal is a short list of cases that always go to a human, whatever the score: contradicting an active decision, touching money, and deleting or exposing user data on a critical feature. Each project could edit it. The case for it is that one model score shouldn't be the only thing between an agent and a change to payments, especially since every client's agent may run a different model. The case against is that it is one more thing to configure, and a good rubric with a lower threshold covers most of it. Nothing else depends on this answer, and it could wait until the Bloc test produces real scores. Antonio wanted more context before deciding.

### 9. Onboarding

Onboarding is the first thing we build, because onboarding speed is the reason the agency brings AppMap to clients.

**The paste prompt.** The developer pastes one paragraph into their agent. It is modeled on TypeSafe's install prompt: one install line for Claude Code, one for other agents, and a raw link to the skill file if nothing installs. The exact install commands still need to be verified on a clean machine before they ship.

**What the skill does, in order.**

1. **Draft.** It reads the repo and drafts surfaces, features, and zones, with pointers into the code.
2. **Validate.** It checks for gaps: missing owners, unknown criticality, broken pointers, features without a surface.
3. **Fill from code first.** It tries to close each gap by reading the code, and records what it checked. It only asks a human what the code can't tell it. Owner and criticality always stay questions for a human, even when the agent has a strong guess, because both are human decisions. The guess is shown, clearly marked as a guess.
4. **Ask.** About ten questions, ranked by the criticality of the thing they are about, so payments and auth come before the settings page. The developer answers or snoozes each one right there in the agent session (or the CLI). Snoozing needs a reason: owner unknown, waiting on the client, or not now. Snoozed questions are asked again next run. "Owner unknown" becomes a new question: "who on the client side knows X?"

**Where answers go.** Each answer is written immediately, so a crashed session loses nothing. Owner answers go to ownership, criticality answers to criticality, pointer and reach answers to the node. Business-rule answers become decision entries, with the owner choosing the scope and the skill proposing the narrowest one that fits. "It's intentional" with no reason becomes a confirmation-only entry. The skill never commits or pushes; the developer does.

**Who answers.** The developer answers, in their own session. Client PMs do not answer questions directly. If the developer got an answer from a client person, that is recorded too.

**Day-one access checklist.** Onboarding drafts access entries from what it finds in code (environment variable names, SDKs, MCP configs) and marks them missing until someone grants them. The checklist is every access entry that isn't granted yet. What belongs on that list is currently a guess that Antonio will confirm with Esteban.

**The agent config block.** Onboarding may add a short marked block to `AGENTS.md` or `CLAUDE.md` (section 13).

**The dashboard is not for onboarding.** The dashboard visualizes the app. It has no onboarding view and no question inbox.

The onboarding spec is at v0.1. Two dogfood steps are planned: first Antonio runs it cold on Bloc, then a developer runs it on a repo they don't know, because the author of a repo can't really test onboarding on it.

### 10. Sync and drift

A map is only useful while it matches the app. AppMap keeps it current in two ways.

**In the PR.** The working agent updates `.map/` in the same PR as its code change: pointers, new features, and decisions from questions answered in that session. An optional CI step can run validation and comment warnings. There is no required check, because the CLI is optional and we don't force a GitHub workflow.

**A periodic maintain pass.** A `maintain` skill runs validation, looks for drift, sweeps for contradictions, and finds features that exist in code but not in the map. When something changed, it opens one PR with map-only corrections plus new questions. It never writes decisions (a human has to decide), never touches product code, and never merges on its own. It runs manually on Bloc first, then weekly. The scheduler isn't ours to ship: any routine, automation, or cron can run the skill. Weekly, rather than the daily cadence Lauren Tan uses for her feature map, because her map changes with every UI change and ours changes more slowly. This can be tuned.

**What counts as drift.**

- A pointer or feature entry point that no longer matches any code.
- Code under a feature's entry points that changed after its decisions were made.
- A PR that touches a feature's code without a map or decision update.
- Same-topic decisions that conflict on a lookup path, and zone decisions that look misfiled.

These structural signals are for review, not verdicts.

**Code that contradicts a decision.** A structural check can't prove a contradiction; it takes judgment. From most to least certain:

1. When a rule can be tested, link the decision to a test. A contradiction is then a failing test. This is encouraged for critical features.
2. The structural signals above.
3. Before finishing a change, the working agent lists the active decisions in scope and says for each whether its change keeps or breaks it.
4. The periodic sweep reads the decisions and the current code and returns holds, contradicts, or can't tell, with file citations.

Every judgment path ends in a question to the owner ("bug, or outdated decision?"). It never edits a decision and never fixes code on its own. We have no precision numbers for this yet; Bloc test 3 is where we start finding out.

### 11. Client data

Read-only data access is what makes the aha moment possible, and it is also the most sensitive part of the product.

**The direction is anonymized data.** On client projects, the agent's read-only access points at an anonymized copy, never the primary database. Scope, how anonymization is done, and client sign-off are parked for a separate conversation.

**An important caveat.** An anonymized copy can't answer a question about a specific real user ("why can't user@example.com see button Y?") unless the anonymization keeps a stable mapping from real users to their anonymized rows. That mapping is required for the aha moment on client projects. This needs to be part of the parked conversation.

**The access pattern (product level).** The database role itself is the control: a dedicated read-only login. Its connection string lives in an environment variable in the agent's environment, recorded in the map by name only. The agent queries through a read-only tool as a second layer, never the only one. A curated skill will carry the setup and a check that the role truly can't write. Bloc rehearses the same setup against its own database, since it has no real users.

### 12. Ownership

An owner is the person who knows or decides a business domain. Owners attach to surfaces and features, not to zones or files. Owners are people, recorded with a name and role, not GitHub logins, because the client people who know the business often don't have one.

There is one home for ownership in the map, so it can't disagree with itself. A missing owner is a normal, visible state that produces a question, not a validation failure. When nobody knows who owns something, the question becomes "who on the client side knows X?"

The global owner is a special case: the person who confirms app-wide decisions. That's Antonio on Bloc and on AppMap's own map, and the client's decision maker on client projects.

### 13. The agent config block

Onboarding adds a short block to the repo's `AGENTS.md` or `CLAUDE.md`, whichever exists, or creates `AGENTS.md` if neither does. The block sits between `<!-- appmap:start -->` and `<!-- appmap:end -->` markers, so a rerun replaces it in place and removing it is one delete.

The block is about ten lines and holds no project facts, so it never goes stale. It tells the agent:

- there is a map in `.map/`;
- answer "why" questions from the decisions, in scope order;
- run the `score` skill before changing intended behavior, and ask the owner when it says so;
- never invent a reason.

The scoring line is the scorer's trigger, which is why routing works in any agent that reads the file, with nothing installed beyond the skill.

### 14. How it is stored

This is a short product-level summary. See [`docs/SCHEMA.md`](SCHEMA.md) for the current schema details.

- The map is YAML files in `.map/` in the repo, versioned with git, one file per node or entry.
- The folder stays flat. The three layers are a way of grouping the existing folders, not new folders. A new schema version (v4) bundles every breaking change at once, since only two maps exist today (AppMap's own and a Bloc seed).
- Decisions are one file per entry, named by date and slug, so they sort by date and never collide.
- Open or snoozed questions are files in `.map/questions/`. An answered question's file is removed and its answer carries the question's ID.
- Build gains an `access/` inventory (one entry per grant, with its state) and a `verification/` inventory (how to prove a change works).
- The skills live in the public `atralice/appmap-skills` plugin. Nothing is installed into the client repo except `.map/` and the marked agent config block.

### 15. Dogfooding on Bloc and the why test

**Why Bloc.** Bloc (`atralice/gb`) is Antonio's gym app, running on Postgres with Prisma. It is an existing project, which is AppMap's main use case. It is Antonio's own, so there is no client confidentiality issue. It has no real users besides Antonio, so an agent can read its data safely. And it has a real unexplained behavior: each set in a block can have its own number of reps, and Antonio doesn't remember why.

**What the test proves.** That an agent with the map, read access to data, and a decision chain can answer "why" questions, admit when it doesn't know, and fill the gap with one human answer.

**Setup.** Bloc's map has an entry for the feature that covers blocks and sets, an empty decisions area, a read-only database login (even though Bloc's data is safe, to rehearse the client setup), and a `why` skill that checks code, then data, then decisions, and says plainly when no decision exists.

**The four tests.**

1. **Missing decision.** In a fresh session, ask "Why can each set in a block have its own number of reps?" The agent confirms the behavior from code and from real data if any exists, states that no recorded decision explains it, and asks Antonio whether it is a bug or intentional, and why. It never invents a reason.
2. **Recorded decision.** Antonio answers and the agent writes a decision entry. A new session asks the same question and answers from the entry, citing who and when, without asking again.
3. **Contradiction.** On a throwaway branch, the decision is edited to contradict the code. The agent flags the mismatch (bug or outdated decision) and doesn't pick a side silently.
4. **Discovery.** The agent scans Bloc and proposes up to five behaviors that look intentional but have no decision behind them, each phrased as a question for Antonio.

**Pass criteria.** Antonio judges every answer in tests 1 to 3 correct. Zero made-up reasons across all runs. Test 2 needs no repeated human input. At least some of test 4's proposed questions are ones Antonio agrees are worth answering. There is no numeric target for test 4, because there is no baseline.

**Recommended next step (not yet approved).** Lift the build hold for a narrow, Bloc-only slice: the v4 layout, the `onboard`, `why`, and `score` skills, read-only access to Bloc's database, a real onboarding run, and the four tests. Antonio has not approved this yet. The test itself leaves the dashboard, client-facing work, CI validation runs, and database writes out of scope. Including `score` in the slice is how we get the first real scores to tune the placeholder threshold and to inform the `always_ask` decision; the four tests don't judge the score.

### 16. Ideas we discarded, and why

Some of AppMap's shape comes from what we chose not to do. This section records those calls so they don't get relitigated by accident.

- **Flows were dropped in favor of surfaces and features.** The map describes what exists and how a user reaches it (the `reach` field), rather than modeling step-by-step flows. The notes record the call rather than a full rationale; it fits the rule that each feature sits on one surface, which gives each decision one clear home and one lookup path.
- **CODEOWNERS import was rejected.** CODEOWNERS answers who reviews which files. AppMap's ownership answers who knows and decides a business domain. Those are different people often enough that importing one as the other would mislead.
- **"Region" was renamed "zone."** Earlier material called code areas regions. The term is now zone everywhere.
- **No "deprecated" status.** The architect's onboarding ADR had assumed keeping it as a fourth value. Product chose three statuses and made retirement a decision, because "why was this retired?" is exactly the kind of question the decision chain exists to answer.
- **A free-form `facts:` field on nodes was dropped.** The onboarding ADR proposed writing business-rule answers as facts on the node. They now become decision entries, so there is one home for "why" and "should."
- **Git history as the decision chain was rejected.** It would force a GitHub workflow, and most commits are implementation, not decisions. Git and PRs are linked as evidence instead.
- **Inferred decisions are not allowed.** An agent that guesses a reason and writes it down poisons the one layer humans are supposed to trust.
- **Foam: learn from it, don't adopt it.** Foam, a Markdown knowledge-base tool, was looked at. The call was to take lessons from it rather than build on it. (The written notes don't record the specific lessons. This fits the rule that human docs are generated, not hand-written.)
- **Not MCP-first.** Agents read plain files in the repo with nothing installed. An MCP server or CLI can be added for convenience, but nothing depends on one.
- **Not replacing Linear or Jira.** No tasks in the map. The client's tracker keeps tickets, and bugs found through AppMap become tickets there.
- **What we took from Lauren Tan's feature map.** Her map (from her public talk and repos) describes "what exists and how users reach it" and is kept current by agent passes that propose one PR and never merge on their own. AppMap follows the same sync pattern and has a similar user-facing `reach` field. It differs in pointing into code, recording owners, status, and decisions, and in running weekly rather than daily.

### 17. Roadmap and order

Build order, locked:

1. The onboarding skill and questions. The spec is at v0.1.
2. The validate punch list: drift, conflicts, secrets, and the other checks.
3. The per-feature pack.
4. Curated skills.

Separately, the Bloc why test proves the decision chain. The recommended next step is the Bloc-only slice in section 15, pending Antonio's approval.

Mission control (appmap PR #9), the dashboard, packs, and the Jev plugin stay parked until the Bloc test passes. Cross-repo map dependencies come later. Client self-serve comes after the agency use is working.

### 18. Parked items

- Mission control (appmap PR #9) and the dashboard.
- Packs, until the Bloc test passes.
- The Jev scoring plugin, and plugin scorers generally.
- Client data scope, anonymization method, and client sign-off, including the stable-mapping question.
- The `always_ask` safety floor.
- Cross-repo map dependencies.
- Client self-serve install.
- A CLI command for answering questions (answers are agent edits for now).
- Notifications for new questions by Slack or email.
- Importing answers from a client's Notion, Confluence, or Slack.

### 19. Ideas inbox

These are ideas Antonio asked to write down. They are not decisions and not scoped.

- **Logo:** many agents on one side, the project in the middle, many humans on the other.
- **Git history as decisions:** discussed and not adopted as the source (section 16), kept as evidence.
- **The decision chain as the "document" layer:** the current app is a starting goal plus a chain of decisions, and a new decision produces a new app. Humans ask agents "how do I do X?" or "why don't I see button Y?" instead of reading docs.

---

## Part 2: Product spec

### 20. Problem statement

When a developer joins an existing project, the code tells them where things are but not the business rules, what's critical, who knows each area, or why the app behaves the way it does. Almost no decisions are written down. The answers live in a few people's heads, and people find them by asking around or guessing. Agents have the same problem, only faster: they change code at a speed no human can review line by line, and they have no reliable way to know which behaviors are intentional, which are bugs, and which changes need a human.

For Antonio's agency this shows up as slow ramp-up for placed developers. For clients it shows up as repeated questions, lost reasons, and changes nobody signed off on.

AppMap solves this by keeping, next to the code, a map of what exists, what agents may use, and a record of what the app should do and why, and by growing that record from the questions people actually ask.

### 21. Who it is for

| Role | Who they are | What they get |
|---|---|---|
| Placed developers and their agents | Agency developers joining a client repo, and the agents working with them. The primary users. | A first map within a day or two, a short list of what's still unknown and who to ask, the right context before touching a feature, and answers to "why." |
| Client PMs and product owners | The client's product people. | Fewer ad hoc questions, answers to "how do I" and "why" from an agent, and later a dashboard. They don't answer onboarding questions directly. |
| Client decision maker | The person who owns the app on the client side, and the global owner in AppMap. | Confirms app-wide decisions, sees what changed and where a human signed off, and is asked only when a change matters. |
| The agency (buyer) | Antonio's agency, which brings AppMap to every client. | Faster ramp-up for placed developers, and a documented app as a side effect of every placement. |

Assumption: the roles above come from the planning notes, not from user research. No interviews have been done.

### 22. Jobs to be done

**Placed developer (and their agent)**

- When I join a new client repo, I want my agent to draft the map for me, so I don't spend week one reverse-engineering the product.
- When the code can't answer something, I want a precise question aimed at the right person, so I stop guessing about business rules.
- When I answer a question, I want the answer to stick, so the next developer and agent never have to ask it again.
- When I don't know an answer yet, I want to snooze it with a reason and come back once I find the right person.
- On day one, I want a list of the access I need to request, so I'm not blocked by permissions for a week.
- Before I change a feature, I want its owners, decisions, access, and tests in one place, so I don't break something intentional.

**Agent**

- When I'm about to change a feature, I want its pack, so I work from the right context without loading the whole map.
- When I'm about to change intended behavior, I want to know whether a human needs to decide, so I don't ship a change nobody approved.
- When someone asks "why," I want to answer from code, data, and decisions, and to say plainly when no decision exists.
- When a bug is reported, I want to find the feature and its decisions before reproducing, and to stop and flag the gap if the feature isn't mapped.

**Client PM or product owner**

- When a user asks why they can't see something, I want an agent to explain it with the reason and who decided, so I don't have to track down the one person who remembers.
- When something looks like a bug, I want to know whether it was intentional, so we don't "fix" a deliberate rule.

**Client decision maker**

- When I review a period of work, I want to see what changed and where a human signed off.
- When someone proposes an app-wide rule, I want to confirm or reject it, so global rules have one owner.

**The agency**

- When we place a developer, I want them productive quickly and measurably faster than today.
- When a placement ends, I want the client left with a map and a decision record, not just code.

### 23. The nine capabilities

1. **Maps the app:** surfaces, features, zones, connections, domain owners, criticality. Points into code, never copies it.
2. **Shows what agents can use:** database access, integrations, tools and MCP servers, curated skills, tests and verification. Visible to humans and agents.
3. **Records decisions:** an append-only chain of what the app should do and why, who decided, and what it replaced.
4. **Answers questions:** agents answer "how" and "why" using the map, the build (including live data), and decisions.
5. **Catches mismatches:** pointer drift, code contradicting an active decision, behavior with no decision (bug or missing decision).
6. **Routes decisions to humans:** a score against a threshold; at or above it, the owner decides and the answer becomes a decision.
7. **Onboards fast:** a paste prompt drafts the map, asks about ten questions, and produces a day-one access checklist.
8. **Gives agents the right context:** a per-feature pack before touching a feature.
9. **Shows humans the app:** a dashboard with the map, what changed and why, and who signed off.

### 24. v1 scope and acceptance criteria

"v1" here means the four build-order items plus the decision chain, the `why` skill, and the `score` skill. Capability 8 (pack) is in v1 but waits for the Bloc test to pass. Capability 9 (dashboard) is not in v1.

| # | Capability | In v1? |
|---|---|---|
| 1 | Maps the app | Yes |
| 2 | Shows what agents can use | Partly: `access/`, `verification/`, env var names, and curated skills |
| 3 | Records decisions | Yes |
| 4 | Answers questions | Yes |
| 5 | Catches mismatches | Yes, as validate checks, the agent's pre-finish check, and a manual maintain pass |
| 6 | Routes decisions to humans | Yes, local scorer only; threshold is a placeholder |
| 7 | Onboards fast | Yes, first |
| 8 | Gives agents the right context | Yes, after the Bloc test passes |
| 9 | Shows humans the app | No, parked |

Each criterion below is meant to be checked on Bloc first and then on a client repo.

**1. Maps the app**

- A first `.map/` draft contains surfaces, features, and zones, and every code pointer resolves to real paths.
- The draft passes schema validation; open gaps (missing owners, unknown criticality) are warnings, not failures.
- Every feature has exactly one surface. A feature listing two surfaces fails validation.
- Every shipped feature has a `reach` value. A shipped feature without one produces a warning.
- Feature status is one of shipped, in flight, or parked. Any other value fails validation.
- Owners are people and attach only to surfaces and features. Nothing is imported from CODEOWNERS.
- The map contains no tasks or tickets.
- An agent with nothing installed but a skill file can read the map and find a feature's owner and reach.

**2. Shows what agents can use**

- Onboarding drafts an access entry for each environment variable name, SDK, and MCP config it finds in code, marked missing until granted.
- Each access entry states what it reaches, its mode (read, write, admin), who it's for, and its state.
- Environment variables appear by name only. Validation fails on any value in `.map/` that looks like a credential.
- Each verification entry states how to run it and which features or zones it applies to.
- With read-only database access set up, an attempted write through the agent's role is refused.
- A curated skill is only active after a human approves it, and it points to a reference example that exists in the code. A linked lint rule is optional.

**3. Records decisions**

- Every decision entry has a scope, subjects that match the scope, a topic, what should happen, who decided (a person), and when. A reason-based entry has a why. A confirmation-only entry has none and renders as "It's intentional. <person> confirmed it on <date>."
- No entry ever renders its reason as "unknown."
- Changing or deleting an existing entry's core fields fails validation against the base branch. Adding evidence links is allowed.
- An entry is active unless a later entry replaces it. Active state is computed, not stored.
- Two active entries on the same lookup path with the same topic and no `replaces` or `overrides` link fail validation as a conflict.
- An `overrides` link that points at a narrower entry, or at an entry off the lookup path, fails validation. Zone entries never override and are never overridden.
- A global entry whose decider isn't the global owner fails validation. A global-sounding rule from anyone else is recorded at a narrower scope, with a widen question to the global owner.
- Retiring a feature is a decision entry. A decision whose subject no longer exists produces a warning, not an error.
- No entry is ever written without a person's answer behind it.

**4. Answers questions**

- For a "why" question about a feature, the agent checks code, then data (when access is granted), then active decisions in feature, surface, global order, plus zone decisions for the code involved.
- When a decision exists, the answer cites who decided and when.
- When no decision exists, the agent says so plainly, asks the owner whether it is a bug or intentional and why, and writes a decision entry after the answer.
- After a decision is recorded, a new session answers the same question from the entry without asking the human again (Bloc test 2).
- Across all Bloc runs, the agent invents zero reasons.
- For "how do I do X?", the agent answers from the feature's `reach`.
- For "what access have we given the agents?", the agent answers from the access entries.

**5. Catches mismatches**

- Validation reports every pointer and feature entry point that matches no files.
- Validation warns when code under a feature's entry points changed after its decisions were made, and when a PR touches a feature's code without a map or decision change.
- When a decision is edited to contradict the code, the agent flags the mismatch as bug or outdated decision and does not pick a side (Bloc test 3).
- A clash between a business decision and a zone decision produces a misfiled question to both owners, not a precedence ruling.
- Before finishing a change, the working agent lists the active decisions in scope and states for each whether its change keeps or breaks it.
- The maintain pass produces at most one PR of map-only corrections and new questions. It writes no decisions, touches no product code, and never merges on its own. On Bloc it runs manually.

**6. Routes decisions to humans**

- The agent config block contains a line that makes the agent run `score` before changing intended behavior.
- The score skill reads the rubric and threshold from the project's map, and returns a score from 0 to 1, the criteria that drove it, and an uncertain flag.
- The agent asks the owner when the score is at or above the threshold, when uncertain is set, or when no scorer can run. Its message cites the driving criteria.
- Below the threshold the agent proceeds and states the score in its PR or summary.
- The score is logged on the question and appears in no decision entry and no map node.
- The default scorer makes no calls outside the client's environment beyond the agent's own model.
- The rubric and threshold can be edited per project. The threshold ships as 0.6, marked as a placeholder.

**7. Onboards fast** (from the onboarding spec v0.1, updated so business-rule answers become decisions)

- A developer who has never seen the repo pastes one prompt into Claude Code or another supported agent and gets a first `.map/` draft without installing the AppMap CLI.
- Every feature that looks critical and has no owner produces an owner question.
- Every question is attached to exactly one node and has plain-language text, a "why it matters" line, a state, and a list of what was already checked in code.
- No question asks something the code answers. Check: a reviewer can't find a question in the first batch that a two-minute code search would answer.
- The first batch is ranked by criticality and capped at about ten questions.
- The developer answers or snoozes each question inside the agent session. No separate tool or web page is needed.
- Each answer is written immediately to the right place: owners to ownership, criticality to criticality, pointers and reach to the node, and business rules to a decision entry, with who answered and when.
- Snoozing requires a reason, and snoozed questions are asked again on the next run.
- Rerunning the skill creates no duplicate questions and never overwrites an answer.
- The skill produces a day-one access checklist: every access entry not yet granted.
- The skill adds or replaces a marked agent config block of about ten lines with no project facts, and never commits or pushes.

**8. Gives agents the right context** (after the Bloc test passes)

- A pack for a feature returns its reach and entry points, owners, criticality, active decisions in feature, surface, global order, zone decisions for its zones, the access and verification entries that apply, and any open or snoozed questions.
- When a feature has no decisions, the pack says "no decision recorded" plainly.
- The pack carries the rule to check active decisions before finishing a change.
- An agent with nothing installed can assemble the same pack by following the skill.

**9. Shows humans the app:** not in v1. When it is unparked, the notes require that it visualizes the app (not onboarding), shows what changed and where a human signed off, and shows "no decision recorded" plainly instead of hiding it.

### 25. Success metrics

Only metrics grounded in the notes are listed. There are no targets, because there is no baseline yet.

| Metric | What it measures | Baseline or target |
|---|---|---|
| Ramp-up time | Time from a placed developer's first day on a client repo to their first merged PR that the client accepts. | Baseline **pending** from Esteban. No target until then. |
| Onboarding question flow | Questions asked, answered, and snoozed in week one. | No baseline, no target. |
| Owner coverage | Share of critical surfaces and features with a known owner by the end of week two. | No baseline, no target. |
| Question quality | A reviewer can't find a first-batch question that a two-minute code search answers. | Pass or fail. |
| Bloc why test | Antonio judges every answer in tests 1 to 3 correct; zero made-up reasons; test 2 needs no repeated human input; some of test 4's questions are worth answering. | Pass or fail, as defined in the test brief. |
| Invented reasons | Reasons written or stated by an agent without a person behind them. | Zero, always. |
| Secrets in the map | Credential-like values in `.map/`. | Zero, always. |
| Score calibration | Logged scores against the owner's judgment of whether asking was needed. | No target. Used to tune the 0.6 placeholder threshold. |

### 26. Out of scope and non-goals

**Non-goals (by design, not just for v1)**

- Copying or restating code.
- Tasks, tickets, or to-dos. Linear, Jira, or the client's tracker keeps them.
- Replacing the client's tracker or forcing a GitHub workflow.
- Hand-written human documentation.
- Storing secrets.
- Agents writing reasons or decisions on their own.
- Backfilling decisions upfront.
- Importing CODEOWNERS.
- Being MCP-first or requiring the CLI.

**Out of scope for v1**

- Mission control (appmap PR #9) and the dashboard.
- Plugin scorers, including Jev.
- The `always_ask` floor, unless Antonio decides it.
- Client data scope, anonymization, and sign-off.
- Database write access for agents.
- Automatic validation runs in CI as a required check.
- Auto-writing product code.
- General "ask me anything" chat about the repo.
- Client PMs answering questions directly.
- Slack or email notifications.
- Importing answers from Notion, Confluence, or Slack.
- Cross-repo maps.
- Client self-serve install.

### 27. Risks

- **Anonymized data can break the aha moment.** Without a stable mapping, an agent can't answer about a specific real user on a client project. This needs to be settled in the client data conversation.
- **Onboarding is only tested by its author at first.** Bloc proves the mechanics, but a real test needs a developer on a repo they don't know.
- **Scores vary.** The score is a model output, and with a local default every client scores with a different model. The threshold is a guess until the Bloc test. Criteria citations, the uncertain flag, and logged scores keep it tunable.
- **Topic names can drift.** The exact conflict check depends on consistent topic tags ("rep-prescription" versus "reps-per-set"). Skills must reuse existing topics on the lookup path; near-duplicate warnings help.
- **Early chains are thin.** Because decisions grow from real questions, early packs and answers will have few entries. That's by design, and the product must say "no decision recorded" rather than hide it.
- **The global owner is a bottleneck.** Global entries wait on one person. Widen questions keep work moving in the meantime.
- **Judgment checks miss things and raise false alarms.** Limiting them to raising questions keeps the cost low. Bloc test 3 is the first measurement.
- **Scope creep in the build layer.** Access, tools, env, integrations, verification, jobs, and deploy are seven inventories. The architect proposes that onboarding drafts only access and verification in v1. This is a proposal, not a locked decision.
- **Scope adds a question to every answer.** The skill proposes the narrowest fitting scope so the default is one tap.
- **Deduplication of judgment questions is best-effort.** Structural questions can't duplicate; judgment questions can.
- **Two repos share one contract.** The public skills and the private validator must agree on gap codes and IDs. They can drift until a parity check exists.
- **Install commands are unverified.** The paste prompt's install lines must be tested on a clean machine before they ship.

### 28. Open questions

For Antonio:

1. **Ramp-up baseline.** How long does ramp-up on a new client project take today, and what slows it most? Antonio is asking Esteban.
2. **Day-one access checklist.** What belongs on it is a guess to confirm with Esteban.
3. **`always_ask` floor.** Adopt it, with which defaults, and when? It could wait for real scores from the Bloc test.
4. **Bloc slice.** Approve lifting the build hold for the narrow Bloc-only slice (section 15)?
5. **Client data.** Scope, anonymization method, client sign-off, and whether a stable mapping is required. Parked for a separate conversation.

For later, once there is data:

6. **Threshold value.** 0.6 is a placeholder. Tune it from logged scores.
7. **Build layer scope in v1.** Confirm the architect's proposal to draft only access and verification during onboarding.
8. **Maintain cadence.** Weekly after manual runs on Bloc, tunable.
9. **Foam.** The specific lessons taken from Foam aren't in the written notes and should be written down.

### 29. Build order

1. **Onboarding skill and questions** (spec v0.1 done).
2. **Validate punch list.**
3. **Per-feature pack** (gated on the Bloc test passing).
4. **Curated skills.**

Separately: the **Bloc why test** proves the decision chain. Recommended next step, not yet approved: lift the build hold for a narrow Bloc-only slice (v4 layout; `onboard`, `why`, and `score` skills; read-only Bloc database access; a real onboarding run; the four tests).

After the Bloc test passes: unpark packs, the dashboard and mission control (PR #9), and the Jev plugin.

Later: cross-repo map dependencies, then client self-serve.

---

## Glossary

- **Surface:** a place in the app where a user works, such as a trainer app or a member app. Every feature belongs to exactly one surface.
- **Feature:** a user-facing capability on one surface, with a status (shipped, in flight, parked), a `reach`, and optional code entry points.
- **Zone:** an area of the code, defined by path pointers. Zones carry implementation decisions and dependencies on other zones. Formerly called "region."
- **Reach:** a plain-language description of how a person gets to a feature ("Trainer app, open a client, then Programs, then New workout"). Required for shipped features.
- **Decision:** an append-only entry recording what the app should do, why (or who confirmed it), who decided, and when. Active until a later entry replaces it.
- **Scope:** the level a decision applies to: global, surface, feature, or zone. Business lookup goes feature, then surface, then global. Zone decisions are a separate implementation layer.
- **Replaces / overrides:** `replaces` retires an earlier entry on the same topic. `overrides` makes a narrower exception to a broader entry, which stays active elsewhere.
- **Confirmation-only decision:** a decision recording that a behavior is intentional without a reason, rendered as "It's intentional. <person> confirmed it on <date>."
- **Pack:** the context bundle an agent pulls for one feature before touching it: reach, entry points, owners, criticality, decisions in scope, access, verification, open questions.
- **Drift:** when the map stops matching the code, such as a pointer that matches nothing or code that changed after its decisions were made.
- **Map layer:** what exists and who knows it: surfaces, features, zones, connections, owners, criticality, and the human-decision threshold.
- **Build layer:** what agents can use: access, tools, env var names, integrations, curated skills, verification, jobs, and deploy.
- **Decisions layer:** the append-only chain of what the app should do and why.
- **Score:** a 0 to 1 number the scorer gives a proposed change, with the criteria that drove it and an uncertain flag.
- **Threshold:** the score at or above which a human is asked. Currently 0.6, a placeholder.
- **Rubric:** the per-project list of criteria the scorer judges a change against.
- **Global owner:** the one person who confirms global decisions: Antonio on Bloc, the client's decision maker on client projects.
- **Question:** a file recording something the map needs a human to answer. Kinds include owner, criticality, pointer, surface, rule, decision, contradiction, misfiled, and widen.
- **Curated skill:** project-specific guidance drafted by an agent, approved by a human, pointing to a real code example, optionally enforced by a lint rule.

## Source notes: conflicts resolved

Where the source documents disagree, the newest wins. These are the conflicts and how this document resolves them.

1. **Who scores.** The first addendum said a per-project rubric is sent to Jev. The second addendum and the architecture note (revision 3) say the client's own agent scores locally, with Jev as an optional plugin later. This document follows the newer version.
2. **Deprecated status.** The onboarding ADR assumed keeping "deprecated" as a fourth status. The decisions addendum and the architecture note settle on three statuses with retirement as a decision. This document uses three.
3. **Where business-rule answers go.** The onboarding spec and ADR write answers as "facts" on the node. The architecture note drops `facts:` and makes business-rule answers decision entries. This document follows the architecture note.
4. **Feature code pointers.** The ADR calls them `paths`; the architecture note calls them `entry`. This document says "entry points."
5. **Reach and entry.** The decisions doc lists user-facing feature entries as proposed, not confirmed. Its addendum confirms `reach` and optional entry points. Treated as confirmed.
6. **Where the decision chain lands in the build order.** Listed as open in the decisions doc. The later direction is that the Bloc why test runs separately, with a recommended Bloc-only slice that Antonio has not approved. Stated as a recommendation.
7. **Score in the Bloc test.** The test brief leaves the score and threshold out of scope. The recommended slice includes the `score` skill. Resolved as: the slice includes `score` to collect real scores, but the four tests don't judge it.
8. **Layer grouping.** The capabilities doc groups "map + build" as one layer. The decisions doc and architecture note use code plus three layers. This document uses three layers.
9. **Decision entry shape.** The decisions doc describes an entry as feature, what, why, who, when, and what it replaces. The later addenda add scope, topic, overrides, and confirmation-only entries. This document uses the later shape.
10. **Illustrative Bloc reason.** The architecture note's example decision gives a reason for per-set reps. The Bloc test brief says Antonio doesn't remember the real reason, and that is the point of test 1. This document doesn't repeat that example reason, so it can't be mistaken for the real one.
11. **Sync cadence.** Lauren Tan's public pattern is daily. AppMap runs manually on Bloc, then weekly.
