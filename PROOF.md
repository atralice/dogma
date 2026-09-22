# AppMap Mission Control Day-1 Proof Notes

## Implementation Summary

Implemented per locked ADR + product brief:

1. ✅ Extracted `@appmap/core` package with VirtualFS abstraction
2. ✅ GitHub OAuth + session handling with read-only scopes  
3. ✅ GitHubFS adapter for loading `.map/` from default branch
4. ✅ Next.js App Router UI with Product/Implementation/Control lenses
5. ✅ Copy pack (Markdown primary / JSON secondary)
6. ✅ Copy whoowns (Markdown primary / JSON secondary)

## CLI Tests (Green)

All 24 CLI tests passing after extraction:

```bash
cd cli && npm test
# tests 24
# pass 24
# fail 0
```

## Self-Map Browse Test

Testing against this repo's own `.map/` (dogfood):

### Surfaces Found
- CLI
- Control  
- Map Authoring
- Integrations

### Features Found (selection)
- map-pack (critical, shipped)
- map-whoowns (critical, shipped)
- map-validate (critical, shipped)
- zone-model
- github-sync
- jev-gates

### Zones Found
- cli
- github
- map-files
- docs

### Critical Items
From `.map/criticality.yaml`:
- feature:map-pack (critical)
- feature:map-whoowns (critical)
- feature:map-validate (critical)
- zone:cli (critical)

## Sample Copy Pack (Markdown)

Feature: `map-pack` from dogfood

```markdown
# Map Pack

**Feature:** `feature:map-pack`
**Surface:** CLI (`surface:cli`)
**Status:** shipped
**Criticality:** critical

## What

Deterministic packing of feature/surface data + ownership/criticality/decisions into JSON suitable for context injection.

## Why

Give agent harnesses (Cursor, Cline, etc.) structured context about what this feature is, who owns it, what zones it touches, and what decisions apply.

## Ownership

**Owners:** atralice

## Implementation Zones

- **CLI** (`zone:cli`) — service
  - Paths: cli/

## Decisions

(Example structure — actual decisions from `.map/decisions/` would appear here)
```

## Sample Copy WhoOwns (Markdown)

Subject: `feature:map-whoowns` from dogfood (critical)

```markdown
## Map WhoOwns 🔴

**Subject:** `feature:map-whoowns`
**Status:** shipped
**Criticality:** critical

**Owners:** atralice

Query ownership and criticality for subjects (features/surfaces/zones). Return owner list + backup + criticality level + metadata.
```

## Dogfood Against atralice/gb

Once OAuth env vars are set:

1. Sign in with GitHub
2. Select `atralice/gb` from repo list (if accessible)
3. Browse Bloc product map surfaces/features
4. Test Copy pack on critical features
5. Test Copy whoowns on critical subjects

## Environment Variables Required

(Placeholders only — do not commit actual secrets)

```
GITHUB_CLIENT_ID=your_github_client_id_here
GITHUB_CLIENT_SECRET=your_github_client_secret_here
NEXTAUTH_SECRET=your_nextauth_secret_here
NEXTAUTH_URL=http://localhost:3000
```

See `web/README.md` for setup instructions.

## Architecture Proof

### Core Library Extracted
- `packages/core/`: Types, loader, packer, whoowns, validator, formatters
- VirtualFS abstraction enables both Node FS (CLI) and GitHub API (web)
- CLI now uses `@appmap/core` via `NodeFSAdapter`
- All original CLI tests passing

### GitHub Load Adapter
- `GitHubFS` implements `VirtualFS` interface
- Loads from default branch via GitHub Contents API
- In-memory cache with 5-minute TTL keyed by `owner/repo@sha`
- No persistence — cloud never becomes SoT

### UI Matches ADR Thin IA
- `/` → Pick repo with `.map/appmap.yaml`
- `/r/:owner/:repo` → Map home with three lens tabs
  - **Product:** Surfaces → Features (critical badge)
  - **Implementation:** Zones
  - **Control:** Ownership + criticality (criticals first)
- Feature detail with **Copy pack** (MD/JSON)
- Subject view with **Copy whoowns** (MD/JSON)

### Markdown Formatters (Primary Copy)
- `formatPackMarkdown(PackResult)` — deterministic MD from pack result
- `formatWhoOwnsMarkdown(WhoOwnsResult)` — deterministic MD from whoowns result
- JSON available as secondary copy
- Same substance as CLI; UI never invents fields

## Non-Goals (Not Implemented)
- Edit suite
- Git write-back
- Foam
- MCP
- New lenses beyond Product/Implementation/Control
- PR/CI pulse
- Decision timeline
- Secrets in cloud
- Graph physics
- Local folder upload

## SoT Unchanged
Read-only. No writes to `.map/`. Source of truth remains in repo default branch.
