# AppMap — Map Specification (Product)

**Date:** 2026-09-20  
**Owner:** Antonio Tralice (product)  
**Handoff:** Architect owns SCHEMA ADR + `.map/` seed rewrite  
**Status:** Product spec complete; ready for architect implementation

---

## 1. Problem

Coding agents ship faster than shared product understanding. Teams lose:
- What the product is and what capabilities exist
- Why choices were made
- Who owns what
- Which tools agents may use
- Rising token cost from rediscovering the repo every session

**Solution requirement:** The map must be durable in-repo (git-versioned) and usable by any harness (Claude Code, Codex, Cursor, Grok, custom).

---

## 2. What AppMap Is

**Agent-first map of a product in git.**

Not a second Linear. Not a wiki. Agents `map pack` a slice; humans steer via control gates.

### Three lenses (same graph, different entry)

1. **Product lens** — what the product is / can do
2. **Implementation lens** — how it's built + how agents may work in the repo
3. **Control lens** — owners, criticality, jev human vs agent gates

---

## 3. Who

| Persona | Day-1? | Job with the map |
|---|---|---|
| **Eng / technical founder** | ✓ | Navigate map, confirm decisions, get agent packs, see gaps |
| **Coding agent** | ✓ | What's next, which skill/tool, feature+decision slice, patterns |
| **Product** | Later | Features, ownership, decisions, status — no DB/MCP guts |
| **Leadership / "suits"** | Later | Verify operation: owners, critical blind spots, what's shipping |

**Primary day-1 buyer/user:** Eng lead, staff eng, technical founder.

---

## 4. Jobs-to-be-done

### Job 1: Cheap, fast agent context
**User:** Coding agent  
**Job:** Get a small, high-signal slice of the codebase (features, decisions, zones, allowed tools) instead of re-exploring everything.  
**Outcome:** Fewer tokens, faster tasks, on-pattern output.

### Job 2: Confirm what the product is
**User:** Eng / technical founder  
**Job:** See candidate features (inferred or agent-suggested), confirm what's real, reject what's not.  
**Outcome:** Humans stay the authority on "what we are building."

### Job 3: Lock decisions with evidence
**User:** Eng / technical founder (decider)  
**Job:** Record exactly one chosen option per decision, with alternatives considered, rationale, and assumptions. Link to evidence (PR, commit, conversation).  
**Outcome:** Full decision trail; no "why did we do this?" archaeology later.

### Job 4: Human gates on important decisions
**User:** Eng / technical founder  
**Job:** Let agents make trivial decisions autonomously; force human review on consequential calls (architecture, money, auth, data, irreversibility).  
**Outcome:** Speed where safe, brakes where it matters.

### Job 5: Ownership + criticality
**User:** Eng / technical founder, product  
**Job:** Know who owns which feature/zone, what's critical vs experimental.  
**Outcome:** Whiteboard pressure only on critical+owned; bus factor visible.

### Job 6: Mission control for leadership
**User:** Product, leadership  
**Job:** Verify operation without asking eng for a tour — features, owners, blind spots, what's shipping.  
**Outcome:** Calm dashboard view, not technical guts.

---

## 5. Product Lens — Core Concepts

### Surface
**What:** Neighborhood or product area you enter. A logical grouping of related features.

**Examples (deferred product context):**
- Intake
- Task management
- Documents
- Identification
- Marketplace
- Admin
- Referral portal

**Purpose:** Organization and entry point into the product map. Surfaces are NOT the primary unit of work — Features are.

---

### Feature
**What:** Shippable capability on a surface. The primary product noun.

**Fields (conceptual):**
- **status** — idea | shaping | building | live | iterating | deprecated (or similar lifecycle)
- **phases** — optional; stages within feature development
- **dependencies** — links to other features/surfaces
- **owners** — who owns this
- **Linear link-outs** — never duplicate backlog; link to Linear for tickets/projects/initiatives

**Key principle:** Features are what the product can do. Linear is the tracker of record; AppMap links out, never duplicates.

**NOT features:**
- Team rituals ("Sprint planning")
- Infrastructure-only work (unless that IS the product)
- Code folders ("src/payments/")

