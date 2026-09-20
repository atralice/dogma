# ADR 0001: Text-based Source of Truth

**Date:** 2026-09-18  
**Status:** Confirmed  
**Scope:** workspace  

---

## Context

AppMap needs a durable, version-controlled source of truth for product flows, decisions, ownership, and technical regions. Options considered:

1. **Database-first** — Rails/Django admin or custom web forms writing to Postgres
2. **Foam/wiki** — Obsidian/Foam markdown wiki with frontmatter
3. **Text files in repo** — structured YAML under `.map/` in git

---

## Decision

**Chosen:** Text files under `.map/` in the product repository.

**Rejected:** Database-first SoT or Foam wiki.

---

## Rationale

### Why chosen (text files in repo)

1. **Version control native** — every change has a commit, author, and PR. Decisions are code-reviewed like code.
2. **Harness-agnostic** — any agent (Claude Code, Codex, Cursor, Grok) or local CLI can read `.map/` without API auth.
3. **Offline-first** — `map doctor`, `map pack`, `map whoowns` work locally without network.
4. **No schema lock-in** — YAML files can evolve; no migration hell from Postgres schema changes.
5. **Transparency** — every teammate sees the map in git; no "who has access to the dashboard?" friction.
6. **Atomic with code** — feature implementation and its map entry land in the same PR.

### Why rejected (database-first)

- Requires API auth for every read/write.
- Agent sessions need network + credentials.
- Offline CLI impossible.
- Merge conflicts become DB sync conflicts (not git-reviewable).

### Why rejected (Foam/wiki)

- Frontmatter parsing is loose; validation is manual.
- No natural "atomic decision" shape (people write prose, not structured records).
- Harder to query/pack for agents (must parse arbitrary markdown).

---

## Implications

1. **Web dashboard is read-only display** — it indexes `.map/`, but `.map/` is the source of truth.
2. **CLI reads local files** — `map pack` and `map doctor` work offline.
3. **Sync model** — GitHub webhooks or polls index `.map/**` into API cache. CLI `map sync` optionally pushes explained coverage.
4. **Validation is lintable** — CI can run `map validate` to enforce schema before merge.
5. **Merge conflicts are git conflicts** — resolved like code, not hidden in DB state.

---

## Assumptions

- Product repos are on GitHub (or git-compatible forge).
- Teammates can review YAML PRs (low bar; simpler than code).
- Agents can parse YAML (widely supported).

---

## Status

**Confirmed** — this is the locked storage model for AppMap v1 and v2.

Schema v2 (ADR 0002) changes the object model (Flow → Surface + Feature), but text-file SoT remains unchanged.

---

## Related

- [ADR 0002: Schema v2 Object Model](0002-schema-v2-surface-feature.md)
- [SCHEMA.md](../../docs/SCHEMA.md)
