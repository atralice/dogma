# AppMap Schema v2

**Version:** 2  
**Status:** Current  
**Date:** 2026-09-20

---

## Overview

AppMap uses a **text-file source of truth** under `.map/` in your product repository. All objects are stored as YAML files in git — no separate database, no Foam/wiki system.

The schema organizes your map into three conceptual **lenses** (views of the same data):

1. **Product lens** — what you're building (Surfaces, Features)
2. **Implementation lens** — how it's built (Regions, Patterns, Tooling)
3. **Control lens** — who decides, owns, and gates what (Decisions, Ownership, Criticality)

These are **documentation/linking concepts**, not separate databases. One source-of-truth tree; objects link across lenses via subjects and refs.

---

## Schema Version

Workspace schema version is declared in `.map/appmap.yaml`:

```yaml
version: 2
schema_version: 2
name: your-product
github: org/repo
modes:
  - eng
  - product
  - dashboard
```

**Breaking change from v1:** Flow is no longer the primary product object. Surface and Feature are now primary in the product lens.

---

## Directory Structure

```
.map/
  appmap.yaml              # workspace metadata + schema version
  
  # Product lens
  surfaces/                # product areas / neighborhoods
    <id>.yaml
  features/                # shippable capabilities
    <id>.yaml
  
  # Implementation lens
  regions/                 # components, services, packages, 3rd parties
    <id>.yaml
  patterns/                # ADRs, architectural patterns
    <id>.md
  skills/                  # agent skills inventory (or link to .agents/)
  tooling/                 # CLI/MCP/script declarations
    clis.yaml
    caps.yaml
  env/
    catalog.yaml           # environment variable names only (no secrets)
  integrations/            # 3rd party integrations metadata
    <id>.yaml
  quality-gates/           # lint/test/CI requirements
    <id>.yaml
  jobs/                    # background jobs metadata
    <id>.yaml
  deploy/                  # preview/deploy targets
    <id>.yaml
  
  # Control lens
  decisions/               # atomic decision records
    <id>.yaml
  ownership.yaml           # subject → owners mapping
  criticality.yaml         # subject → criticality level
```

---

## Product Lens

### Surface

A **Surface** is a product neighborhood or area — a slice of your product from the user's perspective.

**File:** `.map/surfaces/<id>.yaml`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✓ | Unique identifier (lowercase, hyphens) |
| `title` | string | ✓ | Human-readable name |
| `what` | string | ✓ | What this surface is / does |
| `owners` | string[] | ✓ | GitHub logins of owners |
| `status` | enum | | `active` \| `planned` \| `deprecated` |

**Example:** `.map/surfaces/checkout.yaml`

```yaml
id: checkout
title: Checkout & Orders
what: Customer order placement, payment collection, and order fulfillment flows
owners: [atralice]
status: active
```

---

### Feature

A **Feature** is a shippable capability within a Surface. Features are the primary unit of product work.

**File:** `.map/features/<id>.yaml`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✓ | Unique identifier |
| `surface` | string | ✓ | Surface ID this feature belongs to |
| `title` | string | ✓ | Human-readable name |
| `what` | string | ✓ | What this feature does |
| `why` | string | | Why this feature exists / business rationale |
| `status` | enum | ✓ | `candidate` \| `building` \| `shipped` \| `deprecated` |
| `phases` | string[] | | Optional phases/stages of delivery |
| `depends_on` | string[] | | Feature IDs this depends on |
| `owners` | string[] | ✓ | GitHub logins of owners |
| `linear_links` | string[] | | Linear issue URLs or IDs |
| `journey` | object | | Optional: inline steps object only (no pointer) |
| `regions` | string[] | | Region IDs this feature touches |

**Note:** Criticality is stored in `.map/criticality.yaml`, not inline in features.

**Journey attachment:** A feature MAY have an optional journey describing user steps. Journey is **inline-only** (no pointer union):

```yaml
journey:
  steps:
    - cart
    - payment_method
    - enqueue_order
    - confirm_or_fail
```

