# AppMap — Schema & Storage Architecture

**Date:** 2026-09-20  
**Status:** Locked architecture decision  

---

## One-liner

**Repo text files are source of truth. Flows = what the product does. Decisions = one choice each. DBs are caches. CLI pack/write is how agents touch the map.**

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

### Fields

| Field | Type | Description |
|-------|------|-------------|
| `id` | string | Stable slug identifier (e.g. `checkout`) |
| `title` | string | Human-readable name |
| `what` | string | What this flow does |
| `why` | string | Why this flow exists / user value |
| `status` | enum | `candidate` \| `confirmed` \| `deprecated` |
| `criticality` | enum | `critical` \| `standard` \| `experimental` |
| `owners` | string[] | Owner handles/emails |
| `steps` | string[] | Stable step identifiers |
| `regions` | string[] | Related region ids |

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

### Fields

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✓ | Stable slug (e.g. `checkout-queue`) |
| `flow` | string | ✓ | Parent flow ID (or `scope: workspace` for workspace decisions) |
| `title` | string |  | Human-readable title |
| `status` | enum | ✓ | `proposed` \| `confirmed` \| `superseded` |
| `chosen` | string | ✓ | Short summary of what was chosen |
| `rejected` | alt[] |  | Alternative options considered |
| `why_chosen` | string | ✓ | Rationale (1–3 sentences) |
| `why_rejected` | string |  | Why alternatives didn't work |
| `assumption` | obj |  | `{text, status}` — key assumptions |
| `subjects` | string[] |  | `flow:id` or `region:id` (if not using `scope`) |
| `scope` | enum |  | `workspace` for workspace-level decisions |
| `importance` | obj |  | `{jev: 0-1, gate: human\|agent}` |
| `decided_by` | obj |  | `{actor: human\|agent, who: name/email}` |
| `decided_at` | date |  | ISO date when decided |
| `evidence` | array |  | `[{type, ref}]` — links to PRs/docs/talks |
| `supersedes` | string |  | ID of decision this replaces |
| `superseded_by` | string |  | ID of decision that replaced this |

### Alternatives Shape

```yaml
rejected:
  - id: sync-charge
    summary: Charge the card synchronously in request
  - id: eventual-retry
    summary: Retry failed charges days later
```

### Example (Flow-scoped)

```yaml
id: checkout-queue
flow: checkout
status: confirmed
chosen: Orders go on a queue
rejected:
  - id: sync-charge
    summary: Charge the card in the request
why_chosen: Provider can be down; order still stands
why_rejected: Timeout double-charged in the past
assumption:
  text: Webhooks arrive in order
  status: inferred
evidence:
  - type: pr
    ref: "#42"
```

### Example (Workspace-scoped)

```yaml
id: cli-pack-first
title: CLI pack at project setup
scope: workspace
status: confirmed
chosen: map pack as primary agent entry point at project setup
rejected:
  - id: doctor-first
    summary: map doctor as primary CLI entry
  - id: mcp-only
    summary: MCP as sole integration layer
why_chosen: |
  Pack provides cheap, focused context slice agents need immediately.
  Doctor felt preachy about workflow; demote to optional tool.
why_rejected: |
  Doctor as primary felt like workflow enforcement.
  MCP-only excludes harnesses without MCP support.
importance:
  jev: 0.8
  gate: human
decided_by:
  actor: human
  who: atralice
decided_at: 2026-09-20
evidence:
  - type: conversation
    ref: "2026-09-20 strategy talk"
```

### Meeting Notes → Many Decisions

**Anti-pattern:** One giant `2026-09-20-strategy-lock.yaml` file with 5 decisions inside.

**Pattern:** Meeting produces:
- `pitch-mission-control.yaml`
- `jev-importance-gates.yaml`
- `cli-pack-first.yaml`
- `gtm-agency-channel.yaml`

Each file stands alone; each git commit/PR touches only what changed.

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
