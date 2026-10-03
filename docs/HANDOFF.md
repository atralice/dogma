# AppMap: developer handoff (main @ 3d39340)

## 1. What AppMap is
AppMap turns one developer into a "one-man software factory". Agents move fast, and the app's owners stay in control without reading code. Source: `docs/PRODUCT_SPEC.md` (approved by Antonio on October 2, 2026).
- **Three pillars:** onboarding (the code is the docs, and the map adds parts and zones as search hints), tooling, and control (stakeholders mark critical areas and delegate).
- **Four pieces:** proof loop, stakeholder inbox, decision capture, trust ramp.
- **Phase 1 (MVP):** onboarding with the first round of control, a names-only tooling catalog, and the proof loop. Exit test on Bloc: control is recorded and enforced; a fresh agent makes a small change with proof and no paths given; the why test; Antonio would start calling agents.
- **Phase 2:** stakeholder web app (Spanish, no GitHub) and two-approval merge. Exit test: Agos passes steps 1–8 using only the web app.
- **Phase 3:** dashboard, GitHub sync, trust ramp.

## 2. What's built
- **core + cli:** the schema v3 validator and loader. `map validate` exits 1 on errors. `map pack` and `map whoowns` print JSON only. No other commands.
- **web:** Next.js 16 app that only reads. It loads `.map/` through the GitHub API.
  - Routes: `/r/[owner]/[repo]` (Mission Control glance: counts, surface grid, empty state with seed commands), `/s/`, `/f/`, `/z/`, `/implementation`, `/control`, plus sign-in and a PR-preview auth handoff.
  - The pack modal copies as Markdown or JSON.
- **Auth:** GitHub App or OAuth sign-in. `ALLOWED_GITHUB_LOGINS` is required and blocks everyone if missing.
- **ui:** StyleX components with tests and a gallery.
- **Railway:** web and ui-gallery services.
- **CI:** `validate-schema.yml` runs the CLI tests, `map validate`, the web build and the web tests. `ui.yml` runs tokens, lint, tests and builds.

## 3. Not built yet
- **Phase 1 (MVP):**
  - an onboarding skill
  - `reach`
  - drift checks
  - critical marks, delegation and the always-ask floor, with who and when, enforced by agents
  - a tooling catalog
  - a compact `map pack`
  - proof bundles
  - the AGENTS.md block
  - decisions with who and when
- **Phase 2:** stakeholder sign-in, inbox, approvals, decision capture, translation.
- **Phase 3:** derived in-flight, GitHub sync, risk list, tooling managed from the app, trust ramp.

## 4. Code and documentation
The approved product spec is now the single source of truth at `docs/PRODUCT_SPEC.md`. `docs/SCHEMA.md` describes the current v3 code but defers to PRODUCT_SPEC.md on product decisions.

**Note on existing code:** Antonio is comfortable with the new team starting development from scratch. The existing code in this repo is reference only. The team should use `docs/PRODUCT_SPEC.md` and `docs/HANDOFF.md` as their starting point, not the assumption that the current implementation must be preserved.

**Current code vs the approved spec:**
- Types, the validator, SCHEMA.md and `seed.sh` still use `building`/`candidate`. `glance.ts` and `displayFeatureStatus()` still show "in flight/parked" counts and lists. The spec says: present or deprecated only, with in-flight coming from open PRs. Both maps need migrating.
- Owners are GitHub logins. The spec wants people.
- Decisions lack who and when.
- `caps.yaml` is never read.
- Web is for allowlisted engineers only.
- Open issues: [#20](https://github.com/atralice/appmap/issues/20) (Mission Control follow-ups, such as "No reach recorded" and accessibility) and [#12](https://github.com/atralice/appmap/issues/12) (tree API, `npm ci` on Railway).

## 5. Open TBDs for architect
- How the stakeholder's approval reaches the PR and triggers the merge without GitHub.
- If A2 (stakeholder questions) is confirmed: what answers her.
- Translation from the STE English source.
- Non-GitHub sign-in.
- Control records vs `caps.yaml`.
- Tooling catalog shape.
- Proof bundle.
- Decision capture flow.
- Trust ramp signals.
- GitHub sync and packaging.
- Status migration.

## 6. Where to start
- **Key files:** PRODUCT_SPEC.md, SCHEMA.md, `packages/core/src/`, `cli/src/index.ts`, `web/src/lib/glance.ts`.
- **Run:** Node 22, `npm ci`, `npm run build:core`. CLI: `cd cli && npm run build && npm link`. Web: copy `web/.env.example`, then `npm run dev --workspace=@appmap/web`.
- **Test:** `cd cli && npm test`, `npm test --workspace=@appmap/web`, `cd ui && npm test`.
- **Deploy:** Railway runs `npm run build:web` and `npm run start:web`.
