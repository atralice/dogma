# AppMap: developer handoff (updated 2026-10-03, Phase 1 build)

## 1. What AppMap is
AppMap turns one developer into a "one-man software factory". Agents move fast, and the app's owners stay in control without reading code. Source: `docs/PRODUCT_SPEC.md` (approved by Antonio on October 2, 2026).
- **Three pillars:** onboarding (the code is the docs, and the map adds parts and modules as search hints), tooling, and control (stakeholders mark critical areas and delegate).
- **Four pieces:** proof loop, stakeholder inbox, decision capture, trust ramp.
- **Phase 1 (MVP):** onboarding with the first round of control, a names-only tooling catalog, and the proof loop. Exit test on AppMap itself (Bloc later, when the product is stable): control is recorded and enforced; a fresh agent makes a small change with proof and no paths given; the why test; Antonio would start calling agents.
- **Phase 2:** stakeholder web app (Spanish, no GitHub) and two-approval merge. Exit test: a stakeholder with no agent passes steps 1–9 on AppMap using only the web app.
- **Phase 3:** dashboard, GitHub sync, trust ramp.

## 2. What's built
- **Schema v4 (Phase 1 subset):** parts with `reach` and `entry`, modules with globs, people as owners, no stored work status (present or `deprecated: true`), `control.yaml` (critical marks, delegation, always-ask, each with who and when), `tools.yaml` (names-only tool catalog and proof config), decisions with who, when and scope. Reference: `docs/SCHEMA.md`.
- **core:** loader, validator (pointers, drift, "not mapped yet", control, tools, credential check, STE sentence-length warnings), control logic (`controlFor`, `checkFiles`, built-in always-ask defaults), compact pack and index, the AGENTS.md block, the proof bundle template.
- **cli:** `map validate | pack | check | proof | agents`. It ships as one committed bundle, `cli/bin/map.mjs`, so `npx -y github:atralice/appmap <command>` works with nothing installed. CI fails when the bundle is out of date.
- **Onboarding skill:** `skills/appmap-onboard/SKILL.md`, loaded with one pasted prompt (README). Steps: draft, validate, checked versus guessed, first round of control, tool catalog, AGENTS.md block, report. Includes the v3 migration.
- **Proof loop:** the AGENTS.md block tells agents to attach a proof bundle (`map proof`) to every pull request, with screenshots through `gh pr create --attach` / `gh pr comment --attach`. The developer approves with a GitHub review that names the commit.
- **AppMap's own map** is v4. Antonio recorded its first round of control on 2026-10-03 (sign-in, preview sign-in and the core library are kept by the stakeholder) and granted all four tools. `CLAUDE.md` imports the `AGENTS.md` block, and `.claude/settings.json` runs `map hook` before every edit, so Claude Code asks before it changes a kept area.
- **Decision log:** `supersedes` chains folded by `reduceDecisions`; agents (`people[].agent`) only propose (`status: proposed`). `map decisions`.
- **Control place:** tool kinds `plugin` and `setup`, `requires`, `map doctor`, `scripts/worktree-init.sh`. The control hook (`map hook` in `.claude/settings.json`) asks before an edit in a kept area.
- **The app map (2026-10-10, docs/design/APP_MAP.md):** `.map/nodes/`, `.map/sources/` and `.map/zones/` (areas of the map) in schema v5, where areas of the code are modules (D-40). Core derives the graph (`buildGraph`), the onboarding skill drafts it from the code, and the Map tab shows it: the lantern from a main door, the whole map, flows as lines, layers, one role at a time, the pointer and its trail, groups that open in place, the technical layer and four zoom steps. AppMap's own map has it.
- **Web, beyond Phase 1:** an Implementation page with the lanes (surfaces → features → modules, with product / app / audience views from `apps`, `audiences`, `appears_in`), which the Map tab showed before the app map, a Decisions page (history; confirm or reject proposals), a Control page (people, critical marks, always-ask, tools grouped by kind with Grant/Revoke, proof setup). Every edit becomes a prompt (Open in Claude Code / Claude desktop / Copy); the web app never writes to git. PR previews read maps from their own branch. `npm run preview:map --workspace=@appmap/web` serves the pages from disk.
- **Dogfood:** AppMap runs on itself. `docs/DOGFOOD.md` logs what that found and fixed.
- **web:** Next.js 16 app that only reads, adapted to v4 (no status words; control, always-ask and tools on the control page; the empty state shows the onboarding prompt). Auth: GitHub App or OAuth, access follows each person's GitHub read access to the repo (D-29), PR-preview sign-in handoff.
- **ui:** StyleX components with tests and a gallery. **Railway:** web and ui-gallery services.

## 3. Not built yet
- **Open calls for Antonio:** confirm or reject the 4 proposed decisions; grant or leave the 2 plugins; give the GitHub App install link for skill step 7; the `engines` warning (see DOGFOOD.md).
- **Phase 1 exit test on AppMap:** run exit tests A to E and the unknown-repo onboarding (runbook in `docs/DOGFOOD.md`).
- **Phase 2:** stakeholder sign-in, inbox, approvals, decision capture, translation.
- **Phase 3:** derived in-flight, GitHub sync, risk list, tooling managed from the app, trust ramp.

## 4. Code and documentation
The approved product spec is now the single source of truth at `docs/PRODUCT_SPEC.md`. `docs/SCHEMA.md` describes the current v3 code but defers to PRODUCT_SPEC.md on product decisions.

**Note on existing code:** Antonio is comfortable with the new team starting development from scratch. The existing code in this repo is reference only. The team should use `docs/PRODUCT_SPEC.md` and `docs/HANDOFF.md` as their starting point, not the assumption that the current implementation must be preserved.

**Current code vs the approved spec:**
- Bloc's map (`atralice/gb`) is still v3. Onboarding migrates it when Bloc is tested (later). The same onboarding declares Bloc's environment requirements in `.map/requirements.yaml` (skill step 5). That is the part of #75 that waits for Bloc.
- Web is for people who can read the repo on GitHub.
- Open issues: [#20](https://github.com/atralice/appmap/issues/20) (Mission Control follow-ups, such as "No reach recorded" and accessibility) and [#12](https://github.com/atralice/appmap/issues/12) (tree API, `npm ci` on Railway).

## 5. Open TBDs for architect
- How the stakeholder's approval reaches the PR and triggers the merge without GitHub.
- If A2 (stakeholder questions) is confirmed: what answers her.
- Translation from the STE English source.
- Non-GitHub sign-in.
- Decision capture flow.
- Trust ramp signals.
- GitHub sync and packaging.

## 6. Where to start
- **Key files:** PRODUCT_SPEC.md, SCHEMA.md, `skills/appmap-onboard/SKILL.md`, `packages/core/src/`, `cli/src/index.ts`, `web/src/lib/glance.ts`.
- **Run:** Node 22, `npm ci`, `npm run build:core`. CLI: `node cli/bin/map.mjs <command>` (rebuild with `npm run bundle:cli`). Web: copy `web/.env.example`, then `npm run dev --workspace=@appmap/web`.
- **Test:** `cd cli && npm test`, `npm test --workspace=@appmap/web`, `cd ui && npm test`.
- **Deploy:** Railway runs `npm run build:web` and `npm run start:web`.
