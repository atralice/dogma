# AppMap — Product Brief

**Date:** 2026-09-20  
**Status:** Product specs complete; architect handoff (`.map/` rewrite + SCHEMA ADR). Dogfood: Deferred (primary examples); Bloc (secondary).  
**Repo:** https://github.com/atralice/appmap

**Note:** Current `.map/` seed examples are non-canonical pending architect rewrite. See [`MAP_SPEC.md`](./MAP_SPEC.md) for handoff details. Examples will use Deferred product surfaces (Intake, Task management, Documents, etc.).  

---

## One-liner

**Agent-first map of your product in git. Agents get cheap context. Humans own important decisions. Everything is documented.**

Primary pitch: **Mission control for your app** — agents move so fast you need a place to see and control the operation.

Three lenses (same graph):
- **Product** — what the product is / can do (surfaces, features)
- **Implementation** — how it's built + how agents may work (skills, tooling, env catalog, integrations, quality gates)
- **Control** — owners, criticality, human vs agent gates

Desired side effects (not the headline): lower token cost, more human control.

Note: Capabilities are intentionally tangled; we don't force a single-wedge cut of the product.

---

## Problem

Coding agents ship faster than human understanding. Teams lose:

- what the product is and what capabilities exist  
- why choices were made  
- who owns what  
- which tools an agent may use  
- rising token cost from rediscovering the repo every session  

Tickets and Slack don't hold this. Agent-only RAG optimizes the model, not the team's shared model of the product. Pure "capture everything the agent said" tools help with *why*, but don't by themselves enforce **human gates**, **ownership**, or **operating constraints**.

---

## Principles

1. **Repo is source of truth** — `.map/` (and related conventions) live in the product repo so Claude Code, Codex, Grok, Cursor, and custom harnesses all drink from the same well.  
2. **CLI-first locally** — thin `map` CLI for packs, doctor, ownership; not MCP-first, not a Mac app.  
3. **Web for humans** — eng map + calm suite/product dashboard (verify/control).  
4. **Agents propose; humans decide the important stuff** — see Decision policy.  
5. **Document all decisions** — importance changes the *gate*, not whether we record.  
6. **Speed where safe** — whiteboard / confirm pressure only on critical + owned paths; experimental areas stay light.  
7. **Never store secrets in the cloud map** — readiness and caps only; enforcement on the machine.

---

## Cold start & distribution

- **Cold start:** Hand-authored `.map/` is **acceptable for now**. We seed it manually during project setup rather than requiring full auto-extraction.
- **Distribution channel:** **Software agency** model — agencies install and maintain the map for their clients. This is the primary go-to-market motion.

---

## Core capability loop

### 1. Cheap, fast agent context
Agents pull a small, high-signal slice (`map pack`) — features, decisions, regions, allowed tools — instead of re-exploring the whole codebase. Goal: fewer tokens, faster tasks, on-pattern output.

### 2. Structure that agents can extend (nice-to-have / future)
Lint / conventions that keep the codebase predictable (boundaries, patterns, "do it this way") so agents extend it more reliably. **Status: nice-to-have for future validation** (e.g. on Bloc): not a near-term bet. If we validate it later (e.g. on Bloc by measuring token use, rework rate, success on similar tasks with vs without rules), we may promote it.

### 3. Features from the app → owner confirm
Infer candidate features/capabilities from the running product / code structure. Surface them on the map. **Owners confirm** what is real. Humans stay the authority on "what we are building."

---

## Decision policy (non-negotiable)

| Rule | Detail |
|---|---|
| Agents do not take important decisions alone | They may implement, propose options, and draft rationale. |
| Classifier flags importance | e.g. architecture, money, auth, data, irreversibility, security, cross-team contracts. |
| Humans decide key calls | Owner (or designated role) stamps chosen / rejected. |
| Document **all** decisions | Including "unimportant" ones — full paper trail. Importance only changes whether work **blocks** for human confirm. |

**Flow:** detect decision → classify importance → if important: queue for human (block merge / ship of that call) → record decision in the map either way.

This pairs with criticality on features: brakes where it matters, speed where it doesn't — always with a trail.

### Importance classifier (core capability, needs design work)

**How importance scoring works:**

1. Agents surface candidate decisions during development
2. A cheap built-in classifier called **"jev"** scores importance **0–1**
3. User sets a **threshold**: above → human must decide; below → agent may decide autonomously
4. All decisions are documented regardless of score

**Status:** This is important product work still requiring design. The classifier exists conceptually but needs concrete implementation and UX for threshold-setting.

---

## Still in the wedge

