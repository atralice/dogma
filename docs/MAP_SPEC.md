# AppMap — Map Specification (Product)

**Date:** 2026-09-20  
**Owner:** Antonio Tralice (product)  
**Handoff:** Architect owns SCHEMA ADR + `.map/` seed rewrite  
**Status:** Product spec complete; ready for architect implementation

---

## 1. Problem

Coding agents ship faster than shared product understanding. Teams lose:
- What the product is for and which flows exist
- Why choices were made
- Who owns what
- Which tools agents may use
- Rising token cost from rediscovering the repo every session

**Solution requirement:** The map must be durable in-repo (git-versioned) and usable by any harness (Claude Code, Codex, Cursor, Grok, custom).

---

## 2. Who

| Persona | Day-1? | Job with the map |
|---|---|---|
| **Eng / technical founder** | ✓ | Navigate map, confirm decisions, get agent packs, see gaps |
| **Coding agent** | ✓ | What's next, which skill/tool, flow+decision slice, patterns |
| **Product** | Later | Flows, ownership, decisions, status — no DB/MCP guts |
| **Leadership / "suits"** | Later | Verify operation: owners, critical blind spots, what's shipping |

**Primary day-1 buyer/user:** Eng lead, staff eng, technical founder.

---

## 3. Jobs-to-be-done

### Job 1: Cheap, fast agent context
**User:** Coding agent  
**Job:** Get a small, high-signal slice of the codebase (flows, decisions, regions, allowed tools) instead of re-exploring everything.  
**Outcome:** Fewer tokens, faster tasks, on-pattern output.

### Job 2: Confirm what the product is
**User:** Eng / technical founder  
**Job:** See candidate flows (inferred or agent-suggested), confirm what's real, reject what's not.  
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
**Job:** Know who owns which flow/region, what's critical vs experimental.  
**Outcome:** Whiteboard pressure only on critical+owned; bus factor visible.

### Job 6: Mission control for leadership
**User:** Product, leadership  
**Job:** Verify operation without asking eng for a tour — flows, owners, blind spots, what's shipping.  
**Outcome:** Calm dashboard view, not technical guts.

---

## 4. Concepts

### Flow
**What:** A product capability or user journey. NOT team rituals, NOT repo folders.

**Examples (canonical):**
- "Checkout" — user places order; charge happens async
- "Disbursements" — pay sellers weekly
- "Preview deploys" — every PR gets a live URL

**NOT flows:**
- "Sprint planning"
- "Deploy to staging" (unless that IS the product)
- "src/payments/"

**Lifecycle:**
- `candidate` — inferred or agent-suggested; not confirmed
- `confirmed` — owner stamped it as real
- `deprecated` — product dropped this; keep for history

**Acceptance criteria:** See §5.

---

### Decision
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

**Acceptance criteria:** See §5.

---

### Ideas
**What:** Open product suggestions not yet promoted to roadmap.

**Where:** `docs/IDEAS.md` (flat file) until promoted.

**NOT in `.map/decisions/`:** Ideas are not decisions. Promote an idea → mint a decision when chosen.

---

## 5. Acceptance criteria (fields as product requirements)

### Flow fields (required)

| Field | Type | Product requirement |
|---|---|---|
| `id` | slug | Stable identifier; lowercase-hyphen; do not change after confirm |
| `title` | string | Human-readable name (e.g. "Checkout") |
| `what` | text | Short — what this flow does |
| `why` | text | Short — why it exists / business reason |
| `status` | enum | `candidate` \| `confirmed` \| `deprecated` |
| `criticality` | enum | `critical` \| `standard` \| `experimental` |
| `owners` | list | GitHub usernames or team slugs |
| `steps` | list | Stable step ids (lowercase-hyphen); order matters; machine-readable |
| `regions` | list | Region ids this flow touches |

**Optional fields:**
- `assumptions` — open questions / unvalidated beliefs about this flow
- `evidence` — links to PRs/commits where flow was built

**Examples of good `steps`:**
```yaml
steps:
  - cart
  - payment_method
  - enqueue_order
  - confirm_or_fail
```

**Examples of BAD `steps`:** prose paragraphs, changing ids, UUIDs.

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
| `subjects` | list | What this decision affects: `flow:<id>`, `region:<id>`, or omit if workspace-wide |
| `scope` | enum | `flow` \| `region` \| `workspace` (use `workspace` for product/architecture-wide) |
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
4. **Subjects = flows/regions OR workspace:** Don't leave empty if it's flow/region-specific. Use `workspace` for product-wide calls.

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
    ref: https://github.com/example/repo/pull/123
