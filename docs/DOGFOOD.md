# Dogfood log: AppMap on AppMap

AppMap is installed on its own repo: `.map/`, the AGENTS.md block (imported by CLAUDE.md), the control hook in `.claude/settings.json`, and the Map, Decisions and Control pages. This log records what happened when the tool was used to build itself, what broke, and what changed because of it. Newest entries go at the end of each section.

## What is installed

| Piece | Where | Status |
|---|---|---|
| Map (3 surfaces, 13 features, 9 zones) | `.map/` | `map validate` passes; every code file is in a zone |
| Control | `.map/control.yaml` | Antonio is developer and stakeholder. He keeps sign-in, preview sign-in and the core library. |
| Decision log | `.map/decisions/` | Chains with `supersedes`; 8 decisions by Antonio, 4 proposed by Claude and waiting for him |
| Tool catalog | `.map/tools.yaml` | 8 tools (review, environments, deploy, screenshots, 2 plugins, 1 setup script). No database: AppMap keeps no data. |
| Agent instructions | `AGENTS.md`, `CLAUDE.md` | Claude Code reads CLAUDE.md, which imports AGENTS.md |
| Control hook | `.claude/settings.json` | `map hook` before every Edit/Write |
| Web | `/r/atralice/appmap/{map,decisions,control}` | Railway PR preview reads the map from its own branch |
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

## Open items

- Antonio to confirm or reject the 4 proposed decisions on the Decisions page.
- Antonio to grant or keep missing: local map preview, worktree setup, Railway MCP plugin, StyleX skill.
- Owner avatars show initials from a GitHub-login rule ("AN"); the `ui/` cleanup task fixes it.