| Capability | Why |
|---|---|
| **Ownership** | Who owns which feature/surface/region; bus factor; review routing |
| **Criticality + coverage** | Whiteboard / explain pressure only on critical + owned |
| **Tooling + caps** | Declared CLIs/skills; role gates (`db:write`, etc.); env catalog (names only, never values) |
| **Change pulse** | What moved this week (PRs/CI) projected onto the map |
| **Suite dashboard** | Calm verify view for non-eng: features, surfaces, owners, blind spots, health |
| **Harness-agnostic SoT** | No forced IDE; GitHub + `.map/` + CLI |

---

## Later / optional (inspired by Backthread, not day-1)

- Agent session capture of "why" (with local redaction; merge-gated)  
- `map how "…"` — cited Q&A over the decision log  
- Structural extractor to *suggest* regions (AST), not replace confirmed features  
- Grep-time local inject of a tiny pack slice (two-tier: free local vs deep hosted)

**Do not become:** "session transcript product only." Capture is an add-on to features + ownership + caps + human gates.

---

## Product Surfaces (User-Facing)

| Surface | Audience | Job |
|---|---|---|
| `.map/` in product repo | Everyone / every agent | Durable map + decisions |
| `map` CLI | Devs + agents | `pack` (primary at project setup), `whoowns`, later `how` / sync; `doctor` demoted |
| Web — eng mode | Engineers | Visual map, confirm features/decisions |
| Web — product / suite | Product + leadership | Verify operation; no tooling guts |

**Note:** "Surfaces" in this section refers to AppMap's user-facing interfaces. In the product lens of the map itself, "Surface" means a neighborhood or product area (e.g. Intake, Task management, Documents).

---

## CLI stance

