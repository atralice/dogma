# AppMap — Product Brief

> **Note:** [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md) is now the current consolidated product specification and supersedes this file where they disagree.

**Date:** 2026-09-20  
**Status:** Working product thesis (dogfood: Bloc first; Deferred later)  
**Repo:** https://github.com/atralice/appmap  

---

## One-liner

**The map lives in the repo. Agents get cheap context. Humans own important decisions. Everything is documented.**

Pitch: enhanced developers that leadership can oversee — without locking the team into one harness or letting agents silently make consequential calls.

---

## Problem

Coding agents ship faster than human understanding. Teams lose:

- what the product is for and which features exist  
- why choices were made  
- who owns what  
- which tools an agent may use  
- rising token cost from rediscovering the repo every session  

Tickets and Slack don’t hold this. Agent-only RAG optimizes the model, not the team’s shared model of the product. Pure “capture everything the agent said” tools help with *why*, but don’t by themselves enforce **human gates**, **ownership**, or **operating constraints**.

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

## Core capability loop

### 1. Cheap, fast agent context
Agents pull a small, high-signal slice (`map pack`) — features, decisions, zones, allowed tools — instead of re-exploring the whole codebase. Goal: fewer tokens, faster tasks, on-pattern output.

### 2. Structure that agents can extend (hypothesis)
Lint / conventions that keep the codebase predictable (boundaries, patterns, “do it this way”) so agents extend it more reliably. **This is a hypothesis to validate** (e.g. on Bloc): measure token use, rework rate, and success on similar tasks with vs without the rules — before betting the product on a rules engine.

### 3. Features from the app → owner confirm
Infer candidate flows/capabilities from the running product / code structure. Surface them on the map. **Owners confirm** what is real. Humans stay the authority on “what we are building.”

---

## Decision policy (non-negotiable)

| Rule | Detail |
|---|---|
| Agents do not take important decisions alone | They may implement, propose options, and draft rationale. |
| Classifier flags importance | e.g. architecture, money, auth, data, irreversibility, security, cross-team contracts. |
| Humans decide key calls | Owner (or designated role) stamps chosen / rejected. |
| Document **all** decisions | Including “unimportant” ones — full paper trail. Importance only changes whether work **blocks** for human confirm. |

**Flow:** detect decision → classify importance → if important: queue for human (block merge / ship of that call) → record decision in the map either way.

This pairs with criticality on features: brakes where it matters, speed where it doesn’t — always with a trail.

---

## Still in the wedge

| Capability | Why |
|---|---|
| **Ownership** | Who owns which feature/zone; bus factor; review routing |
| **Criticality + coverage** | Whiteboard / explain pressure only on critical + owned |
| **Tooling + caps** | Declared CLIs/skills; role gates (`db:write`, etc.); `map doctor` |
| **Change pulse** | What moved this week (PRs/CI) projected onto the map |
| **Suite dashboard** | Calm verify view for non-eng: features, owners, blind spots, health |
| **Harness-agnostic SoT** | No forced IDE; GitHub + `.map/` + CLI |

---

## Later / optional (inspired by Backthread, not day-1)

- Agent session capture of “why” (with local redaction; merge-gated)  
- `map how "…"` — cited Q&A over the decision log  
- Structural extractor to *suggest zones (AST), not replace confirmed features  
- Grep-time local inject of a tiny pack slice (two-tier: free local vs deep hosted)

**Do not become:** “session transcript product only.” Capture is an add-on to flows + ownership + caps + human gates.

---

## Surfaces

| Surface | Audience | Job |
|---|---|---|
| `.map/` in product repo | Everyone / every agent | Durable map + decisions |
| `map` CLI | Devs + agents | `doctor`, `pack`, `whoowns`, later `how` / sync |
| Web — eng mode | Engineers | Visual map, confirm features/decisions |
| Web — product / suite | Product + leadership | Verify operation; no tooling guts |

---

## Dogfood

| Product | Repo | Status |
|---|---|---|
| **Bloc** (first) | https://github.com/atralice/gb | `.map/` seed PR; primary dogfood |
| **Deferred** | https://github.com/deferredinc/deferred | Later — user not ready to modify yet |
| **AppMap itself** | https://github.com/atralice/appmap | Spec + CLI |

---

## Success signals (early)

- Agent task using `map pack` uses fewer tokens / less rediscovery than cold explore  
- Important decisions show up as documented + human-confirmed before they solidify in prod  
- Owners can confirm inferred features without wiki busywork  
- Suite view answers “what’s critical and who’s on the hook?” without an eng tour  
- Lint-for-agents experiment shows a measurable win — or we drop it  
- Token-point estimates correlate with actual agent spend well enough to prioritize (or we drop it)  

---

## Hypothesis: token-pointing tickets

**Idea:** Estimate work in **predicted token consumption** (and $), not story points / hours. Use that to prioritize, batch, and cut agent spend.

| Input signals (examples) | Output |
|---|---|
| Map zone(s) touched, flow criticality | Complexity / blast radius |
| Pack size if `map pack` for that area | Baseline context tokens |
| Similar past tasks’ actual token use | Calibrated prediction |
| Lint/structure score of the zone | “Agent-friendliness” discount or premium |
| Decision queue (important gates) | Human wait ≠ tokens, but blocks cost burn |

**Uses:** pick low-token / high-value work first; flag “this ticket will burn 10×”; show suite dashboard spend by zone; prove that better packs + lint *reduce* predicted and actual tokens.

**Status:** hypothesis — validate with logged agent runs on Bloc before building a predictor.

---

## Explicit non-goals (for now)

- Replacing Linear/Jira as the tracker of record  
- Forcing a single coding agent or IDE  
- Agents autonomously owning architecture / money / auth decisions  
- Storing raw secrets in AppMap or the dashboard  
- Full whiteboard enforcement on every line of experimental code  

---

## Related docs

- [`SPEC.md`](../SPEC.md) — technical / MVP milestones  
- Research briefs from product discovery (human context layer landscape)

---

## One-line stack

**Infer → classify → human-confirm (when important) → document always → pack cheap → constrain with lint/caps → verify on the dashboard.**