---

### Journey / Steps
**What:** Optional under Feature. NOT a primary noun.

User journeys and steps exist as supporting detail to describe how a feature works, but they are not the organizing principle.

**Relationship:** Feature → optional journey → steps

---

## 6. Implementation Lens — Day-1 Node Types (Locked)

The implementation lens shows how the product is built and how agents may work in the repo.

### Day-1 core nodes (6 types):
1. **Skills catalog** — documented agent skills
2. **Tooling** — CLI / MCP / scripts
3. **Env catalog** — names + purpose + where set (NEVER values)
4. **Integrations** — third-party services
5. **Quality gates** — lint, tests, CI checks
6. **Thin items:**
   - Job runners
   - Deploy/preview targets
   - Design-surface ownership

### Also retained:
- **Zones/components** — code organization
- **Patterns/ADRs** — as linked implementation objects

### Explicitly OUT:
- **Deep docs** — link-only; not embedded
- **Secrets/values** — OUT forever; only catalog existence and purpose

**Key principle:** Show tooling readiness and caps; never store secret values.

---

## 7. Control Lens — Governance

The control lens shows who decides, what matters, and where humans must review.

### Core elements:
- **Owners** — who owns features, surfaces, zones
- **Criticality** — critical | standard | experimental
- **Decisions with jev stubs** — importance scoring + human vs agent gates
- **ADRs** — architecture decision records linked to decisions

**Key principle:** Human gates on consequential decisions; agents move fast on safe decisions; always document.

---

## 8. Decision Model (Cross-Lens)

Decisions appear in the control lens but affect all lenses.

**What:** Exactly one locked choice per record. A decision has:
- ONE chosen option
- Zero or more rejected alternatives
- Rationale (why chosen, why rejected)
- Assumptions
- Evidence links

**Key rule:** Meetings mint many decisions. A strategy talk like "2026-09-20 with Antonio" produces MANY atomic decision records (pitch, jev, pack-first, doctor demotion, agency, etc.), NOT one mega-YAML blob.

**Lifecycle (status):**
- `proposed` — not decided yet
- `confirmed` — locked
- `superseded` — replaced by newer decision

---

## 9. Acceptance Criteria (Fields as Product Requirements)

### Feature fields (required)

| Field | Type | Product requirement |
|---|---|---|
| `id` | slug | Stable identifier; lowercase-hyphen; do not change after confirm |
| `title` | string | Human-readable name (e.g. "Checkout") |
| `what` | text | Short — what this feature does |
| `why` | text | Short — why it exists / business reason |
| `status` | enum | `idea` \| `shaping` \| `building` \| `live` \| `iterating` \| `deprecated` (or similar) |
| `criticality` | enum | `critical` \| `standard` \| `experimental` |
| `owners` | list | GitHub usernames or team slugs |
| `surface` | string | Surface id this feature belongs to |
| `zones` | list | Zone ids this feature touches |

**Optional fields:**
- `phases` — development phases for this feature
- `dependencies` — links to other features
- `steps` — stable step ids if journey detail is needed (lowercase-hyphen; order matters)
- `assumptions` — open questions / unvalidated beliefs
- `linear_refs` — links to Linear issues/projects/initiatives (never duplicate backlog)
- `evidence` — links to PRs/commits where feature was built

**Examples of good `steps` (when used):**
```yaml
steps:
  - cart
  - payment_method
  - enqueue_order
  - confirm_or_fail
```

**Examples of BAD `steps`:** prose paragraphs, changing ids, UUIDs.

---

### Surface fields (required)

| Field | Type | Product requirement |
|---|---|---|
| `id` | slug | Stable identifier; lowercase-hyphen |
| `title` | string | Human-readable name (e.g. "Task Management") |
| `what` | text | Short — what this surface area covers |
| `owners` | list | GitHub usernames or team slugs |

**Optional fields:**
- `features` — list of feature ids on this surface
- `criticality` — inherited from features or set at surface level

---

### Decision fields (required)

