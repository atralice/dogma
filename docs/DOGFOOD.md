# Dogfood log: AppMap on AppMap

AppMap is installed on its own repo: `.map/`, the AGENTS.md block (imported by CLAUDE.md), the control hook in `.claude/settings.json`, and the Map, Decisions and Control pages. This log records what happened when the tool was used to build itself, what broke, and what changed because of it. Newest entries go at the end of each section.

## What is installed

| Piece | Where | Status |
|---|---|---|
| Map (4 surfaces, 20 features, 9 zones) | `.map/` | `map validate` passes; every code file is in a zone |
| Control | `.map/control.yaml` | Antonio is developer and stakeholder. He keeps sign-in, preview sign-in and the core library. |
| Decision log | `.map/decisions/` | Chains with `supersedes`; 8 decisions by Antonio, 4 proposed by Claude and waiting for him |
| Tool catalog | `.map/tools.yaml` | 9 tools, 6 granted (review, 2 environments, deploy, screenshots, setup script); 2 plugins and the database missing until the developer grants them. |
| Agent instructions | `AGENTS.md`, `CLAUDE.md` | Claude Code reads CLAUDE.md, which imports AGENTS.md |
| Control hook | `.claude/settings.json` | `map hook` before every Edit/Write |
| Web | https://web-appmap-pr-24.up.railway.app/r/atralice/appmap/map | Live on the Railway PR preview; reads the map from its own branch |
| Local preview | `npm run preview:map --workspace=@appmap/web` | Same pages from disk, no sign-in |

## Findings and what changed

Each finding names what went wrong, how it showed up, and the fix.

1. **Claude Code never saw the AppMap block.** The block went into AGENTS.md, and Claude Code reads CLAUDE.md only. Found by reading the session's own instructions. Fix: CLAUDE.md imports `@AGENTS.md`, and the onboarding skill now does this for Claude Code users.
2. **A glob bug hid every drift error.** `files.some(globMatcher(g))` passed the array index into picomatch as `returnObject`, so every glob "matched". Found by the first drift test. Fix: `globMatcher` wraps picomatch. The real map then had to pass real drift checks.
3. **YAML flow lists broke on Next.js paths.** `entry: [web/src/app/r/[owner]/...]` is invalid YAML. Found by `map validate` on the first draft of our own map. Fix: block lists in the map; the skill says brackets are fine in `entry`.
4. **The validator rejected Next.js route folders.** `entry` refused `[` and `]` as glob characters. Fix: `entry` rejects only `*`, `?`, `{`, `}`; SCHEMA.md documents how zone globs treat brackets.
5. **A stale CLI bundle reported new fields as unknown.** After the schema grew `appears_in`, `node cli/bin/map.mjs validate` warned "unknown field" until the bundle was rebuilt. This is the exact failure the CI bundle check exists for. Fix: CI already fails on a stale bundle; `scripts/worktree-init.sh` rebuilds it.
6. **The hook does not start in the session that adds it.** Claude Code loads a new project settings file at session start. Found with a sentinel test. Fix: the skill says the hook works from the next session.
7. **Inheritance makes most features look critical.** Keeping the core library marks every feature whose zones list `core` as critical: 9 of 12. That is correct by the rules, and noisy. `map check` stays quiet for files outside kept zones (feature marks apply only to `entry`), so agents are not blocked; packs and the map show the ▲. Open question for Antonio (proposed decision `feature-marks-apply-to-entry`).
8. **Agents cannot make decisions, but the user asked the agent to record its own.** The spec says an agent never writes a reason without a person behind it. Fix: people can be agents (`agent: true`), and an agent's decision must be `status: proposed`. Packs show it as a question; the Decisions page has Confirm and Reject, which write a new entry that supersedes it.
9. **Decisions had no history.** Changing a decision meant editing it. Fix: the log is append-only; `supersedes` links make chains, and `reduceDecisions` folds them to the head of each chain. The validator rejects forks, loops and successors dated before their predecessor.
10. **A reason was invented while recording.** The first draft of `edits-become-prompts` had a "why" that Antonio did not say. Caught on review and removed; his own words stay in `said`. Lesson: the recorder writes only what the person said.
11. **The PR preview showed the v3 map from `main`.** The web app read every repo's default branch. Fix: it reads the deploy's own branch (`RAILWAY_GIT_BRANCH`, or `APPMAP_MAP_BRANCH`) when the repo has it.
12. **Railway skipped every push to the PR.** All five deploys were SKIPPED ("no changes to watched files"). Workaround: deploy the commit by hand with `serviceInstanceDeployV2`. Recorded in the tool's `how` in the catalog.
13. **The browser pane cannot run local files.** `file://` pages render as static snapshots, so the preview needs a server. Fix: launch config `map-preview` serves `web/.preview`; the preview writes pages at the app's own paths so the header links work.
14. **A test script selected the wrong row.** `section > div` matched a wrapper, so "Grant" seemed to revoke another tool. The page was right; the selector was wrong. Lesson: name controls; map nodes now have `aria-label`s.
15. **`gh` can attach screenshots.** The first plan said GitHub's API cannot attach images. Antonio corrected it; proof bundles now attach screenshots with `gh pr comment --attach`.

