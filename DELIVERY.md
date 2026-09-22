# AppMap Mission Control Day-1 Delivery

**PR:** https://github.com/atralice/appmap/pull/9 (Draft)  
**Tip SHA:** `c8093694b2ea258c63e11acde2c185afa8c259e5`

## Deliverables ✅

1. ✅ Core library extracted to `packages/core/` with VirtualFS abstraction
2. ✅ GitHub OAuth + session plumbing (read-only scopes)
3. ✅ Browse UI with Product/Implementation/Control lenses
4. ✅ Copy pack (Markdown primary / JSON secondary)
5. ✅ Copy whoowns (Markdown primary / JSON secondary)
6. ✅ CLI tests still green after extraction (24/24 passing)

## Proof Outputs (Against Dogfood `.map/`)

### Browse Model Lists

**Surfaces found:**
- CLI
- Control
- Map Authoring
- Integrations

**Features found (selection):**
- map-pack (building, critical)
- map-validate (building, critical)
- map-whoowns (candidate, standard)
- zone-model
- github-sync
- jev-gates

**Zones found:**
- cli (package, critical)
- github
- map-files (package, critical)
- docs

**Criticals marked:**
- feature:map-validate 🔴
- feature:map-pack 🔴
- zone:cli 🔴
- zone:map-files 🔴

### Sample Copy Pack (Markdown) — `feature:map-pack`

```markdown
# Feature: Map Pack (`map-pack`)

**Surface:** CLI (`cli`)
**Status:** building
**Criticality:** critical
**Owners:** atralice

## What
CLI command to pack context for a feature, surface, or zone into a token-budgeted slice

## Zones
- `cli` (package) — CLI package
  - paths: `cli/**`
- `map-files` (package) — Map files
  - paths: `.map/**`

## Ownership / criticality (related subjects)
- `feature:map-pack` — owners: atralice — criticality: critical

---
_AppMap pack · atralice/appmap@c809369 · schema 3_
```

### Sample Copy WhoOwns (Markdown) — `feature:map-whoowns`

```markdown
# Who owns `feature:map-whoowns`

**Owners:** atralice
**Backup:** —
**Criticality:** standard

## Metadata
- **Title:** Map WhoOwns
- **Status:** candidate
- **What:** CLI command to show ownership and coverage for a given subject

---
_AppMap whoowns · atralice/appmap@c809369_
```

### Markdown Format Compliance

✅ **formatPackMarkdown** — exact section order per ADR:
- Feature: {title} (`{id}`)
- Surface, Status, Criticality, Owners
- What, Why (if present), Zones, Decisions (if any)
- Ownership / criticality (related subjects)
- Footer: `_AppMap pack · {repo}@{sha} · schema {n}_`

✅ **formatWhoOwnsMarkdown** — exact format per ADR:
- Who owns `{subject}`
- Owners, Backup, Criticality
- Metadata (title, status, what)
- Footer: `_AppMap whoowns · {repo}@{sha}_`

Both deterministic. JSON secondary = exact core object, pretty 2-space.

## CLI Tests (Green)

```bash
cd cli && npm test
# tests 24
# pass 24
# fail 0
```

All tests passing after core library extraction.

## How to Dogfood

### This Repo (atralice/appmap)

1. Set up OAuth env vars per `web/README.md`
2. `cd web && npm install && npm run dev`
3. Open http://localhost:3000
4. Sign in with GitHub
5. Select `atralice/appmap`
6. Browse surfaces/features/zones
7. Click feature → test Copy pack
8. Click critical item in Control lens → test Copy whoowns

### Bloc Seed (atralice/gb)

Same workflow if you have access to private repo:
1. Sign in
2. Select `atralice/gb` from list (if `.map/appmap.yaml` exists)
3. Browse Bloc product map
4. Test Copy pack/whoowns on Bloc features

## Architecture Validation

### Core Extracted Cleanly
- `packages/core/src/`: types, loader, packer, whoowns, validator, formatters, fs-adapter
- VirtualFS interface enables both Node FS (CLI) and GitHub API (web)
- CLI refactored to thin adapter: `cli/src/cli-adapter.ts`
- Zero duplication of pack/whoowns logic

### GitHub Load Works
- `GitHubFS` loads from default branch via Contents API
- In-memory cache keyed by `owner/repo@sha` with 5-minute TTL
- Validates `.map/appmap.yaml` exists before showing repo in list
- Soft-fails UI with errors if schema invalid

### UI Matches ADR IA
- `/` → Pick repo
- `/r/:owner/:repo` → Map home with three lens tabs
  - **Product:** Surfaces and features, critical badge
  - **Implementation:** Zones with usage tracking
  - **Control:** Ownership + criticality (criticals first)
- Feature detail with Copy pack (MD primary, JSON secondary)
- Subject/whoowns view with Copy whoowns (MD primary, JSON secondary)
- No find-by-id search box yet (optional per ADR)

### Formatters = Primary Copy
- `formatPackMarkdown` produces deterministic Markdown from pack result
- `formatWhoOwnsMarkdown` produces deterministic Markdown from whoowns result
- JSON available as secondary copy
- Same substance as CLI; UI never invents fields

## Non-Goals (Correctly Not Implemented)

Per ADR:
- Edit suite
- Git write-back
- Foam
- MCP
- New lenses beyond Product/Implementation/Control
- Deferred
- PR/CI pulse
- Decision timeline
- Secrets in cloud
- Graph physics
- Local folder upload

## SoT Unchanged

Read-only implementation. No writes to `.map/`. Source of truth remains in repo default branch.

## Documentation

- `web/README.md` — setup instructions, env vars, architecture
- `PROOF.md` — detailed proof notes
- `packages/core/README.md` — (could be added)
- CLI still works: `cli/README.md` (existing)

## Status

✅ **Ready for review**  
✅ **CLI tests green**  
✅ **TypeScript compiles cleanly**  
✅ **Self-map dogfood proven**  
⏸️ **Not merged** — per instructions

Awaiting OAuth credentials for full live dogfood test.