| Field | Type | Product requirement |
|---|---|---|
| `id` | slug | Stable identifier; lowercase-hyphen; do not change |
| `title` | string | Short human-readable (e.g. "Use async queue for orders") |
| `status` | enum | `proposed` \| `confirmed` \| `superseded` |
| `chosen` | text | The option we picked (short) |
| `alternatives` | list | Other options considered (short strings) |
| `rationale` | text | Why chosen, why alternatives rejected (can be multi-line) |
| `assumptions` | list | Unvalidated beliefs; each has `text` + `status` (`confirmed` \| `inferred`) |
| `subjects` | list | What this decision affects: `feature:<id>`, `surface:<id>`, `zone:<id>`, or omit if workspace-wide |
| `scope` | enum | `feature` \| `surface` \| `zone` \| `workspace` |
| `importance` | object | `{jev: float, gate: "human" \| "agent"}` — jev = 0–1; gate = who decided |
| `decided_by` | object | `{actor: "human" \| "agent", who: string}` — who = GitHub username or agent run id |
| `evidence` | list | Links to PRs, commits, conversations, docs; each has `type` + `ref` |
| `decided_at` | date | ISO date when locked |

**Optional fields:**
- `supersedes` — id of the decision this replaces (when status = superseded for the old one)

**Key product rules:**
1. **Atomic decisions:** ONE chosen, not "we decided A and B and C" — split into multiple decision records.
2. **Importance gating:** If `importance.jev > threshold` (user-set), then `importance.gate` MUST be `human`. Product does not define threshold or jev ML; architect/eng does.
3. **Meetings → many decisions:** A single strategy talk may produce 5–10 decision records, not one.
4. **Subjects = features/surfaces/zones OR workspace:** Don't leave empty if specific. Use `workspace` for product-wide calls.

**Example structure (product intent):**
```yaml
id: async-queue-orders
title: Use async queue for orders
status: confirmed
chosen: Orders go on a queue
alternatives:
  - Charge card in the request
rationale: |
  Provider can be down; order still stands.
  Timeout double-charged us in the past.
assumptions:
  - text: Webhooks arrive in order
    status: inferred
subjects:
  - feature:checkout
scope: feature
importance:
  jev: 0.8
  gate: human
decided_by:
  actor: human
  who: atralice
evidence:
  - type: PR
    ref: https://github.com/example/repo/pull/123
decided_at: 2026-09-15
```

---

## 10. Implementation Lens — Environment Catalog Policy

**What goes in the env catalog:**
- Environment variable names (e.g. `DATABASE_URL`)
- Purpose of each variable
- Where it should be set (local dev, staging, prod)

**NEVER in the map:**
- Actual secret values
- Credentials
- API keys
- Connection strings with embedded passwords

**Key principle:** Document existence and purpose; enforcement happens on the machine.

---

## 11. Storage & Source of Truth (Architect-Locked)

These are product-locked; architect implements but does not change:

1. **Source of truth = text files under `.map/` in git**  
   Not SQLite in repo. Not JSON API-first. Git-versioned YAML/Markdown.

2. **Not a DB in the repo**  
   DBs (Postgres, etc.) may exist later as caches for the web UI. The repo files are canonical.

3. **Agents read via `map pack`**  
   CLI command emits a token-budgeted slice. Not "read all YAMLs yourself."

4. **Pack keys off feature or surface** (+ linked implementation/control)  
   Example: `map pack feature:checkout` returns feature detail + linked decisions + touched zones + allowed tools.

5. **Prefer CLI writes**  
   `map` CLI for adding/updating features/decisions. Web UI can write later, but CLI is day-1.

6. **Harness-agnostic**  
   Any agent (Claude Code, Codex, Cursor, Grok, custom) uses the same `.map/` + CLI.

---

## 12. Day-1 Dogfood Note

