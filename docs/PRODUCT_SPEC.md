# AppMap product spec v2 (draft, revision 7)

Status: draft for Antonio's review. Date: 2026-10-02. Written by: product.
Replaces `docs/PRODUCT_SPEC.md` (v1, 2026-09-25) once approved. Nothing here is committed, and nothing here starts a build. After Antonio approves it, it goes to architect for a build plan.
Revision 3 folds in Antonio's answers of 2026-10-02: the always-ask floor is kept and extendable, the developer approves non-critical changes, onboarding is slimmer and includes the first round of control, site wording gets its own section, the benchmark is dropped, and Agos is the Bloc stakeholder. It also adds the no-agent stakeholder section (section 7).
Revision 4 (2026-10-02, later): site wording cut to eight items with no phase talk, AppMap is multilingual with agents writing in ASD-STE100 Simplified Technical English (section 4b), stakeholders can un-mark areas, AppMap is not a tracker (stakeholder request and report job removed), and the stakeholder's web app scope is marked TBD.
Revision 5 (2026-10-02, later): the TBD is resolved. Antonio decided the stakeholder is the app's overseer (section 7). Two parts are product assumptions still to be confirmed, and they're marked **[Assumption, to confirm]**: approving from proof, and asking questions.
Revision 6 (2026-10-02, afternoon): Antonio confirmed approving from proof, and the approval and merge model is added (two approvals, merge only when both are in, the stakeholder never uses GitHub). Asking questions stays an assumption. A marked TBD for architect covers how her approval reaches the PR.
Revision 7 (2026-10-02, afternoon): Antonio's decision on map purpose and status. The map is an index of what exists in the code, not a work tracker. Stored work statuses (`building`, `candidate`, in-flight, parked) are removed. Features are either present or deprecated. In-flight is derived from open PRs (Phase 3 GitHub sync), empty until then. Validate checks for drift. This settles issue #18. Architect note added (section 14) covering migration of existing maps and code paths.
Inputs: Antonio's framing and answers, product's four proposed additions, the marketing site (totono.xyz: home, /about, /faq), spec v1, product decisions v1 with both addenda, the three-layers architecture note (rev 3), the onboarding questions spec v0.1, the Mission Control glance brief, and the primary bot's site-vs-code gap review.
    10|Examples are from Bloc or made up. None come from a client.

---

## 1. What AppMap is

**AppMap is what you give a developer to turn them into a one-man software factory.** It guides the agents working on a project so one developer can move very fast. The people who own the app stay in control of what matters, without reading code and without needing an agent of their own.

This is Antonio's framing, and it's the spine of the spec. It matches the site's line: "One engineer. A fleet of agents. Your software factory."

    20|It rests on three pillars (Antonio's) and four pieces that make them work (product's proposal):

| # | Piece | One line |
|---|---|---|
| 1 | **Onboarding** | The code is the documentation. The map only adds parts and zones as search heuristics. Onboarding also sets the first round of control. |
| 2 | **Tooling** | Agents and the developer can connect to databases, test environments, deploys, reviews and screenshots. The developer controls all of it from the app. |
| 3 | **Control** | Stakeholders delegate decisions or take them themselves, and they mark which parts or zones are critical. |
| 4 | **Proof loop** | Every change carries evidence: tests, a preview, screenshots and a short summary. A human can approve without reading code. This is what tooling is for. |
| 5 | **Stakeholder inbox** | One place showing what needs the stakeholder and what changed. |
| 6 | **Decision capture during work** | Questions that come up mid-task become recorded decisions. |
    30|| 7 | **Trust ramp** | Each zone starts with a human approving everything and earns autonomy from its track record. |

How they connect: onboarding lets agents find things and tells them what's critical. Tooling lets them do the work and produce proof. The proof loop turns each change into something a non-technical person can judge. Control and the inbox decide who judges what. Decision capture keeps the answers. The trust ramp shrinks human review where it's earned.

**Every call records who made it.** Approvals, rejections, critical marks, delegation, always-ask items, decisions and trust step-ups all record the person and the date.

Supporting framing (Aaron, 2026-09-29, echoed by a post from santtiagom_): the bottleneck is no longer engineering, it's where people's time goes. Control, the inbox and the trust ramp are how AppMap acts on that. This is opinion, not user research.

## 2. Problem

    40|A developer with agents can now write code far faster than before. Three things still slow them down:

- **Finding their way.** On an unfamiliar repo, agents rediscover the app every session and guess at what they don't check.
- **Doing the work end to end.** Agents can write code but often can't reach the database, a test environment, a preview or a screenshot. The developer becomes the glue.
- **Getting a yes.** The people who own the app can't read code and usually have no agent. Either they approve blindly, or the developer explains every change, or nobody asks them. Their questions go through the developer, who becomes the bottleneck. Reasons behind behavior get lost, and agents fill the gap with guesses.

For Antonio's agency, this decides whether one placed developer can deliver like a team, and whether the client trusts the result.

## 3. Who it's for

    50|| Role | What they need | Pillar |
