# ADR 0002: Schema v2 Object Model — Surface + Feature Replace Flow

**Date:** 2026-09-20  
**Status:** Confirmed  
**Scope:** workspace  
**Supersedes:** Schema v1 Flow-primary model  

---

## Context

AppMap schema v1 used **Flow** as the primary product object (stored in `.map/flows/<id>.yaml`). Flows represented user journeys or product capabilities, with steps and regions.

Product feedback and dogfooding revealed:

1. **"Flow" is ambiguous** — unclear if it's a user journey, a feature, or a technical data flow.
2. **No product hierarchy** — hard to group related capabilities or answer "what's in the Checkout surface?"
3. **Journey overloaded** — some "flows" are features (order placement), others are just step sequences.
4. **Ownership/criticality awkward** — "flow" conflated product area with shippable unit.

---

## Decision

**Chosen:** Schema v2 — Surface + Feature as primary product objects. Journey is optional attachment.

**Rejected:** Keep Flow as primary.

---

## New object model

### Surface (new)

A **Surface** is a product neighborhood / area. Surfaces group related features.

- **File:** `.map/surfaces/<id>.yaml`
- **Fields:** `id`, `title`, `what`, `owners`, `status`
- **Example:** "Checkout & Orders" surface contains multiple features (order placement, refunds, tracking).

### Feature (replaces Flow as primary)

A **Feature** is a shippable capability within a Surface.

- **File:** `.map/features/<id>.yaml` (was `.map/flows/<id>.yaml`)
- **Fields:** `id`, `surface` (ref), `title`, `what`, `why`, `status`, `owners`, `regions`, `phases`, `depends_on`, `linear_links`, optional `journey`
- **Example:** "Order Placement" feature on "Checkout" surface.

### Journey (demoted to optional attachment)

A **Journey** is an optional list of user/system steps, attached to a Feature.

- Can be **inline** (`journey.steps: [...]`) or **pointer** to companion file.
- Not every feature needs a journey (e.g., "API rate limiting" is a feature without a user journey).

---

## Why chosen (Surface + Feature)

1. **Clear product hierarchy** — Surfaces group Features; easy to answer "what's on the Checkout surface?"
2. **Unambiguous names** — "Feature" = shippable capability. "Surface" = product area. No overload.
3. **Journey as attachment** — optional; not every feature is a user flow.
4. **Ownership scales** — you can own a Surface (responsible for the area) or a Feature (responsible for one capability).
5. **Status lifecycle fits** — features have `candidate | building | shipped | deprecated`; surfaces have `active | planned | deprecated`.
6. **Aligns with Linear/Jira** — features map naturally to epics or stories; surfaces map to components.

---

## Why rejected (keep Flow)

- "Flow" term caused confusion (is it a user journey? a feature? a data flow?).
- No natural grouping — hard to organize related flows without inventing ad-hoc tags.
- Journey steps were mandatory in v1, but not all capabilities are journeys.

---

## Migration from v1

### Breaking changes

1. **Flow → Feature:**
   - `.map/flows/<id>.yaml` → `.map/features/<id>.yaml`
   - Add `surface: <surface-id>` field

2. **Decision subjects:**
   - Old: `flow: <id>` (top-level field)
   - New: `subjects: [feature:<id>]` (array) + `scope: feature`

3. **Ownership/criticality subjects:**
   - Old: `subject: flow:<id>`
   - New: `subject: feature:<id>` or `surface:<id>`

4. **Journey:**
   - Old: `steps: [...]` (top-level, required)
   - New: `journey: { steps: [...] }` (optional object) or `journey: path/to/file.yaml` (pointer)

### Migration steps (documented in SCHEMA.md)

1. Create `.map/surfaces/` and define at least one surface.
2. Move flows to features, add `surface` field.
3. Update decisions to use `subjects` array and `scope`.
4. Update ownership/criticality subjects.
5. Delete `.map/flows/`.
6. Bump `schema_version: 2` in `.map/appmap.yaml`.

---

## Implications

1. **Pack by feature or surface** — `map pack feature:checkout` or `map pack surface:checkout`.
2. **Decisions scoped to feature** — `subjects: [feature:checkout]`, `scope: feature`.
3. **Ownership at two levels** — surface owners (area leads) and feature owners (capability leads).
4. **Criticality by feature or surface** — critical surface = all features on it are important; or individual features marked critical.
5. **Journey optional** — agents and docs acknowledge that not every feature has a user journey.

---

## Unchanged (from v1)

- **Text-file SoT** — `.map/` in git remains source of truth (ADR 0001 stands).
- **Atomic decisions** — same structure, just updated subjects.
- **Regions** — implementation lens unchanged (services, packages, DBs, 3rd parties).
- **Patterns, tooling, env, integrations** — implementation lens additions unchanged.
- **Control lens** — decisions, ownership, criticality structure unchanged (only subject format updated).

---

## Assumptions

- Product teams can define surfaces (product areas) without ambiguity.
- Surfaces are stable; features ship and evolve more frequently.
- Journey as optional attachment covers both journey-driven features (user flows) and non-journey features (APIs, background jobs).

---

## Status

**Confirmed** — schema v2 is the current model.

Seed data (`.map/` in this repo) updated to v2.

CLI `map pack`, `map validate`, and web dashboard must be updated to support v2 (out of scope for this ADR; implementation tracked separately).

---

## Related

- [ADR 0001: Text-based Source of Truth](0001-storage-text-sot.md) — storage model unchanged
- [SCHEMA.md](../../docs/SCHEMA.md) — full schema v2 reference
- [PRODUCT.md](../../docs/PRODUCT.md) — product vision (Surface/Feature terminology)