- **\`map pack\`** should run at **project setup** — this is the primary local entry point for getting agent context.
- **\`map doctor\`** is **demoted**: AppMap provides tooling, but does not push how people should work. Doctor may be suggested later as a third-party readiness tool, not a core product push.

---

## Dogfood

| Product | Repo | Status |
|---|---|---|
| **Deferred** (primary examples) | https://github.com/deferredinc/deferred | Reference product for surfaces (Intake, Task management, Documents, Identification, Marketplace, Admin, Referral portal) |
| **Bloc** | https://github.com/atralice/gb | Secondary dogfood |
| **AppMap itself** | https://github.com/atralice/appmap | Spec + CLI |

**Dogfood people:** Antonio + friend **Esteban** (also vibecoding) for multi-person dogfood beyond solo work.

---

## Near-term roadmap (Antonio's priorities)

1. **While building AppMap itself:** Bootstrap features + product management of AppMap so the team dogfoods the product surface on AppMap itself.
2. **Build the engineer part of the app:** Use it on **Bloc** and **Deferred** for real product examples.

**Note on ordering:** PRODUCT dogfood comes first (AppMap managing AppMap's product), then engineering use on real products. This reflects that we need product management tooling before pure code navigation.

---

## Success signals (early)

- Agent task using `map pack` uses fewer tokens / less rediscovery than cold explore  
- Important decisions show up as documented + human-confirmed before they solidify in prod  
- Owners can confirm inferred features without wiki busywork  
- Suite view answers "what's critical and who's on the hook?" without an eng tour  
- Three lenses (product, implementation, control) feel distinct and useful
- Lint-for-agents experiment shows a measurable win — or we drop it  
- Token-point estimates correlate with actual agent spend well enough to prioritize (or we drop it)  

---

## Hypothesis: token-pointing tickets (nice-to-have / future)

**Idea:** Estimate work in **predicted token consumption** (and $), not story points / hours. Use that to prioritize, batch, and cut agent spend.

| Input signals (examples) | Output |
|---|---|
| Map region(s) touched, feature criticality | Complexity / blast radius |
| Pack size if `map pack` for that area | Baseline context tokens |
| Similar past tasks' actual token use | Calibrated prediction |
| Lint/structure score of the region | "Agent-friendliness" discount or premium |
| Decision queue (important gates) | Human wait ≠ tokens, but blocks cost burn |

**Uses:** pick low-token / high-value work first; flag "this ticket will burn 10×"; show suite dashboard spend by region; prove that better packs + lint *reduce* predicted and actual tokens.

**Status:** hypothesis — validate with logged agent runs on Bloc before building a predictor.

---

## Competitive clarity

### What is Backthread?

**Backthread** (backthread.dev) is an adaptive learning and knowledge-coverage layer for agent-built codebases.

**What it does:**
- Captures *why* from AI coding sessions — trade-offs, rejected options, assumptions
- Builds a living system map with knowledge coverage (inferred vs explained)
- Teaches that knowledge back in-agent and on a hosted UI
- Job: restore shared architectural understanding as agents ship

**Surfaces:**
- Hosted map with time travel
- Decision/trade-off/rejection views
- Who-worked-where coverage tracking
- CLI (`npx backthread`, `how`, etc.)
- Agent hooks/MCP
- Local redaction (OSS)

**Pricing:** ~$25/seat/month (1 repo included), +$10/extra repo; short trial from first build

**What Backthread is NOT (publicly):**
- Line-diff code review tool
- Process/ticket operating system
- Does not hard-gate agent decisions on importance

### Positioning vs Backthread

**Backthread keeps the team understanding what agents built. AppMap keeps the team running the product while agents build — map in git, mission control, human brakes on consequential calls.**

### AppMap differentiators vs Backthread

| Dimension | AppMap | Backthread |
|---|---|---|
| **Source of truth** | Repo `.map/` (versioned, in git) | Hosted (captured from sessions) |
| **Primary job** | Mission control — see/control operations | Learning-first — understand what was built |
| **Decision gates** | Hard importance gates (jev classifier + threshold) | Capture/teach; no public hard gates |
| **Ownership model** | Ownership + criticality as policy | Who-touched + coverage % |
| **Distribution** | Agency channel (agencies install/maintain) | SaaS per-seat |
| **Agent context** | `map pack` at project setup | Session capture + teach-back |
| **CLI stance** | Pack-first, doctor demoted | `how` queries, session hooks |
| **Dashboard** | Suite/product verify (non-eng leadership) | Eng-focused map + time travel |

---

## Explicit non-goals (for now)

- Replacing Linear/Jira as the tracker of record  
- Forcing a single coding agent or IDE  
- Agents autonomously owning architecture / money / auth decisions  
- Storing raw secrets in AppMap or the dashboard  
- Full whiteboard enforcement on every line of experimental code  

---

## Dogfooding "document product talks"

**Meta observation:** This strategy conversation itself (2026-09-20 with Antonio) demonstrates a key challenge that AppMap should solve — product decisions from vibecoding talks must be recorded into durable map/docs.

**Product capability to build:** Capturing strategy and product discussions into the map should be a first-class AppMap capability. We should dogfood this on AppMap itself.

**Seed example:** Consider adding a `.map/decisions/` entry or product strategy log that captures talks like this one as structured decisions.

---

## Agent awareness + skill (product requirement)

**Requirement for dogfood:** Agents must know they are working with AppMap. Near-term shape:

1. **Repo setup cue:** `AGENTS.md` or equivalent convention that signals AppMap presence
2. **Harness skill:** Teaches agents how to:
   - Use `map pack` for context
   - Surface decisions for classification
   - Respect human-gate behavior when jev scores above threshold

**Status:** Required for dogfood on Bloc and AppMap itself. Not built yet; document-first.

---

## Ideas inbox (not committed roadmap)

Product ideas captured from 2026-09-20 follow-up with Antonio. These are **open ideas**, not locked roadmap.

### 1. KPI: agent vs human decisions, weighted by importance

**Idea:** Track how many decisions agents make vs humans, but weight by importance (jev 0–1 score), not raw counts.

**Why:** Raw decision counts mislead — 100 trivial agent decisions ≠ 1 critical human decision. Importance-weighted metric shows actual autonomy vs control.

**Candidate use:** North-star metric for decision gate; dogfood metric to tune threshold.

**Status:** Idea / not committed.

### 2. Ideas/suggestions inbox in AppMap itself

**Idea:** AppMap should have a first-class surface for parking product ideas and suggestions.

**Why:** This conversation itself demonstrates the need — product ideas come up in strategy talks, agent runs, dogfooding, and need a place to land before being promoted to roadmap.

**Candidate shape:** Lightweight capture (title, source, date); triage decision (keep/promote/reject); link to decisions when promoted.

**Status:** Idea / not committed. Also see `docs/IDEAS.md` for flat-file version.

---

## Related docs

- [`MAP_SPEC.md`](./MAP_SPEC.md) — tight product spec for `.map/` implementation (architect handoff)
- [`SPEC.md`](../SPEC.md) — technical / MVP milestones  
- [`IDEAS.md`](./IDEAS.md) — ideas inbox (not committed roadmap)
- Research briefs from product discovery (human context layer landscape)

---

## One-line stack

**Infer → classify → human-confirm (when important) → document always → pack cheap → constrain with lint/caps → verify on the dashboard.**
