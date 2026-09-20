# AppMap — Schema & Storage Architecture

**Date:** 2026-09-20  
**Status:** Locked architecture decision  
**Scope:** Schema documentation and `.map/` seed examples only — CLI implementation not included

---

## One-liner

**Repo text files are source of truth. Flows = what the product does. Decisions = one choice each. DBs are caches. CLI pack/write is how agents touch the map.**

**Note:** This document defines the schema and provides examples. CLI implementation (`map pack`, validation, etc.) is for the builder after handoff. See [MAP_SPEC.md](./MAP_SPEC.md) §10 for handoff scope.

---

## Storage Architecture

### Source of Truth

- **Primary SoT:** Text files under `.map/` in git
  - Format: **YAML preferred** for human readability and git diffs
  - JSON acceptable if agents break YAML formatting
  - Versioned in git like any other source file
  - Changes reviewed through PRs like code

- **NOT Source of Truth:** SQLite or any database files in the repo
  - Databases are **derived caches only**

### Derived/Cache Layers

- **Local:** Optional gitignored SQLite for CLI search performance
- **Web/Cloud:** Railway Postgres for web dashboard and API
- **Rebuild:** All caches rebuilt from git on demand; cache loss is non-breaking

### Why Text Files in Git?

1. **Diffable:** See exactly what changed in any decision or flow
2. **Reviewable:** Standard PR workflow; blame/history work normally
3. **Portable:** Any harness (Claude Code, Codex, Cursor, custom) reads files directly
4. **Forkable:** Teams can fork, branch, and merge map data like code
5. **No vendor lock:** Files outlive any hosted service

---

## Agent Read/Write Pattern

### Writing

Agents should **prefer CLI writes** for durability and validation:

```bash
map decision add checkout-queue "Orders go on a queue" --flow checkout
map decision confirm checkout-queue --chosen "Queue" --rejected "Sync charge"
map flow add checkout "User checkout flow" --regions orders-svc,stripe
```

Files remain the durable form; CLI ensures schema compliance.

### Reading

Agents primarily consume **packed context** via `map pack`:

```bash
map pack checkout
# Returns JSON/Markdown slice:
# - Flow definition
# - Related decisions
# - Touched regions
# - Allowed tools/caps
# - Ownership
```

**Goal:** Small, high-signal context instead of re-exploring entire codebase.

### File Structure

One small file per flow / decision / region:

```
.map/
  appmap.yaml              # Workspace meta + schema version
  flows/
    checkout.yaml          # One flow
    disbursements.yaml     # Another flow
  decisions/
    checkout-queue.yaml    # One decision
    payment-retry.yaml     # Another decision
  regions/
    orders-svc.yaml        # Service boundary
    stripe.yaml            # 3rd party integration
  ownership.yaml           # Who owns what
  criticality.yaml         # Critical/owned/experimental levels
  tooling/
    clis.yaml             # Declared CLI tools
    skills.md             # Agent skills
    caps.yaml             # Capability gates
```

**Benefits:** 
- Merge conflicts rare (one decision per file)
- Easy to scan/grep
- Clean git history per decision

---

## Flows Schema

**Location:** `.map/flows/<id>.yaml`

**Purpose:** Document **product capabilities and user journeys ONLY** — not team process or strategy rituals.

### Fields (Required)

| Field | Type | Description |
|-------|------|-------------|
| `id` | slug | Stable identifier; lowercase-hyphen; do not change after confirm |
| `title` | string | Human-readable name (e.g. "Checkout") |
| `what` | text | Short — what this flow does |
| `why` | text | Short — why it exists / business reason |
| `status` | enum | `candidate` \| `confirmed` \| `deprecated` |
| `criticality` | enum | `critical` \| `standard` \| `experimental` |
| `owners` | list | GitHub usernames or team slugs |
| `steps` | list | Stable step ids (lowercase-hyphen); order matters; machine-readable |
| `regions` | list | Region ids this flow touches |

### Fields (Optional)

| Field | Type | Description |
|-------|------|-------------|
| `assumptions` | list | Open questions / unvalidated beliefs about this flow |
| `evidence` | list | Links to PRs/commits where flow was built |

### Example

```yaml
id: checkout
title: Checkout
what: User places an order; charge happens asynchronously.
why: Order should stand even if the payment provider is down.
criticality: critical
owners: [atralice]
steps:
  - cart
  - payment_method
  - enqueue_order
  - confirm_or_fail
regions: [orders-svc, postgres, stripe, trigger]
```

