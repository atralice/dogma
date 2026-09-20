# ADR 0001: Map Storage and Schema Architecture

**Date:** 2026-09-20  
**Status:** Accepted  
**Deciders:** Antonio Tralice (atralice)  

---

## Context

AppMap needs a durable, versionable, agent-readable format for storing product flows, architecture decisions, ownership, and operational metadata. The storage choice affects:

- How agents consume context (local files vs API calls)
- How humans review changes (git diffs vs database exports)
- How teams fork/branch map data (git vs hosted-only)
- Vendor lock-in and offline availability

We need to decide:
1. What is the source of truth?
2. Where do databases fit?
3. How do agents read/write map data?

---

## Decision

### Source of Truth

**Text files under `.map/` in git are the single source of truth.**

- Format: YAML (preferred for humans); JSON acceptable if agents break YAML
- Versioned in git like code
- Changes reviewed through PRs
- Databases (SQLite local, Postgres hosted) are **derived caches only**

### File Structure

One small file per flow/decision/region:

```
.map/
  appmap.yaml              # Workspace meta + schema version
  flows/<id>.yaml          # One flow per file
  decisions/<id>.yaml      # One decision per file
  regions/<id>.yaml        # One region per file
  ownership.yaml
  criticality.yaml
  tooling/
    clis.yaml
    skills.md
    caps.yaml
```

### Agent Interaction

- **Read:** Agents consume `map pack` output (JSON/Markdown context slice)
- **Write:** Agents use CLI commands (`map decision add`, `map flow confirm`)
- **Direct file edits:** Acceptable for power users

### Schema Versioning

- `schema_version` in `.map/appmap.yaml`
- Git provides history; bump only on breaking changes
- Current version: `1`

---

## Alternatives Considered

### Alternative 1: SQLite-in-repo as SoT

**Pros:**
- Fast queries without parsing
- Schema enforcement at DB level
- Transactions

**Cons:**
- Binary diffs don't review well in PRs
- Merge conflicts harder to resolve
- Contradicts "repo-SoT" pitch to users
- Harness friction (need SQLite driver in every agent)

**Decision:** Rejected. Use SQLite as optional local cache only.

### Alternative 2: Hosted-only SoT

**Pros:**
- Web UI is authoritative
- No sync conflicts
- Richer query capabilities

**Cons:**
- Vendor lock-in
- Can't fork/branch map data
- Doesn't work offline
- Requires network for every agent read
- Contradicts portability promise

**Decision:** Rejected. Hosted Postgres is a cache only.

### Alternative 3: Mega-decision files (date-based blobs)

**Example:** `decisions/2026-09-20-strategy-lock.yaml` containing 5+ decisions.

**Cons:**
- Merge conflicts when multiple people update same file
- Can't track history of individual decisions
- Harder to reference/link specific decisions
- Forces date-based naming over semantic IDs

**Decision:** Rejected. Use atomic decision files with stable slug IDs.

---

## Consequences

### Positive

- **Git-native workflow:** Diffs, blame, branches, forks all work normally
- **Portable:** Any harness reads files directly; no API dependency
- **Reviewable:** Standard PR workflow for map changes
- **Offline-capable:** Agents work without network
- **No vendor lock:** Files outlive any hosted service
- **Atomic changes:** One decision per file = clean git history

### Negative

- **CLI complexity:** Need validation layer to maintain schema
- **Query performance:** Large repos may need cache for complex queries
- **Schema migration:** Breaking changes require CLI tooling to upgrade files

### Neutral

- **YAML vs JSON:** Must handle both; agents sometimes break YAML formatting
- **Cache rebuild:** Web/CLI must rebuild caches from git; acceptable trade-off

---

## Implementation Notes

### For CLI

- Validate YAML schema on `map decision add|confirm|update`
- Read files directly for `map pack` (fast)
- Optional SQLite cache for search (`map whoowns`, `map next`)

### For Web

- Index `.map/` via GitHub API or webhooks
- Rebuild Postgres cache from git on sync
- Show "schema outdated" warning if `schema_version` mismatch

### For Agents

- Primary: consume `map pack` JSON/Markdown output
- Secondary: write via CLI commands
- Fallback: direct YAML edits (power users)

---

## Validation

### Dogfood

- **Bloc** (https://github.com/atralice/gb): First production use
- **AppMap itself** (this repo): Dogfood product management

### Success Criteria

- Agents use `map pack` and consume fewer tokens than cold explore
- Humans can review map changes in PRs like code
- Cache loss is non-breaking (rebuild from repo)
- Schema bumps migrate cleanly via CLI

---

## References

- [SCHEMA.md](../SCHEMA.md) — Detailed schema documentation
- [MAP_SPEC.md](../MAP_SPEC.md) — Product specification with acceptance criteria
- [PRODUCT.md](../PRODUCT.md) — Product vision
- [SPEC.md](../../SPEC.md) — Technical spec
- Main canonical examples: `.map/flows/checkout.yaml`, `.map/decisions/checkout-queue.yaml`

---

## Supersedes

None. This is the initial architecture decision for AppMap storage.