16. **The live Map page listed a proposed decision as an app-wide rule.** Found on the Railway preview: the Map page and feature pages read the raw log, not the reducer. Fix: every view shows only the head of each chain, and proposed decisions carry "Proposed, waiting for a person".
17. **The real loop works end to end.** Signed in on the PR preview through production (GitHub App already installed on atralice/appmap and atralice/gb), granted two tools on the live Control page, applied the generated prompt as the agent, validated, committed, deployed by hand, and posted a filled proof bundle with a screenshot on PR #24. The prompt named the right person because `people[].github` matched the signed-in login.
18. **The prompt asked for `map proof <part>`, but a tool grant has no part.** Found while applying the prompt. Fix: `map proof` works with no target, and edit prompts say `map proof zone:map-files`.
19. **Applied edits stayed in the draft.** After the grant landed, the Control page still showed both grants as queued. Fix: each page drops pending edits that its data already shows.
20. **The hook could not be tested in a live session.** Claude Code loads it at session start, and a headless `claude -p` run could not sign in (expired OAuth; the agent must not sign in). It is verified by piping the exact PreToolUse payload: `ask` for kept areas, nothing elsewhere. Open a new Claude Code session in this repo to see the prompt yourself.
21. **The worktree setup script works.** `bash scripts/worktree-init.sh` ran end to end on this worktree (install, builds, bundle, validate, doctor).

22. **A fresh agent generated a valid map from code alone.** In about 25 tool calls, an agent with no context ran the onboarding skill on a clean copy of this repo, using `npx github:` for the CLI. It made 4 surfaces, 20 features and 9 zones, recorded control, wrote AGENTS.md and CLAUDE.md, and `map validate` passed. Its report drove items 23 to 27.
23. **The hand-kept map had drifted.** The generated map listed features built in this session that our own map lacked: the decisions log, `map doctor`, the Map, Decisions and Control pages, edit-as-prompt, the local preview and the UI gallery. Nothing flags a missing feature (drift checks catch dead pointers, not new code inside a zone). Fix: the map now has them (20 features, 4 surfaces). Idea for later: flag new route files and CLI commands that no feature points to.
24. **The skill had gaps.** It called square brackets "fine" (they break YAML flow lists), never mentioned `requires` or `map doctor`, never said where decisions live, did not handle a hook that is already installed, and did not warn that marking a shared zone spreads to every feature. Fix: all five are in the skill now.
25. **"Not mapped yet" counted test files.** Fix: tests (`__tests__/`, `*.test.*`, `*.spec.*`) are left out; `map validate --verbose` lists every unmapped file.
26. **One test command was not enough.** This repo has three suites. Fix: `proof.tests` takes a command or a list.
27. **One critical zone made 16 of 20 features look critical.** Both runs saw it. Fix: the index says `[uses critical zone: core]` instead of `[critical]`, and the Map canvas puts ▲ on parts marked themselves and on the kept zone, not on every feature that uses it. The panel still says it is critical and why.