### Workflow: Infer → Confirm

1. **Infer:** Agents or CLI propose `status: candidate` flows from code/behavior
2. **Human review:** Owner reviews on dashboard or in PR
3. **Confirm:** Owner stamps `status: confirmed`
4. **Authority:** Humans remain authority on "what we are building"

---

## Decisions Schema

**Location:** `.map/decisions/<id>.yaml`

**Purpose:** Document **ONE locked choice per file** — not mega-blobs of meeting notes.

### Core Principle

Each decision file captures:
- ONE choice that was made
- Stable slug ID (not date-only names)
- Why it was chosen
- What was rejected
- Who decided and when

Meeting notes stay in `docs/` and mint **many decision files**.

### Fields (Required)

| Field | Type | Description |
|-------|------|-------------|
| `id` | slug | Stable identifier; lowercase-hyphen; do not change |
| `title` | string | Short human-readable (e.g. "Use async queue for orders") |
| `status` | enum | `proposed` \| `confirmed` \| `superseded` |
| `chosen` | text | The option we picked (short) |
| `alternatives` | list | Other options considered (short strings) |
| `rationale` | text | Why chosen, why alternatives rejected (can be multi-line) |
| `assumptions` | list | Unvalidated beliefs; each has `text` + `status` (`confirmed` \| `inferred`) |
| `subjects` | list | What this affects: `flow:<id>`, `region:<id>`, or omit if workspace-wide |
| `scope` | enum | `flow` \| `region` \| `workspace` (use `workspace` for product/architecture-wide) |
| `importance` | object | `{jev: float, gate: "human" \| "agent"}` — jev = 0–1; gate = who decided |
| `decided_by` | object | `{actor: "human" \| "agent", who: string}` — who = GitHub username or agent run id |
| `evidence` | list | Links to PRs, commits, conversations, docs; each has `type` + `ref` |
| `decided_at` | date | ISO date when locked |

### Fields (Optional)

| Field | Type | Description |
|-------|------|-------------|
| `supersedes` | string | ID of the decision this replaces (when status = superseded for the old one) |

### Key Product Rules

1. **Atomic decisions:** ONE chosen, not "we decided A and B and C" — split into multiple decision records.
2. **Importance gating:** If `importance.jev > threshold` (user-set), then `importance.gate` MUST be `human`.
3. **Meetings → many decisions:** A single strategy talk may produce 5–10 decision records, not one.
4. **Subjects = flows/regions OR workspace:** Don't leave empty if it's flow/region-specific. Use `workspace` for product-wide calls.

### Example (Flow-scoped)

```yaml
id: checkout-queue
title: Use async queue for orders
status: confirmed
chosen: Orders go on a queue
alternatives:
  - Charge the card in the request
rationale: |
  Provider can be down; order still stands.
  Timeout double-charged us in the past.
assumptions:
  - text: Webhooks arrive in order
    status: inferred
subjects:
  - flow:checkout
scope: flow
importance:
  jev: 0.8
  gate: human
decided_by:
  actor: human
  who: atralice
evidence:
  - type: PR
    ref: https://github.com/example/repo/pull/42
decided_at: 2026-09-15
```

### Example (Workspace-scoped)

```yaml
id: cli-pack-first
title: CLI pack at project setup
scope: workspace
status: confirmed
chosen: map pack as primary agent entry point at project setup
alternatives:
  - map doctor as primary CLI entry
  - MCP as sole integration layer without CLI pack
rationale: |
  Pack provides cheap, focused context slice agents need immediately.
  Doctor felt preachy about workflow; demote to optional tool.
  MCP-only excludes harnesses without MCP support.
assumptions:
  - text: Agents can consume packed JSON/Markdown context effectively
    status: confirmed
subjects:
  - workspace
importance:
  jev: 0.75
  gate: human
decided_by:
  actor: human
  who: atralice
evidence:
  - type: conversation
    ref: "2026-09-20 strategy talk"
decided_at: 2026-09-20
```

### Meeting Notes → Many Decisions

**Anti-pattern:** One giant `2026-09-20-strategy-lock.yaml` file with 5 decisions inside.