|---|---|---|
| **Developer and their agents** (primary) | Agents that find their way on day one, know what's critical, can reach every tool they need, and attach proof to every change. | 1, 2, 4 |
| **Stakeholder** (client PM, product owner, decision maker; often not technical, usually no agent) | A web app showing what needs them and what changed. Approve or reject in plain language. Ask questions without going through the developer. Mark what's critical. Delegate the rest. In their own language. | 3, 5, 6 |
| **The agency** (buyer and seller) | A sales tool ("one engineer, a fleet of agents, and you stay in control") backed by something the client can see. | All |

Go-to-market order: agency sales tool first, used by our developers on every client. Client self-serve comes later.

**The stakeholder is never blocking.** The developer approves everything the stakeholder didn't keep for themselves. The stakeholder only sees approvals for critical areas and always-ask cases.

    60|Two kinds of human review stay distinct. Our developers review every change (the site's FAQ promise). Stakeholder approval covers what the stakeholder kept for themselves. Neither replaces the other.

Assumption: roles come from planning notes, not interviews.

## 4. Dogfood: Bloc

- **App:** Bloc (`atralice/gb`), Antonio's gym app. It's an existing project with no client data and no real users besides Antonio.
- **Developer:** Antonio.
- **Stakeholder:** Agos, Antonio's sister. Confirmed by Antonio: she isn't technical and has no agent. That makes her the right test of the web-only stakeholder in section 7.
- **Limit:** Antonio wrote Bloc, so Bloc can't test onboarding on an unknown repo. Before claiming onboarding works on a client repo, a developer has to run Phase 1 on a repo they don't know.
    70|
**How success is measured.** Each phase has an exit test, run on Bloc, and the phase is done when it passes. There are no benchmarks or numeric targets.

## 4b. Language

- **AppMap is multilingual, with English as the default.**
- **Stakeholders see AppMap in their own language:** the UI, answers to their questions, change summaries and proof summaries. For Agos that's Spanish.
- **Agents work in English.**
- **Requirement: when agents write documentation, they use ASD-STE100 Simplified Technical English.** This covers map content (parts, zones, `reach`), decision entries, and summaries kept in the map. STE's controlled vocabulary and short sentences make the source easier for agents to read, for humans to check, and for translation to stay accurate. Validation or review should be able to flag text that isn't STE (how is architect's call).
- People's own words stay as they said them. A stakeholder's answer or rejection reason is kept in her original language next to its STE English record, so nothing she said is lost in translation.
    80|- Developers see the English source by default.

How stakeholder translation relates to the English STE source is a question for architect (section 14).

---

## 5. Phase 1: Onboarding (with the first round of control), tooling catalog, proof loop

**Goal.** Onboarding is done when **the developer can confidently start calling agents on the project.** In practice, a fresh agent session can find its way, knows which tools exist, knows what's critical and who decides it, and attaches proof to every change.

    90|**What exists today.** The `.map/` format, `map validate`, `map whoowns`, and `map pack checkout`, which prints raw JSON rather than the compact pack the site shows. Onboarding is a 4-file `seed.sh`. There's no generation skill, no tooling catalog anyone reads (`.map/tooling/caps.yaml` is unread), no critical marks, and no proof loop.

### 5a. Map: code first, map as heuristics

**The code is the documentation.** The map doesn't describe how things work. It adds only what makes the code fast to search:

- **Parts:** the surfaces and features a user sees. Each has a plain `reach` ("Trainer app, open a client, then Programs") and pointers to where it starts in the code.
- **Zones:** areas of the code, with path pointers and what depends on what.

What the onboarding skill does:
   100|
1. **Draft.** It reads the repo and drafts parts and zones with pointers.
2. **Validate.** It checks that every pointer resolves, every feature has one surface, and that features are either present in the code or deprecated (being phased out, and hidden). Validate also checks for drift: a feature whose files no longer exist is an error. Code that no feature points to is shown as "not mapped yet," which is a normal gap and not an error.
3. **Checked versus guessed.** It lists what it verified in code and what it assumed (an idea from a kloss_xyz post). Guesses about the map's structure (is this one feature or two, where does X start) become a short list of questions the developer answers or snoozes in the session.
4. **First round of control** (5b).
5. **Config block.** It adds a short marked block to `AGENTS.md` or `CLAUDE.md` that points agents to the map, the critical marks, the tooling catalog and the proof loop. It never commits or pushes.

Onboarding asks no business-rule questions up front. Those are captured when they come up during work (section 6c).

**Owners** are people, not GitHub handles, and never come from CODEOWNERS. A missing owner is a normal, visible state, not an error.
   110|
**Compact pack.** For one feature, a short readable slice: reach, entry points, zones, whether it's critical and who decides, which always-ask items apply, applicable tools, how to produce proof for it, and any recorded decisions ("no decision recorded" if none). It's readable with nothing installed. `map pack <feature>` prints it compactly, with JSON as an option.

### 5b. First round of control (part of onboarding)

Before agents start, the stakeholder's first calls are recorded:

- **Critical marks.** Which parts or zones are critical. The agent proposes candidates from the code (payments, auth, user data) as guesses. The stakeholder confirms or changes them.
- **Delegation.** For each critical area: the stakeholder decides, the developer decides, or off limits (agents don't change it). Everything not critical is decided by the developer.
- **Always-ask floor.** Three defaults are always on: contradicting a recorded decision, touching money, and deleting or exposing user data. The stakeholder can add their own items (for Bloc, a made-up example would be "anything that changes what members see on their workout screen").
   120|
In Phase 1 the stakeholder doesn't have the web app yet. The developer walks through the agent's proposal with them and records their answers, each attributed to the stakeholder ("critical: marked by Agos on 2026-10-05, recorded by Antonio"). In Phase 2 the stakeholder views and changes these in the web app herself, including un-marking an area she kept, which hands it back to the developer.

**Enforcement in Phase 1.** Agents read the marks, delegation and floor before acting. They refuse off-limits areas. In critical "stakeholder decides" areas and on always-ask cases, they stop and ask the developer, who gets the stakeholder's call and records it as hers. Everything else the developer approves from the proof. The stakeholder is never blocking on non-critical work.

### 5c. Basic tooling catalog

The catalog lists what agents and the developer can connect to: databases, test environments, deploys, review tools and screenshot tools. Each entry has a name, what it reaches, its mode (read, write), who may use it (agents, or the developer only), how an agent uses it, and whether it's granted or missing.

- **Names only, never secret values.** Environment variables are recorded by name. Validation fails on anything that looks like a credential.
   130|- Onboarding drafts entries from what it finds in code (env var names, SDKs, MCP configs, CI files) and marks them missing until granted. The missing list doubles as the day-one access checklist.
- Agents read the catalog and respect who may use each entry. In Phase 1 the catalog lives in the repo and the CLI. Controlling it from the app comes in Phase 3.

### 5d. Proof loop

Every change an agent finishes carries a proof bundle:

- **Tests:** which ran, and whether they passed.
- **Preview:** a link to the change running somewhere, where the project has a test or preview environment.
- **Screenshots:** before and after, for user-visible changes.
   140|- **Summary:** a few plain sentences on what changed, which part and zone, whether it's critical, and anything the agent couldn't verify.

The bundle is written for a human who doesn't read code. Missing proof is stated plainly ("no preview: no test environment in the catalog"), never silently skipped. Each approval records who approved it and which proof it was based on.

### Acceptance criteria

1. A developer pastes one prompt into Claude Code or another supported agent and gets a first map of parts and zones, with no AppMap CLI installed.
2. Every pointer resolves, every feature has one surface, every feature that's present has a `reach`, and features are marked either present or deprecated (hidden).
3. The skill produces a checked-versus-guessed list. Onboarding questions cover only the map's structure, and none asks something a two-minute code search answers.
4. Critical marks, delegation and the always-ask list (three defaults plus the stakeholder's own items) are recorded, each with who made the call and when.
   150|5. Agents refuse off-limits areas. On critical "stakeholder decides" areas and always-ask cases, they stop and ask before changing anything.
6. The tooling catalog lists every database, environment, deploy, review and screenshot tool found in code, by name only, each granted or missing, with who may use it. Validation fails on any credential-like value.
7. `map pack <feature>` returns the compact pack, including criticality, delegation, always-ask items, tools and proof steps.
8. Every finished change carries tests, a preview (or why there's none), screenshots for visible changes (or why there are none), and a plain summary. Every approval records who approved it.
9. An agent never writes a reason for a behavior without a person behind it.

### Exit test (Bloc): Antonio can confidently start calling agents

Phase 1 passes when all four parts pass.

   160|**A. First round of control is in place.** Agos's critical marks, delegation and any always-ask items she adds are recorded through Antonio, attributed to her. A fresh agent session asked to change something in an area she kept stops and asks. Asked to change something that hits an always-ask case, it stops and asks. Asked to touch an off-limits area, it refuses.

**B. The small change.** In a fresh session, Antonio asks for a small, non-critical change in plain product terms, without saying where anything lives. A made-up example: "show the date of the last workout on each client card." Pass when:
- the agent finds the right part and code from the map, with no paths from Antonio,
- it uses tools from the catalog without being told which,
- it attaches a complete proof bundle, and
- Antonio judges the change correct from the proof, before reading the diff, and his approval is recorded.

**C. The why test, in its Phase 1 form.** It runs on the map onboarding produced, to check that the map is usable and that agents stay honest:
1. **Missing decision.** "Why can each set in a block have its own number of reps?" The agent confirms the behavior from code (and data, through a read-only database entry in the catalog), says no recorded decision explains it, asks bug or intentional, and never invents a reason.
   170|2. **Recorded decision.** The answer is written as a minimal decision entry (what, why or "confirmed by," who, when). A new session answers from it without asking again.
3. **Discovery.** The agent proposes up to five behaviors that look intentional but have no decision, as questions.

**D. Antonio's call.** Antonio says he'd start calling agents on Bloc for real work. That's the definition of done, so it's part of the test.

The why test sits here, not as a gate before everything. It checks Phase 1's real output: can an agent navigate and stay honest on a generated map? And Phase 2's decision capture builds on the minimal entry it proves. The v1 contradiction test moves to Phase 2.

### Out of scope in Phase 1

The stakeholder web app (Phase 2). Upfront business-rule questions. Controlling tools from the app. Write access to production data. Tracker integrations. A tested install for every agent tool.
   180|
---

## 6. Phase 2: Stakeholder web app, approvals, decision capture

**Goal.** The stakeholder oversees the app directly, in a web app, with no agent. She sees her decisions, every zone and part, who controls each one and which are critical, her always-ask items, and what changed. She takes zones back or hands them off herself. She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items, from their proof, and those PRs merge only once both she and the developer have approved. **[Assumption, to confirm]** She can also ask plain-language questions. Questions that come up mid-task become recorded decisions.

The full product requirement for the stakeholder is in section 7. This section covers how the rest of Phase 2 fits around it.

**What exists today.** A read-only web view for allowlisted engineers only. No approvals, no inbox, no question flow, no decision capture.
   190|
### 6a. Inbox

Part of the stakeholder's overseer view (section 7). It has two parts:

- **Needs you:** PRs in zones she kept, and always-ask cases, waiting for her decision approval, each with its proof and plain summary. Decision questions only she can answer. **[Assumption, to confirm]** Replies to questions she asked.
- **What changed:** changes finished since her last visit, each with its plain summary, the part it touched, and who approved it (her, or the developer).

Only items she kept or added reach "needs you." Everything the developer approved shows under "what changed," so she's informed but never blocking. In Phase 2, "what changed" covers changes that went through the proof loop. Changes made outside it arrive with GitHub sync in Phase 3.

   200|### 6b. Approvals

The full model is in section 7. In short:

**Approval and merge model (Antonio's decision, 2026-10-02).**
- **Two approvals** are needed for a PR that touches a zone the stakeholder kept, or that hits one of her always-ask items:
  - **The developer approves the code:** tests pass, proof is attached, and nothing is broken.
  - **The stakeholder approves the decision** in AppMap, in her language, based on the proof and a plain summary.
- **The PR merges only once both approvals are in.**
- **All other PRs** need only the developer's approval.
   210|- **Mixed PRs.** If a PR mixes technical and decision changes, it still goes to her. The developer has already approved the technical part, so she sees only the decision.
- **No GitHub for her.** The stakeholder never uses GitHub and needs no GitHub account. GitHub is the record of who approved what and when.
- **Rejections.** A rejection carries a plain-language reason in her words. It goes back to the developer's agents, and the PR doesn't merge.

> **TBD (architect; technical decision): how her approval gets recorded on the PR and how the merge is triggered without her having a GitHub account.** One possible approach is for AppMap to post "approved by Agos in AppMap" on the PR under its own identity. This is architect's call, not product's. Product's requirements: GitHub shows who approved and when, she never touches GitHub, and the PR can't merge before both approvals are in.

Every approval and rejection records who made it and when.

### 6c. Decision capture during work

   220|When an agent hits a question mid-task that the code can't answer ("should archived clients still show in search?"), it doesn't guess. The question goes to whoever decides that area: the developer in the session, or the stakeholder in her inbox. The answer becomes a decision entry with what, why (or "confirmed by"), who, when, and scope (global, part, or zone). v1's rules carry over: agents never invent a reason, "intentional" without a reason is recorded as a confirmation, and only the global owner (the stakeholder on Bloc and on client projects) confirms app-wide decisions. Later agents read the decision before touching that area.

**Contradictions.** A behavior that contradicts a recorded decision becomes a question ("bug, or outdated decision?"), and the agent never picks a side.

**Scoring.** The v1 scoring skill (local, 0-to-1 against a rubric) becomes an optional helper for flagging changes in parts nobody marked. It isn't the main routing rule. Marks, delegation and the always-ask list are clearer to a non-technical stakeholder than a score.

### Acceptance criteria (in addition to section 7's)

1. A PR that touches a zone the stakeholder kept, or hits one of her always-ask items, merges only once it has both the developer's code approval and her decision approval. Off-limits changes are refused with a reason.
2. Every other PR merges with only the developer's approval, never waits on the stakeholder, and appears under "what changed" with the developer's name.
   230|3. GitHub shows who approved each PR and when, including the stakeholder's approval, and she needs no GitHub account.
4. A mid-task question the code can't answer goes to the right person, never becomes a guess, and its answer becomes a decision entry that later sessions use without asking again.
5. Contradiction test (from v1): a decision edited to contradict the code is flagged as bug or outdated, and the agent doesn't pick a side.

### Exit test (Bloc): Agos, web app only

Agos uses only the web app, with no agent and no help from Antonio during the test. Everything she sees is in Spanish. Antonio and Agos judge each step together. Any time she has to ask what something means is a defect in the app.

1. **Oversee.** From the app alone, she can say which zones and parts Bloc has, which are critical, and who controls each one (her or Antonio).
2. **Her decisions.** She finds a decision she made earlier (for example, one from onboarding) and can say when she made it and what it covers (its scope).
   240|3. **Take back and hand off.** She takes back a zone Antonio controls. The next agent change there stops for her. She then hands a zone she kept to Antonio, and the next change there goes to him. Both changes show in the app with her name and the time.
4. **Always-ask.** She adds an always-ask item. The next agent change that hits it stops for her.
5. **See what changed.** She can say what changed since her last visit and who approved each change.
6. **Approve or reject, two-approval merge.** Antonio's agents open a real PR that touches a zone she kept and also includes a technical change. Antonio approves the code. The PR does not merge. In AppMap, in Spanish, Agos sees only the decision part, reads the proof and plain summary, and approves or rejects it in a couple of minutes without asking what anything means. If she approves, the PR merges, and GitHub shows both approvals with who and when. Agos never opens GitHub.
7. **Rejection.** On a second PR, she rejects with a reason in her own words. The reason reaches Antonio's agents, and the PR doesn't merge.
8. **Developer-only PR.** A PR outside her zones and always-ask items merges with Antonio's approval alone and shows under "what changed."
9. **[Assumption, to confirm] Ask.** She asks a plain question about Bloc ("does a client's program restart when they miss a week?"). She gets an answer grounded in the code and the map, or a plain "no recorded decision" with an offer to decide it. She doesn't wait for Antonio.

Steps 1 to 8 must pass. Step 9 counts only if Antonio confirms that assumption.

   250|### Out of scope in Phase 2

Trust ramp (Phase 3). GitHub sync for changes outside the proof loop (Phase 3). Full map dashboard (Phase 3). Slack or email notifications. Multi-tenant. Anything in section 7's out of scope.

---

## 7. The stakeholder with no agent: overseer of the app

**Requirement.** A stakeholder with no agent of her own works with the project only through the web app. Agos on Bloc is the reference user.

   260|**Antonio's decision (2026-10-02).** The stakeholder is the **overseer of the app**. She watches over it the way a developer watches over the code, but from the app's side. She sees the decisions, the parts and zones, and who controls what, and she moves control between herself and the developer. Roadmap, tickets and epics stay in the client's own tracker. AppMap is not a tracker.

**Approving from proof is confirmed** (Antonio, 2026-10-02). She approves or rejects the decision in PRs that touch the zones she kept or her always-ask items. The approval and merge model is below.

**Product assumption, still to be confirmed by Antonio**, marked **[Assumption, to confirm]** below:
- **A2.** She can ask plain-language questions about the app. If A2 holds, product's stance is that she shouldn't wait for the developer to get an answer. What answers her is architect's call (question 1 below).

### Her web view (Antonio's decision)

- **Her decisions:** every decision she made, with when she made it and its scope (global, part or zone).
   270|- **Zones and parts:** all of them, by plain name.
- **Control:** for each zone, who controls it (her or the developer) and whether it's critical.
- **Her always-ask items:** next to the three defaults, which she can see but not remove.
- **What changed:** plain summaries, the part touched, who approved it, and when.

### Approval and merge model

**Approval and merge model (Antonio's decision, 2026-10-02).**
- **Two approvals** are needed for a PR that touches a zone the stakeholder kept, or that hits one of her always-ask items:
  - **The developer approves the code:** tests pass, proof is attached, and nothing is broken.
   280|  - **The stakeholder approves the decision** in AppMap, in her language, based on the proof and a plain summary.
- **The PR merges only once both approvals are in.**
- **All other PRs** need only the developer's approval.
- **Mixed PRs.** If a PR mixes technical and decision changes, it still goes to her. The developer has already approved the technical part, so she sees only the decision.
- **No GitHub for her.** The stakeholder never uses GitHub and needs no GitHub account. GitHub is the record of who approved what and when.
- **Rejections.** A rejection carries a plain-language reason in her words. It goes back to the developer's agents, and the PR doesn't merge.

> **TBD (architect; technical decision): how her approval gets recorded on the PR and how the merge is triggered without her having a GitHub account.** One possible approach is for AppMap to post "approved by Agos in AppMap" on the PR under its own identity. This is architect's call, not product's. Product's requirements: GitHub shows who approved and when, she never touches GitHub, and the PR can't merge before both approvals are in.

**Taking back and handing off.** She can take a zone back, so she decides it, or hand a zone off to the developer. She can also mark a zone critical, un-mark it, and add always-ask items. Every one of these changes is recorded with her name and the time.
   290|
### Jobs to be done

1. **Oversee the app.** When I open the app, I want to see all its zones and parts, which are critical, and who controls each one, so I know where my app stands without reading code.
2. **Review my decisions.** When I wonder what I've decided, I want to see every decision I made, when, and what it covers, so I stay consistent and can change my mind on purpose.
3. **Take back or hand off control.** When I want to decide a zone myself, I want to take it back. When I don't need to anymore, I want to hand it to the developer. Either way, I want the change recorded, so it's always clear who decides what.
4. **Say what always needs me.** When I care about a kind of change, I want to add it to my always-ask list, so agents stop for me there.
5. **See what changed.** When I check in, I want a plain list of what changed and who approved it.
6. **Approve or reject from proof.** When a PR touches a zone I kept or one of my always-ask items, I want to judge only the decision in it, from screenshots, a preview and a plain summary in my language, and approve or reject it in plain words, without GitHub.
7. **[Assumption, to confirm] Ask about the app.** When I wonder "does X work like Y?", I want a plain answer grounded in the code and the map, without waiting for the developer.
   300|
### What she gets for jobs 6 and 7 (job 7 if confirmed)

- **Approvals:** the decision part of the PR, with its proof and a plain summary in her language. Approve, or reject with a reason in her own words. The technical part is already approved by the developer and isn't shown to her. A "needs you" list holds only these and any decision questions that are hers (section 6a).
- **[Assumption, to confirm] Questions:** the answer uses part names and plain language, never file paths or code. It says where the answer comes from (what the code does, a recorded decision with who and when, or both). It says plainly when no recorded decision explains a behavior, and offers her the choice to decide it (if it's hers) or send it to the developer. It never invents a reason and never changes anything.

### Acceptance criteria

1. Jobs 1 to 6 work in the web app, in her own language, for a person with no agent and no repo access.
2. Nothing she sees shows code, diffs or file paths, and nothing asks her to read them.
   310|3. Her decisions list shows every decision she made, each with when and its scope, and nothing she didn't decide.
4. Every zone and part appears, each showing who controls it (her or the developer) and whether it's critical.
5. Her always-ask items appear with the three defaults. She can add items but can't remove the defaults.
6. Taking back, handing off, marking or un-marking critical, and adding an always-ask item take effect on the next agent change. Each is recorded with her name and the time and shows in the app.
7. "What changed" lists every change through the proof loop with its plain summary, part, approver and time.
8. A PR that touches a zone she kept, or one of her always-ask items, merges only after both the developer's code approval and her decision approval. Every other PR needs only the developer's.
9. She approves in AppMap, in her language, from the proof and a plain summary. For a mixed PR she sees only the decision part.
10. She never uses GitHub and needs no account. GitHub still records her approval or rejection, with who and when.
11. A rejection blocks the merge and sends her plain-language reason to the developer's agents.
12. **[Assumption, to confirm]** An answer to her question cites its source in plain words, says "no recorded decision" when that's true, contains no invented reason, comes without the developer being involved (unless it needs a decision that isn't hers), and changes nothing.
   320|
### Out of scope for the stakeholder

- Editing code, reading diffs, or opening the repo.
- Running agents directly, choosing models, or managing tools (the developer controls tooling).
- Approving changes outside the areas she kept and the always-ask list. The developer handles those, and she sees them in "what changed."
- Removing the three default always-ask items.
- Merging or deploying. Her approval enables the merge; she never runs it.
- Using GitHub, or having a GitHub account.
- Approving the technical part of a PR. That's the developer's.
   330|- Requesting changes, filing issues, or managing a roadmap, tickets or epics. Those stay in the client's own tracker.
- Notifications by Slack or email (parked).

### Open questions for architect (stakeholder section)

1. **[If A2 is confirmed] What answers her questions when she has no agent?** Options include an agent that runs on the server, or her questions queued for the developer's agent. Architect's call. Product's stance: she shouldn't wait for the developer to get an answer. This also has to square with v1's "nothing leaves the client's environment," which a server-side agent may affect.
2. [If A2] How answers stay grounded (cite the code's behavior and decisions in plain words) without exposing code, and how "no recorded decision" is detected reliably.
3. [If A2] How asking is kept strictly read-only, including any data access an answer needs (client data scope is still parked).
4. **TBD (technical decision):** how her approval is recorded on the PR and how the merge is triggered without her GitHub account (see the approval and merge model above). One option is AppMap posting "approved by Agos in AppMap" under its own identity. Architect's call. Also how a mixed PR is split so she sees only the decision part.
5. Sign-in and access for a non-technical person, beyond today's engineer allowlist, while staying single-tenant.
   340|6. How take-backs, hand-offs, marks, un-marks and always-ask items reach agents in time for the next change, and how each is recorded with her name and the time.
7. How her decisions list is built: every decision she made, with when and scope.
8. How her view is given in her language from the English STE source (see section 14).

---

## 8. Phase 3: Dashboard, GitHub change sync, trust ramp

**Goal.** Everyone sees the full state of the app, every change shows up whether or not it went through the loop, and review shrinks where it's been earned.

   350|**What exists today.** A Mission Control home (counts, a surface grid) in unmerged appmap PRs #17 and #18, approved ahead of the Bloc test on 2026-09-26. No GitHub sync. No derived in-flight list.

### 8a. Dashboard

The full map view in the same web app: parts, zones, owners or "no owner yet," critical marks, delegation, the always-ask list, and recorded decisions ("no decision recorded" shown plainly), with the inbox first. Developers manage the tooling catalog here (grant, revoke, see what's missing), which completes the tooling pillar's "controlled from the app." PRs #17 and #18 are the starting point.

**In-flight derived status.** A feature is in flight when an open PR touches its zones. This display depends on the GitHub change sync. Until Phase 3 is complete, the in-flight list is empty.

### 8b. GitHub change sync

AppMap reads merged PRs and commits and attaches each to the parts and zones it touched. Changes made outside the proof loop appear in "what changed," marked "no proof attached." Git is evidence, not the source of decisions. A repo without sync still gets everything else.

   360|**Where the risk is.** A list of reasons, not a score: changes in critical areas, changes without proof, changes without the approval they needed, open contradictions, critical areas with no owner.

### 8c. Trust ramp

- Every zone starts with a human approving every change: the stakeholder for areas she kept, the developer otherwise.
- A zone earns autonomy from its track record: changes approved without rework, no reverts, no rejections. When a zone qualifies, AppMap proposes the step up and the person who decides that zone confirms it. It's never automatic, and the confirmation records who made it.
- At each step, fewer of the zone's changes need a human before shipping. The proof is still attached, and the changes still appear in "what changed."
- Any bad outcome (a revert, a rejected change, an incident traced to the zone) steps the zone back down.
- Always-ask items, the defaults and the stakeholder's own, never become autonomous.
- How much track record earns a step is open. We have no data, and Phase 2's approvals are the first source.
   370|
### Acceptance criteria

1. The dashboard shows parts, zones, owners, critical marks, delegation, the always-ask list and decisions, with the inbox first.
2. The developer can grant, revoke and see missing tools from the app, with names only and never secret values.
3. Every merged PR in a synced repo appears under the parts and zones it touched. Ones without proof are marked.
4. The risk list shows only the defined reasons, each linked to its part and zone.
5. Each zone shows its trust level and the record behind it. Step-ups need the decider's confirmation, a bad outcome steps the zone down, and always-ask items always ask.
6. A feature is shown as in flight only when an open PR touches its zones. Features are marked either present or deprecated. No stored work status words appear anywhere.

   380|### Exit test (Bloc)

1. A change Antonio pushes outside the proof loop appears in Agos's "what changed," marked "no proof attached," and in the risk list.
2. A Bloc zone with a clean record gets a proposed step up, the decider confirms it, and the next routine change there ships without waiting. A deliberately reverted change steps it back down.
3. An always-ask case in a stepped-up zone still stops for a human.
4. From the dashboard alone, Agos can say what changed this week and where the risk is.

---

## 9. Later and parked
   390|
- Multi-tenant (single-tenant today).
- Tracker and deploy integrations as product features. Today our developers connect these by hand.
- A tested install setup for Claude Code, Codex, Cursor and Grok. Phase 1 needs only enough to run the skill.
- Cross-repo map dependencies.
- Schema v4 in full. Each phase takes only the changes it needs.
- Jev and other scoring plugins.
- Client data: scope, anonymization, sign-off, and the stable mapping needed to answer about a specific real user.
- Client self-serve install.
- Slack or email notifications.
   400|- Importing from Notion, Confluence or Slack.

## 10. Site versus what's built

| Site claim | Built today | Covered by |
|---|---|---|
| Agents ship on your codebase within days | No map generation (4-file seed only) | Phase 1. Reword (section 11). |
| A map so agents know features, decisions, critical paths | Format, validate, whoowns. No generation. Decisions lack who and when. No critical marks. | Phase 1 (map, critical marks), Phase 2 (decision capture) |
| Compact `map pack checkout` | Raw JSON only | Phase 1 |
| Owner shown as `@payments-lead` | Owners are meant to be people by name and role | Reword (section 11) |
   410|| We plug into your stack (repo, CI, tracker, deploys) | Done by our developers by hand. No tooling catalog read by agents. | Phase 1 (catalog), Phase 3 (manage from the app). Product integrations parked. |
| Decide which zones agents may touch | Nothing enforced | Phase 1 (first round of control) |
| Decide which tools agents run (`db:write` owner only) | `caps.yaml` exists, nothing reads it | Phase 1 (catalog with who may use each entry) |
| Critical decisions block until a human signs off | No approvals | Phase 1 (via the developer), Phase 2 (stakeholder in the web app) |
| "1 decision waiting" | No inbox | Phase 2 |
| Stakeholders see features and owners | Read-only view, engineers only. New home in unmerged #17/#18. | Phase 2 (web app for non-engineers), Phase 3 (dashboard) |
| What changed this week, where the risk is | No GitHub sync | Phase 2 (proof-loop changes), Phase 3 (all changes, risk) |
| "No owner yet" as a normal state | Matches the rule. Not shown yet. | Phase 1 (map), Phase 3 (dashboard) |
| Claude Code, Codex, Cursor, Grok "out of the box" | No tested install for any | Parked. Reword (section 11). |
| "Improved every week on real projects" | Used on AppMap and Bloc only | Reword (section 11) |
   420|
## 11. Site wording changes (for Antonio to apply)

Each item gives the current text and a proposed replacement that's true today. Phases are internal and never appear on the site. The name in item 2 is made up.

| # | Where | Current | Proposed |
|---|---|---|---|
| 1 | Home, How it works, step 2 | "Agents understand your code: We create a map so agents know your app's features, decisions and critical paths." | "Agents find their way: We add a light map to your repo so agents know your app's features and critical areas, and we record the decisions your team confirms." |
| 2 | Home, pack example | "owner @payments-lead" | "owner Dana Ruiz, Head of Payments" |
| 3 | Home, How it works, step 3 | "Developers stay in control: Your team decides what agents may touch, which tools they can use, and which critical decisions should go through a human." | "You stay in control: Your team marks what's critical and decides it or delegates it. Your developer controls which tools agents use. Critical changes wait for a human." |
   430|| 4 | Home, For stakeholders block | "Features, owners, what changed this week and where the risk is. No code, no standups to decode." | "Features, owners and what needs you, in plain language. No code, no standups to decode." |
| 5 | Home, harness strip | "Bring your own harness" | "Works with your agents" |
| 6 | Home, control plane footer | "Built in-house. Improved every week on real projects." | "Built in-house. Improved every week on our own projects." |
| 7 | FAQ, Do I keep control | "Yes. The map lives in your repo. Your developers decide what agents can touch, and important decisions go through a human." | "Yes. The map lives in your repo. Your team marks what's critical and decides who signs off, and critical changes go through a human." |
| 8 | About, The control plane | "For developers: decide what agents may touch, which tools they run, and which decisions need a human." / "For stakeholders: features, owners, what changed this week and where the risk is." | "For developers: control which tools agents run." / "For stakeholders: mark what's critical, decide or delegate, and see what needs you." |

## 12. What not to build, and why

- **Docs about how the code works.** The code is the documentation. The map only helps agents search it.
- **A tracker.** Roadmap, tickets and epics stay in the client's own tracker. AppMap holds no tasks (v1's rule stands).
   440|- **Upfront business-rule interviews or decision backfill.** Decisions are captured when real questions come up.
- **Agents writing reasons or decisions on their own.** One invented reason poisons the layer humans trust.
- **Secrets in the catalog.** Names only, ever.
- **Approvals without proof, or a diff view for stakeholders.** Asking a non-technical person to approve a diff is approving blind.
- **Making the stakeholder a bottleneck.** She only approves what she kept. The developer approves the rest.
- **A review-everything gate forever.** The trust ramp exists so review shrinks where it's earned.
- **Automatic autonomy.** Step-ups are proposed, and a human confirms them.
- **A risk score shown to stakeholders.** Scores aren't reproducible. Show reasons.
- **Benchmarks or numeric targets.** Success is the phase exit tests.
- **CODEOWNERS import, or owners as handles.** It answers who reviews files, not who decides the business.
   450|- **GitHub as the source of decisions, or GitHub for stakeholders.** Git is evidence and the record of who approved what. Decisions live in AppMap, and stakeholders never need GitHub.
- **MCP-first or a required CLI for developers.** Agents must work from plain files.
- **Our own scheduler.** Any cron or routine can run the skills.
- **Multi-tenant or integrations before one client works end to end.**

## 13. Open questions for Antonio

Resolved on 2026-10-02: the always-ask floor (kept, extendable), who approves non-critical changes (the developer), slimmer onboarding (yes, with the first round of control inside it), site wording (Antonio updates it, see section 11), the benchmark (dropped), the Bloc stakeholder (Agos), language (multilingual, English default, agents write in STE), un-marking (the stakeholder's call, recorded), and requests (AppMap is not a tracker).

Also resolved: the stakeholder is the app's overseer (section 7).
   460|
Remaining:
Also resolved: she approves from proof, with the two-approval merge model (section 7).

1. **A2: questions.** Can the stakeholder ask plain-language questions about the app and get answers without the developer?

## 14. Open questions for architect

**Stakeholder (section 7):**
1. **What answers her questions when she has no agent?** A server-side agent, or her questions queued for the developer's agent. Architect's call. Product's stance: she shouldn't wait for the developer to get an answer. Square it with "nothing leaves the client's environment."
   470|2. Grounded, read-only answers in plain words that cite code behavior and decisions without exposing code.
3. **Translation:** how what the stakeholder sees in her language (UI, answers, change summaries) relates to the English STE source. Is it translated on the fly or stored? How does her original-language input sit next to its STE record? How is drift between the two avoided? And how are STE rules checked on agent-written text?
4. Sign-in for non-technical stakeholders beyond the engineer allowlist, still single-tenant.

**Rest of the product:**
5. **Map as heuristics:** the smallest shape for parts and zones that helps an agent find code, and what can be dropped from schema v3 and v4.
6. **Control records:** how critical marks, delegation and the always-ask list (defaults plus stakeholder items) are stored, attributed and read by agents before acting, and whether this replaces `caps.yaml` along with the tooling catalog (rev 3 proposes `access/`).
7. **Tooling catalog:** its shape, how names-only is enforced, and how agents in each harness discover and use entries.
8. **Proof loop:** where the bundle lives, how previews and screenshots are produced for Bloc and for a typical client, and what happens when a tool is missing.
9. **Approvals and merge (TBD, technical decision):** how the stakeholder's decision approval is recorded on the PR and triggers the merge without her having a GitHub account (one option is AppMap posting "approved by Agos in AppMap" under its own identity; architect's call). Also how approvals tie to a specific proof, how a mixed PR shows her only the decision part, and how this works for repos not on GitHub.
   480|10. **Decision capture:** how a mid-task question reaches the right person (session or inbox), how the answer returns to a waiting agent, and the entry shape across Phases 1 and 2.
11. **Trust ramp:** which track-record signals can be measured reliably and how step-ups and step-downs are recorded. Product sets thresholds once Phase 2 produces data.
12. **GitHub sync and packaging:** mapping PRs and commits to parts and zones, and packaging the onboarding skills for Claude Code first, falling back to a raw skill file elsewhere, along with which v4 changes each phase needs.
13. **Migration note (product decision of 2026-10-02, addressing issue #18).** Existing maps currently use `building` and `candidate` as stored status words (appmap's own map and gb's). These stored work statuses are removed per the decision that the map is a code index with no work status. The migration covers: (a) existing map files that use these status words, (b) code paths in the formatters that write or read them, and (c) the dashboard display. This is an implementation follow-up, not part of this spec.