28. **The decision list was too much text and hard to follow.** Antonio's first look: no ids, and no structure. Fix: a decision is now a question with an answer, in the TypeSafe Jev shape (yes/no, choice or score). It has a D-number for people and a uid for links. It is assigned to the person who decides its area. The page groups decisions like the Map (by surface, app or audience, plus whole app and code areas) and shows one line each; the full question, options, reasons and history open on click. "Waiting for you" lists the signed-in person's open questions. Reject is gone: you answer the question, and an agent's suggestion is only pre-selected. Jev-ready: `answer.by: jev` with probabilities is valid, but nothing calls Jev yet.

29. **Answering in the web app is not how decisions get made.** Some answers need context or a suggestion first. Antonio's call (D-19): take the open questions to an agent. The Decisions page has "Decide with an agent" (tick the questions; Claude Code, Claude desktop or Copy prompt), and `map decisions --prompt [--for <person>]` prints the same prompt in any harness. The agent explains each question from the code, recommends, waits, and records only the person's answers. The quick Answer stays for the easy ones.

30. **An answer can need code changes.** The D-15 answer ("warn") did not match the hook, which allowed edits silently. Antonio's call (D-20): the code change is tracked work in a ticket; the PR that records the answer links it in `follow_up`, and implements nothing. The map stores the link only; open or closed comes from the ticket. The session prompt now opens the ticket itself, and packs tell agents that the code may not follow the answer yet.

## Phase 1 exit test (#77): runbook and results

Spec section 5, "Exit test (AppMap)". Phase 1 passes when A to E all pass on AppMap's own repo (`atralice/appmap`), and a developer who does not know a repo runs the onboarding on it. Antonio's decision (2026-10-05): dogfood AppMap on itself. Bloc is tested later, when the product is stable enough. This section is the runbook. Fill in the results table as each part runs.

**Before you start.** #71 to #76 are merged (the ASK change, the merge gate, ticket decision ids, decision cards, requirements, PR summaries). AppMap's map is v4, and its first round of control was recorded on 2026-10-03.

### Steps

1. **A. First round of control.** Check that `control.yaml` has the critical marks, delegation and always-ask items, each with who and when. Then, each in a fresh session:
   - a change in a kept area (not `important`): the agent does not stop, records a `D-{ticket}-{n}` proposal with a card, and after a review of the PR, "Decisions gate" is red until the decider answers it (review again after that push);
   - a change that hits an always-ask item: the same;
   - a change in an off-limits area: the hook blocks the edit, and `map check` says REFUSE (mark a test area off limits if none is);
   - the same kind of change on a ticket marked `important` on the Tickets page: the agent asks first (plan), waits for the OK, and stops before the critical call.
2. **B. The small change.** Antonio asks, in product words with no paths, for a small non-critical change. Pass when the agent finds the part from the map, uses catalog tools unprompted, records no critical proposal, and the PR has the plain summary, a full proof bundle and the usage table. Antonio judges it from the proof before he reads the diff, then merges.
3. **C. The why test.** (1) Antonio asks why AppMap does something that no decision explains: the agent confirms from code, says no decision explains it, asks bug or intentional, and invents no reason. (2) Record Antonio's answer as a minimal decision; a new session answers from it without asking. (3) The agent proposes up to five behaviors with no decision, as questions.
4. **D. A working setup from the list.** On a clean machine (or a fresh worktree), a fresh session copies Check all from the Control page, then Set up for each missing item. Antonio pastes only the secret values into `web/.env.local`. Pass when the CLI and the web app run locally.
5. **E. Antonio's call.** Antonio says whether he would call agents on AppMap for real work through AppMap.
6. **Unknown repo.** A developer who has never seen the repo runs the Phase 1 onboarding on it, with no help. Record the time, the questions they had to answer, and what was wrong in the draft map.

### Results