**Example:** `.map/features/checkout.yaml`

```yaml
id: checkout
surface: checkout
title: Order Placement
what: User places an order; charge happens asynchronously
why: Order should stand even if the payment provider is down
status: shipped
owners: [atralice]
journey:
  steps:
    - cart
    - payment_method
    - enqueue_order
    - confirm_or_fail
regions: [orders-svc, postgres, stripe, trigger]
depends_on: []
```

---

## Implementation Lens

### Region

A **Region** is a technical component: service, package, database, or 3rd-party integration.

**File:** `.map/regions/<id>.yaml`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✓ | Unique identifier |
| `kind` | enum | ✓ | `service` \| `package` \| `db` \| `3p` |
| `title` | string | ✓ | Human-readable name |
| `paths` | string[] | | Code paths (glob patterns) |
| `deps` | string[] | | Region IDs this depends on |

**Example:** `.map/regions/orders-svc.yaml`

```yaml
id: orders-svc
kind: service
title: Orders service
paths:
  - next/src/**/orders/**
deps: [postgres, stripe, trigger]
```

---

### Pattern

A **Pattern** documents architectural patterns, conventions, or standards that are **not atomic decisions**.

**File:** `.map/patterns/<id>.md`

Patterns are markdown files for true architectural guidance (e.g., "How we structure API routes", "Database naming conventions"). 

**Important distinction:**
- **Decisions** = atomic choice records stored as YAML in `.map/decisions/` (e.g., "chosen X over Y because Z")
- **Patterns** = non-decision architectural documentation stored as markdown in `.map/patterns/`

Link to patterns from decisions using `ref: pattern:<id>` when a decision references architectural guidance.

---

### Tooling

Declared inventory of tools available in this workspace.

**File:** `.map/tooling/clis.yaml`

```yaml
- name: gh
  kind: cli
  install_hint: "brew install gh"
  requires_caps: [github:read]

- name: stripe
  kind: cli
  install_hint: "brew install stripe/stripe-cli/stripe"
  requires_caps: [stripe:read]
```

**File:** `.map/tooling/caps.yaml`

Capability declarations and role mappings.

```yaml
caps:
  - id: db:write
    title: Database write access
    roles: [senior, staff]
  
  - id: stripe:read
    title: Stripe read-only
    roles: [junior, senior, staff, product]
```

---

### Environment Catalog

**File:** `.map/env/catalog.yaml`

Declares environment variable **names only** (never values or secrets).

```yaml
vars:
  - name: DATABASE_URL
    required: true
    description: Postgres connection string
  
  - name: STRIPE_SECRET_KEY
    required: true
    description: Stripe API key
```

---

## Control Lens

### Decision

A **Decision** is an atomic record of a choice made for a feature, surface, region, or workspace.

**File:** `.map/decisions/<id>.yaml`

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string | ✓ | Unique identifier |
| `subjects` | string[] | ✓ | Subject references (see below) |
| `status` | enum | ✓ | `confirmed` \| `inferred` \| `superseded` |
| `chosen` | string | ✓ | What was chosen |
| `rejected` | string | ✓ | What was rejected (alternatives) |
| `why_chosen` | string | ✓ | Rationale for chosen |
| `why_rejected` | string | ✓ | Rationale for rejected |
| `assumption` | object | | Optional assumption with status |
| `evidence` | object[] | | Evidence (PR links, commits, notes) |

**Note:** Scope is derived from the subjects prefix (`feature:`, `surface:`, `region:`, or `workspace`).

**Subject format:**

- `feature:<id>` — references a feature
- `surface:<id>` — references a surface
- `region:<id>` — references a region
- `pattern:<id>` — references a pattern
- `workspace` — workspace-level decision

**Example:** `.map/decisions/checkout-queue.yaml`