decided_at: 2026-09-15
```

---

## 6. Constraints (architect-locked, treat as given)

These are product-locked; architect implements but does not change:

1. **Source of truth = text files under `.map/` in git**  
   Not SQLite in repo. Not JSON API-first. Git-versioned YAML/Markdown.

2. **Not a DB in the repo**  
   DBs (Postgres, etc.) may exist later as caches for the web UI. The repo files are canonical.

3. **Agents read via `map pack`**  
   CLI command emits a token-budgeted slice. Not "read all YAMLs yourself."

4. **Prefer CLI writes**  
   `map` CLI for adding/updating flows/decisions. Web UI can write later, but CLI is day-1.

5. **Canonical examples on `main`**  
   - Flow: `checkout` (checkout.yaml)
   - Decision: `checkout-queue` (checkout-queue.yaml)
   - NOT the strategy mega-files from this PR branch (architect rewrites)

6. **Harness-agnostic**  
   Any agent (Claude Code, Codex, Cursor, Grok, custom) uses the same `.map/` + CLI.

---

## 7. Out of scope (do not build)

Product explicitly descopes:

- **Classifier ML (jev)** — stub importance field; ML = later / architect/eng
- **Web UI build** — specs only; architect/eng builds
- **Doctor-first CLI** — `map doctor` demoted; `map pack` primary
- **Token-point tickets** — nice-to-have / future (see `docs/IDEAS.md`)
- **Lint-for-agents** — nice-to-have / future (see `docs/IDEAS.md`)
- **Replacing Linear/Jira** — not a tracker of record; integrates later
- **Full Sentry/observability panels** — map links to Sentry; not embedded

---

## 8. Success criteria (product acceptance)

Ship when:

1. **`map pack` usable by an agent**  
   CLI reads `.map/`, emits flow+decision slice, agent uses it without re-exploring repo.

2. **Decisions are atomic**  
   One chosen per record. Strategy talk = many small decisions, not one YAML blob.

3. **jev + gate stubbed**  
   `importance.jev` and `importance.gate` fields exist; values can be manual/placeholder. ML scoring = later.

4. **Flows are product capabilities**  
   NOT folders, NOT team rituals. "Checkout" yes, "Sprint planning" no.

5. **Strategy talk documented correctly**  
   Conversations like "2026-09-20 with Antonio" mint multiple atomic decisions + update docs. NOT one mega-decision YAML.

6. **Canonical examples clean**  
   `checkout.yaml` + `checkout-queue.yaml` on main are exemplars. This PR's strategy files = non-canonical (architect rewrites).

---

## 9. Open questions (real product unknowns)

| Question | Status | Owner |
|---|---|---|
| What is the **first Bloc flow** to model? | Open | Antonio + architect during Bloc dogfood |
| What **exact jev threshold** (0–1) do we dogfood with? | Open | Antonio during dogfood; tune later |
| Do we need **sub-flows** or keep flat steps? | Open | Architect + dogfood; prefer simple first |
| How do **inferred vs confirmed** flow statuses transition? | Open | Architect + product on first inferred flow |

**Not product questions (architect owns):**
- File format (YAML vs Markdown vs mix)
- Directory depth (`.map/flows/*.yaml` vs `.map/flows/checkout/*.yaml`)
- CLI argument syntax (`map pack <flow>` vs `map pack --flow=checkout`)

---

## 10. Handoff

### Architect owns
1. **SCHEMA ADR** — define exact YAML/Markdown schema for flows, decisions, regions, ownership, criticality
2. **Rewrite `.map/` seed** — replace this PR's non-canonical strategy examples with clean `checkout` + `checkout-queue`
3. **CLI skeleton** — `map pack` stub (read, slice, emit)
4. **Validation** — schema checks, required fields, stable ids

### Product keeps
- `docs/PRODUCT.md` — pitch, jev, pack-first, agency, competitive, roadmap
- `docs/IDEAS.md` — ideas inbox (not committed roadmap)
- `docs/MAP_SPEC.md` — this spec
- `SPEC.md` — technical spec (architect updates as needed)

### Non-canonical seed (temporary)
The `.map/decisions/2026-09-20-strategy-lock.yaml` and `.map/flows/appmap-product.yaml` on this PR branch are **non-canonical** pending architect rewrite. They demonstrate the product intent but do not match the final schema. Architect will replace with clean examples.

---

## References

- [`SCHEMA.md`](./SCHEMA.md) — Complete schema documentation with storage architecture, field definitions, and examples
- [`PRODUCT.md`](./PRODUCT.md) — product brief, pitch, competitive
- [`IDEAS.md`](./IDEAS.md) — ideas inbox (KPI, ideas surface)
- [`SPEC.md`](../SPEC.md) — technical milestones, architecture, deploy