**Starting seed:** AppMap-on-AppMap (PR #6) with `schema_version: 3`.

**Division of ownership:**
- **Architect:** Owns `docs/SCHEMA.md` and the `.map/` seed files  
- **Product:** Owns `docs/MAP_SPEC.md`, `docs/PRODUCT.md`, and `docs/IDEAS.md` (when present)

**Key principle:** Do not duplicate schema definitions from `SCHEMA.md` into product docs. Product specs reference the schema; architect maintains the canonical YAML structure.

---

## 13. Reference Products for Examples

- **Deferred** — primary example product for dogfooding surfaces and features
- **Bloc** — secondary dogfood product (later)

**Note:** Canonical examples use Deferred product areas like Intake, Task management, Documents, etc.

---

## 14. Out of Scope (Do Not Build)

Product explicitly descopes:

- **Classifier ML (jev)** — stub importance field; ML = later / architect/eng
- **Web UI build** — specs only; architect/eng builds
- **Doctor-first CLI** — `map doctor` demoted; `map pack` primary
- **Token-point tickets** — nice-to-have / future (see `docs/IDEAS.md`)
- **Lint-for-agents** — nice-to-have / future (see `docs/IDEAS.md`)
- **Replacing Linear/Jira** — not a tracker of record; integrates later
- **Full Sentry/observability panels** — map links to Sentry; not embedded
- **Inventing YAML schema** — product documents; architect owns schema
- **Rewriting `.map/` seed** — architect owns
- **Building CLI** — product specs; architect/eng builds

---

## 15. Success Criteria (Product Acceptance)

Ship when:

1. **`map pack` usable by an agent**  
   CLI reads `.map/`, emits feature+decision slice, agent uses it without re-exploring repo.

2. **Decisions are atomic**  
   One chosen per record. Strategy talk = many small decisions, not one YAML blob.

3. **jev + gate stubbed**  
   `importance.jev` and `importance.gate` fields exist; values can be manual/placeholder. ML scoring = later.

4. **Features are product capabilities**  
   NOT folders, NOT team rituals. "Checkout" yes, "Sprint planning" no.

5. **Three lenses clear**  
   Product, implementation, control lenses are distinct and documented.

6. **Surfaces as entry points**  
   Features belong to surfaces; surfaces organize the product map.

7. **Implementation day-1 six**  
   Skills, tooling, env catalog, integrations, quality gates, thin items are documented.

8. **Secrets policy explicit**  
   Never store values; catalog names and purpose only.

---

## 16. Open Questions (Real Product Unknowns)

| Question | Status | Owner |
|---|---|---|
| What are the **first Deferred surfaces** to model? | Open | Antonio + architect during dogfood |
| What **exact jev threshold** (0–1) do we dogfood with? | Open | Antonio during dogfood; tune later |
| Do we need **phases** within features? | Open | Architect + product; defer complexity if not needed |
| How do **inferred vs confirmed** feature statuses transition? | Open | Architect + product on first inferred feature |

**Not product questions (architect owns):**
- File format (YAML vs Markdown vs mix)
- Directory depth (`.map/features/*.yaml` vs `.map/surfaces/intake/*.yaml`)
- CLI argument syntax (`map pack feature:checkout` vs `map pack --feature=checkout`)

---

## 17. Handoff

### Architect owns
1. **SCHEMA ADR** — define exact YAML/Markdown schema for surfaces, features, decisions, zones, ownership, criticality, implementation nodes
2. **Rewrite `.map/` seed** — replace non-canonical examples with clean Deferred examples (surfaces, features, decisions)
3. **CLI skeleton** — `map pack` stub (read, slice, emit)
4. **Validation** — schema checks, required fields, stable ids

### Product keeps
- `docs/PRODUCT.md` — pitch, jev, pack-first, agency, competitive, roadmap
- `docs/IDEAS.md` — ideas inbox (not committed roadmap)
- `docs/MAP_SPEC.md` — this spec
- `SPEC.md` — technical spec (architect updates as needed)

### Schema delta note
This product spec locks the model (surfaces, features, three lenses, implementation day-1 six, secrets policy). Architect translates to schema and rewrites `.map/` seed accordingly.

---

## References

- [`PRODUCT.md`](./PRODUCT.md) — product brief, pitch, competitive
- [`IDEAS.md`](./IDEAS.md) — ideas inbox (KPI, ideas surface)
- [`SPEC.md`](../SPEC.md) — technical milestones, architecture, deploy

**Note:** `SCHEMA.md` is architect-owned; product does not edit.