```yaml
id: checkout-queue
subjects: [feature:checkout]
status: confirmed
chosen: Orders go on a queue
rejected: Charge the card in the request
why_chosen: Provider can be down; order still stands
why_rejected: Timeout double-charged in the past
assumption:
  text: Webhooks arrive in order
  status: inferred
evidence:
  - type: pr
    ref: https://github.com/org/repo/pull/123
  - type: note
    ref: "Validated in staging 2026-09-15"
```

---

### Ownership

**File:** `.map/ownership.yaml`

Maps subjects to owners and optional backup owners.

```yaml
- subject: feature:checkout
  owners: [atralice]
  backup: []

- subject: surface:checkout
  owners: [atralice]
  backup: [teammate]

- subject: region:orders-svc
  owners: [atralice]
  backup: []
```

Subject format same as decisions: `feature:<id>`, `surface:<id>`, `region:<id>`, etc.

---

### Criticality

**File:** `.map/criticality.yaml`

Maps subjects to criticality levels.

```yaml
- subject: feature:checkout
  level: critical

- subject: surface:checkout
  level: critical

- subject: region:orders-svc
  level: critical

- subject: feature:demo-sandbox
  level: experimental
```

**Levels:**

- `critical` — core product capability; outage = incident; whiteboard required
- `standard` — important but not business-critical
- `experimental` — prototype / exploratory; lighter process

---

## Packing by Feature/Surface

When agents or CLI tools pack context (e.g., `map pack feature:checkout`), they gather:

1. The feature/surface YAML
2. All decisions with matching subjects
3. All regions referenced by the feature
4. Ownership and criticality for those subjects
5. Relevant tooling/caps from tooling/
6. Code paths from regions (bounded by token budget)

**Surface pack** includes all features on that surface.

**Feature pack** is scoped to one feature and its direct dependencies.

---

## Migration from v1

**Breaking changes:**

1. **Flow → Feature + Surface:** 
   - Old: `.map/flows/<id>.yaml` with `flow` field in decisions
   - New: `.map/features/<id>.yaml` with `surface` field, `feature:<id>` in decisions
   
2. **Decision subjects:**
   - Old: `flow: <id>` top-level field
   - New: `subjects: [feature:<id>]` array (scope is derived from prefix)

3. **Ownership/criticality subjects:**
   - Old: `subject: flow:<id>`
   - New: `subject: feature:<id>` or `surface:<id>`

4. **Criticality location:**
   - Old: Inline `criticality` field in feature YAML
   - New: Centralized in `.map/criticality.yaml` only

5. **Journey format:**
   - Old: `steps: [...]` top-level array
   - New: `journey: { steps: [...] }` inline object or pointer to file

**Migration steps:**

1. Bump `schema_version: 2` in `.map/appmap.yaml` (remove duplicate `version` field if present)
2. Create `.map/surfaces/` directory and at least one surface
3. Move `.map/flows/<id>.yaml` → `.map/features/<id>.yaml`
   - Add `surface: <surface-id>` field
   - Remove inline `criticality` field (move to `.map/criticality.yaml`)
   - Wrap `steps` array as `journey: { steps: [...] }` if present
4. Update all `.map/decisions/*.yaml`:
   - Change `flow: <id>` to `subjects: [feature:<id>]`
   - Remove `scope` field (derived from subjects prefix)
5. Update `.map/ownership.yaml` and `.map/criticality.yaml`:
   - Change `flow:<id>` to `feature:<id>` in subjects
6. Delete `.map/flows/` directory
7. Use `.map/patterns/` for architectural patterns only; convert ADRs to `.map/decisions/*.yaml`

---

## Validation

CLI validation (`map validate`) checks:

- Schema version matches files present
- All refs resolve (surface in feature, region in feature.regions, etc.)
- Required fields present
- Subject format valid
- No orphaned files

---

## See Also

- [Decision: Text-based Source of Truth](../.map/decisions/storage-text-sot.yaml)
- [Decision: Schema v2 Object Model](../.map/decisions/schema-v2-surface-feature.yaml)
- [SPEC.md](../SPEC.md) — technical architecture
- [PRODUCT.md](PRODUCT.md) — product vision