**Pattern:** A single strategy talk like "2026-09-20 with Antonio" produces MANY atomic decision records:
- `pitch-mission-control.yaml`
- `jev-importance-gates.yaml`
- `cli-pack-first.yaml`
- `gtm-agency-channel.yaml`

Each file stands alone; each git commit/PR touches only what changed. Meeting notes stay in `docs/` and mint many decision files.

### Ideas vs Decisions

**Ideas stay in `docs/IDEAS.md`** until promoted to decision files.

---

## Regions Schema

**Location:** `.map/regions/<id>.yaml`

**Purpose:** Define engineering boundaries (services, packages, 3rd party integrations).

### Fields

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Stable slug |
| `kind` | enum | `service` \| `package` \| `db` \| `3p` \| `frontend` |
| `paths` | string[] | File paths this region covers |
| `deps` | string[] | Other region IDs this depends on |

### Example

```yaml
id: orders-svc
kind: service
paths:
  - src/services/orders/**
  - src/api/orders/**
deps: [postgres, stripe]
```

---

## Ownership & Criticality

### Ownership (`ownership.yaml`)

Maps people/teams to flows and regions.

```yaml
subjects:
  - id: flow:checkout
    owners: [atralice, esteban]
    backup: [team-backend]
  - id: region:orders-svc
    owners: [atralice]
```

### Criticality (`criticality.yaml`)

Defines importance levels for coverage/whiteboard pressure.

```yaml
subjects:
  - id: flow:checkout
    level: critical
  - id: flow:user-profile
    level: standard
  - id: region:experimental-search
    level: experimental
```

**Policy:** Coverage and whiteboard pressure apply to `critical` + `owned` only.

---

## Schema Versioning

### Version Field

`.map/appmap.yaml` includes `schema_version`:

```yaml
version: 1
name: example-app
github: org/repo
schema_version: 1
modes:
  - eng
  - product
  - dashboard
```

### Version Policy

- **Git is history:** No need to version every tiny change
- **Bump only on breaking changes:** CLI or web can't read old format
- **Current version:** `1`

### Migration

When bumping schema version:
1. CLI validates and offers migration command
2. Old files remain readable during transition
3. Web dashboard shows "schema outdated" warning

---

## Canonical Examples

**On `main` branch:**
- `.map/flows/checkout.yaml` — canonical flow example
- `.map/decisions/checkout-queue.yaml` — canonical decision example

**Use these as templates** when creating new flows/decisions.

---

## Alternatives Considered

### Alternative 1: SQLite-in-repo as SoT

**Rejected because:**
- Binary diffs don't review well
- Merge conflicts harder to resolve
- Contradicts "repo-SoT" pitch
- Harness friction (need SQLite driver)

### Alternative 2: Hosted-only SoT

**Rejected because:**
- Vendor lock-in
- Can't fork/branch map data
- Doesn't work offline
- Agent harnesses need network on every read

---

## Consequences

### For CLI

- Must validate YAML schema on write
- `map pack` reads files directly (fast)
- Optional SQLite cache for search (`map whoowns`, `map next`)

### For Web

- Indexes `.map/` files from git via GitHub API or webhooks
- Postgres cache rebuilds from git on sync
- Cache loss is non-breaking (rebuild from repo)

### For Agents

- Read `map pack` output (JSON/Markdown)
- Write via CLI commands when adding/updating
- Direct file edits acceptable for power users

### For PR #2 Seed

- **Delete** `.map/flows/appmap-product.yaml` (not a product flow)
- **Delete** `.map/decisions/2026-09-20-strategy-lock.yaml` (mega-decision)
- **Add** atomic workspace decisions matching this schema

---

## Related Documentation

- [`MAP_SPEC.md`](./MAP_SPEC.md) — Product specification with acceptance criteria (§5) and constraints (§6)
- [`PRODUCT.md`](./PRODUCT.md) — Product vision and principles
- [`SPEC.md`](../SPEC.md) — Technical implementation spec
- [`.map/flows/checkout.yaml`](../.map/flows/checkout.yaml) — Canonical flow example
- [`.map/decisions/checkout-queue.yaml`](../.map/decisions/checkout-queue.yaml) — Canonical decision example

---

## Summary

**Storage:** Text files in git are SoT; DBs are caches.  
**Flows:** Product capabilities only; infer→confirm workflow.  
**Decisions:** One choice per file; stable IDs; meeting notes mint many decisions.  
**Agents:** Read via `map pack`; write via CLI; files stay durable.