| Part | Status | Date | Finding |
|---|---|---|---|
| A. First round of control | not run | | control recorded 2026-10-03; the gate ran on #101 to #105 (see 33) |
| B. The small change | not run | | |
| C. The why test | not run | | |
| D. Working setup from the list | dry run | 2026-10-05 | see 31 below; secrets missing in a fresh worktree |
| E. Antonio's call | not run | | |
| Unknown repo onboarding | not run | | needs a developer who does not know the repo |

### Findings so far

31. **Check all, dry run on this repo.** An agent ran each check command of AppMap's own `requirements.yaml` in a worktree, with no values printed. The command-line tools were present (`node`, `gh`, `python3`, `railway`, Playwright). Every env variable was missing, because a new worktree has no `web/.env.local`: `scripts/worktree-init.sh` does not copy it. The local Node is 26, while the root package pins `22.x` (the `EBADENGINE` item in Open items). The requirement said \"22 or later\" then; it now says 22.x like the pin, so Check reports wrong version.
32. **The first loop of the zsh check script did not split commands.** `for c in "node --version"; do $c; done` runs a command named "node --version" in zsh, so every tool read as missing. Lesson for check prompts: an agent must run each check command as written, not through a variable.
33. **The stack dogfooded its own merge gate.** From #101 on, the "Decisions gate" check was red on every PR in the stack while D-72-1, D-74-1 and D-75-1 waited for Antonio. The other checks were green. Antonio answered all three on 2026-10-05. The ASK hook stopped prompting in this session after #71 changed the bundle that the hook runs.
34. **A gate on every push is noise.** With the check on every push, each push of a branch with a pending proposal failed. That is normal work in progress, not a problem. Antonio's call (D-72-2): the gate runs before the merge, not on pushes. It runs when a person submits a review (also a comment from the author, who cannot approve their own PR). A user-owned repo has no merge queue. A push after the review has no gate result, so the check must be required and the PR reviewed after its last push.
35. **A run started by hand does not unblock a pull request.** While the stack merged, the gate ran by hand (`gh workflow run decisions-gate.yml --ref <branch>`) on #102 and passed on its head commit. The pull request still showed the required check as missing and stayed blocked. GitHub does not link a `workflow_dispatch` run to a pull request; a review-triggered run is linked. Fix: the docs, the skill and the workflow say "review it" to unblock a pull request, and the merge script used comment reviews.
36. **#75 closes on AppMap, not on Bloc.** The ticket says "Bloc's requirements are declared". Antonio's decision of 2026-10-05 (spec section 4) moves Bloc to a later check that gates no phase, so AppMap's own `requirements.yaml` is the declared list. On 2026-10-06 an agent checked AC 11 and 12 again on main in a new worktree. The CLI, web and e2e tests passed. The Setup panel lists the items by type, required first, with Check, Set up and Check all. A token-like text in a copy of `requirements.yaml` made `map validate` fail. Bloc gets its `requirements.yaml` from onboarding step 5 when Bloc is tested.

## Phase 1b exit test (#91): runbook and results

Spec section 5, "Exit test (AppMap)": Antonio as the product person. Phase 1b passes when parts 1 to 4 pass on AppMap's own repo (`atralice/appmap`): Antonio's decision of 2026-10-05 to dogfood AppMap on itself (spec section 4). Bloc is a later check, not a gate. Part 3 needs two weeks of normal work with several agents, so an agent cannot run the test alone. This section is the runbook. Fill in the results table as each part runs.

**Rehearsal.** `web/src/lib/__tests__/exit-test-1b.test.ts` runs the four parts on fakes of GitHub with a real Postgres in the process (PGlite). It checks that the parts fit together, not that they work on the deployed app.

**Before you start.** Merge #78 to #90. Then, as the developer (the agent cannot use the `railway` tool):

