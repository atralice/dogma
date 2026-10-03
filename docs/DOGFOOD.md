# Dogfood log: AppMap on AppMap

AppMap is installed on its own repo: `.map/`, the AGENTS.md block (imported by CLAUDE.md), the control hook in `.claude/settings.json`, and the Map, Decisions and Control pages. This log records what happened when the tool was used to build itself, what broke, and what changed because of it. Newest entries go at the end of each section.

## What is installed

| Piece | Where | Status |
|---|---|---|
| Map (4 surfaces, 20 features, 9 zones) | `.map/` | `map validate` passes; every code file is in a zone |
| Control | `.map/control.yaml` | Antonio is developer and stakeholder. He keeps sign-in, preview sign-in and the core library. |
| Decision log | `.map/decisions/` | Chains with `supersedes`; 8 decisions by Antonio, 4 proposed by Claude and waiting for him |
| Tool catalog | `.map/tools.yaml` | 8 tools, 6 granted (review, 2 environments, deploy, screenshots, setup script); 2 plugins missing. No database: AppMap keeps no data. |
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

## Open items

- Antonio to answer D-12 to D-15 (Claude's suggestions) on the Decisions page.
- Antonio to grant or keep missing: Railway MCP plugin, StyleX skill. (He granted the local preview and worktree setup from the live Control page.)
- Every `npx github:` run warns `EBADENGINE` because the root package pins `node: 22.x`. Loosening it may change the Node version Railway picks, so it is left for Antonio.
- Owner avatars show initials from a GitHub-login rule ("AN"); the `ui/` cleanup task fixes it.