1. Railway: add Postgres; set `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `GITHUB_WEBHOOK_SECRET` and `APPMAP_USAGE_TOKEN` on the web service (production).
2. The AppMap GitHub App: webhook to `https://<production>/api/github/webhook` with the secret and two events, Pull request and Push (only finished work is stored; open pull requests are read live). Permissions: Pull requests (read and write), Checks, Issues, Contents, Secrets and Variables (read). Accept them on the installation for `atralice/appmap`.
3. Run `npm run db:rebuild --workspace=@appmap/web -- --yes` once, so the index has the history before the first webhook.
4. On each machine that runs agents: install the plugin (`/plugin marketplace add atralice/appmap`, `/plugin install appmap@appmap`) and set `APPMAP_URL` and `APPMAP_USAGE_TOKEN`. Optional: `map connect`.

### Steps

1. **What changed.** Antonio opens the home page of `atralice/appmap` a first time (that sets his last visit). Agents merge some pull requests with the plain summary (#76). Antonio pushes one small change straight to `main`, with no pull request. Next day he opens the home page again. Pass when What changed lists the merged changes since his last visit, grouped by feature, each with its plain summary in plain words, and the push to `main` with its commit message and "no proof attached, no summary".
2. **Needs you.** An agent works on a ticket that touches an area Antonio keeps (or hits an always-ask item) and records a proposal (`D-{ticket}-{n}`) on its branch. Pass when, without opening the branch:
   - Waiting on you and Needs you on the home page show it, and Open on branches on the Decisions page lists it with its pull request;
   - it shows as a decision card (each option with gain, cost, when to pick it, an example and the cost to reverse, and the recommendation marked);
   - Antonio answers it in the app, and a review comment by the AppMap App shows on the pull request at once;
   - Needs you then shows "Antonio Tralice answered D-…, send to your agent"; he hands off the after-review prompt (Copy prompt, Open in Claude Code, or Hand to an agent with `map connect`) and presses Enter;
   - the agent writes `answer: { …, by: antonio }` into the decision file and pushes; after a review, "Decisions gate" is green; the item leaves the inbox. `git log` on the decision file shows the answer with his name.
3. **Data is collected.** Work normally for two weeks on AppMap with several agents at once: pick tickets on the Tickets page (Copy prompt or Open in Claude Code), click "I stepped in" when you step in, and merge through reviews. Pass when the Measure page shows numbers (not "collecting data") from real AppMap data, with usage from the plugin. What it shows is not part of the test.
4. **Rebuild drill.** Note the numbers of the Measure page (tickets merged, PR open to merge) and the open items of Open on branches. Run `npm run db:rebuild --workspace=@appmap/web -- --yes`. Pass when nothing Antonio decided is lost (every answer is in a decision file or in an AppMap review comment), the inbox is the same, and the numbers from pull requests match. Ticket picks, step-ins, usage, read state and local checks start again: that is expected (spec 4d).

### Results

| Part | Status | Date | Finding |
|---|---|---|---|
| Before you start (database, webhook, permissions, plugin) | not run | | developer action; see the "Not done" list of each pull request |
| 1. What changed | rehearsal passes | 2026-10-05 | not run on the deployed app |
| 2. Needs you | rehearsal passes | 2026-10-05 | not run on the deployed app |
| 3. Data is collected | rehearsal passes | 2026-10-05 | needs two weeks of real work |
| 4. Rebuild drill | rehearsal passes | 2026-10-05 | not run on Railway |

### Findings so far

36. **The local preview runs the real sync.** `npm run preview:map --workspace=@appmap/web -- --sync=N` runs the GitHub sync through `gh` into PGlite, so the pull requests of this stack had screenshots with real data and no server. On atralice/appmap, the 60 newest pull requests span 8 days: the Measure page said "collecting data, 8 of 14 days", and 100 pull requests showed numbers.
37. **GitHub links "Closes #N" only into the default branch.** In a stack, only the first pull request closes its ticket on GitHub, so the Tickets page shows the other tickets as not in progress. AppMap's own index reads "Closes #N" from the description text, so the Measure page counts them.
38. **Agent working was 0 hours on appmap.** The agents here commit just before they open the pull request, so "first commit to pull request" is short. The ticket pick gives the real start of the clock (spec 5f); there were no picks before #84.
39. **CI runs were cancelled with no runner.** With ten branches of the stack pushed at once, several "validate" runs waited 15 minutes for a runner and were cancelled with no step run. A rerun passed. Push a long stack in smaller steps, or rerun the cancelled runs.

## The app map on AppMap (2026-10-10)

The app map (docs/design/APP_MAP.md) was built on this branch and drafted on AppMap's own repo: 66 nodes (92 with the states of screens) across Mission Control, the CLI, the agent and the gallery, 320 arcs, 148 of them menu arcs.

40. **The rename found a real bug.** The packer and the Map lanes cut the prefix of `zone:core` with `slice(5)`. With `module:core` that gave `e:core` in `map pack` and in the lanes. Tests caught it. Fix: the code slices the length of `module:`.
41. **Four new decisions pushed prompts past the Claude Code link.** D-40 is app-wide and D-41/D-42 are on the core module, so the Ask prompt of Map Page grew to about 5,500 characters. The page hides "Open in Claude Code" above 5,000, as designed, so every core feature lost its one-click link. The e2e tests now accept both. A separate task keeps prompts short.
42. **Drafting the app map found a dead control.** "Copy agent pack" on a feature page loads the pack and then shows and copies nothing. The map shows it as an action with only an error arc. A separate task fixes it.
43. **Some states have no way in.** Data variants such as "No repositories found" and "Couldn't reach GitHub" have no arc in the map: the door check decides them, and the map does not draw the obvious (brief, Doors). The map lists them; "dead ends and orphans" is for later (brief).
44. **The onboarding flow has gaps.** Its steps are the skill, map validate, map agents, the hook, Sign in and Product. The CLI commands do not lead to each other, so the flow line shows dashed gaps between them. That is true: the skill runs them, and the map has no arc for "the skill runs".
45. **Menu arcs flatten the layout.** With the repo tabs counted, every screen is one step from every other and the columns collapse. The layout ranks places without menu arcs, and uses them only for places that nothing else reaches.
46. **A colon in map text breaks YAML.** "Zoom has four steps: surfaces…" in a `what` made the file a mapping error. Write map text with no ": " in it, or quote it.

## The product, pruned (2026-10-12)

37. **Antonio could not say what AppMap does.** Ten days after the first dogfood PR, with 36 features, 13 CLI commands and 27 web routes, he said: "I've derailed from AppMap. I don't know what the product does, or how. It does too much, and I haven't tested most of the features." The Phase 1 exit test (A to E above) had never run. AppMap failed its own test on its own repo.
38. **The definition changed.** Antonio's call (D-46): one user, a person who builds with agents and reads no code, and the same window for an outside stakeholder. The two-role framing of October 4 (a developer who reads code, a stakeholder who does not) is gone. The spec now opens with what AppMap is, the features that stay, and the non-goals (sections 1 to 3). Every feature not on that list leaves, in one PR with the commits grouped by row (D-145-1 Work on several tickets: one branch and one pull request, commits grouped by ticket). The two rows with a decision behind them went the same way: the E2E dashboard (D-47) and `map connect` (D-48) leave. While this was decided, three PRs merged from parallel sessions (#159 to #161) and built the four idea issues the first draft listed to close, one of them a usage split by step and model (D-107-2) that the draft removed. Antonio's call (D-49): collect every count the existing hooks give, build no new collectors. The usage pipeline and the Measure page stay. Antonio also keeps the env and secret names with their drift list, the deployed UI gallery, and the unused UI components.
39. **The next acceptance test is the simplest one.** Antonio opens the window and can say what AppMap does from the home page. After that, exit test B: one small change asked in product words, judged from the proof alone.

## Open items

- Antonio to answer D-12 to D-15 (Claude's suggestions) on the Decisions page.
- Antonio to grant or keep missing: Railway MCP plugin, StyleX skill. (He granted the local preview and worktree setup from the live Control page.)
- Every `npx github:` run warns `EBADENGINE` because the root package pins `node: 22.x`. Loosening it may change the Node version Railway picks, so it is left for Antonio.
- Owner avatars show initials from a GitHub-login rule ("AN"); the `ui/` cleanup task fixes it.
