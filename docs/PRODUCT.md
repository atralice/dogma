# AppMap — Product Brief

**Date:** 2026-09-20  
**Status:** Working product thesis (dogfood: Bloc first; Deferred later)  
**Repo:** https://github.com/atralice/appmap  

---

## One-liner

**The map lives in the repo. Agents get cheap context. Humans own important decisions. Everything is documented.**

Primary pitch: **Mission control for your app** — agents move so fast you need a place to see and control the operation.

Desired side effects (not the headline): lower token cost, more human control.

Note: Features are intentionally tangled; we don't force a single-wedge cut of the product.

---

## Problem

Coding agents ship faster than human understanding. Teams lose:

- what the product is for and which flows exist  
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

## Cold start & distribution

- **Cold start:** Hand-authored `.map/` is **acceptable for now**. We seed it manually during project setup rather than requiring full auto-extraction.
- **Distribution channel:** **Software agency** model — agencies install and maintain the map for their clients. This is the primary go-to-market motion.

---

## Core capability loop

### 1. Cheap, fast agent context
Agents pull a small, high-signal slice (`map pack`) — flows, decisions, regions, allowed tools — instead of re-exploring the whole codebase. Goal: fewer tokens, faster tasks, on-pattern output.

### 2. Structure that agents can extend (nice-to-have / future)
Lint / conventions that keep the codebase predictable (boundaries, patterns, “do it this way”) so agents extend it more reliably. **Status: nice-to-have for future validation** (e.g. on Bloc): not a near-term bet. If we validate it later (e.g. on Bloc by measuring token use, rework rate, success on similar tasks with vs without rules), we may promote it.

### 3. Flows from the app → owner confirm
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

This pairs with criticality on flows: brakes where it matters, speed where it doesn’t — always with a trail.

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
| **Ownership** | Who owns which flow/region; bus factor; review routing |
| **Criticality + coverage** | Whiteboard / explain pressure only on critical + owned |
| **Tooling + caps** | Declared CLIs/skills; role gates (`db:write`, etc.); `map doctor` |
| **Change pulse** | What moved this week (PRs/CI) projected onto the map |
| **Suite dashboard** | Calm verify view for non-eng: flows, owners, blind spots, health |
| **Harness-agnostic SoT** | No forced IDE; GitHub + `.map/` + CLI |

---

## Later / optional (inspired by Backthread, not day-1)

- Agent session capture of “why” (with local redaction; merge-gated)  
- `map how "…"` — cited Q&A over the decision log  
- Structural extractor to *suggest* regions (AST), not replace confirmed flows  
- Grep-time local inject of a tiny pack slice (two-tier: free local vs deep hosted)

**Do not become:** “session transcript product only.” Capture is an add-on to flows + ownership + caps + human gates.

---

## Surfaces

| Surface | Audience | Job |
|---|---|---|
| `.map/` in product repo | Everyone / every agent | Durable map + decisions |
| `map` CLI | Devs + agents | `pack` (primary at project setup), `whoowns`, later `how` / sync; `doctor` demoted |
| Web — eng mode | Engineers | Visual map, confirm flows/decisions |
| Web — product / suite | Product + leadership | Verify operation; no tooling guts |

---

## CLI stance

- **\`map pack\`** should run at **project setup** — this is the primary local entry point for getting agent context.
- **\`map doctor\`** is **demoted**: AppMap provides tooling, but does not push how people should work. Doctor may be suggested later as a third-party readiness tool, not a core product push.

---

## Dogfood

| Product | Repo | Status |
|---|---|---|
| **Bloc** (first) | https://github.com/atralice/gb | `.map/` seed PR; primary dogfood |
| **Deferred** | https://github.com/deferredinc/deferred | Later — user not ready to modify yet |
| **AppMap itself** | https://github.com/atralice/appmap | Spec + CLI |

**Dogfood people:** Antonio + friend **Esteban** (also vibecoding) for multi-person dogfood beyond solo Bloc.

---

## Near-term roadmap (Antonio's priorities)

1. **While building AppMap itself:** Bootstrap flows + product management of AppMap so the team dogfoods the product surface on AppMap itself.
2. **Build the engineer part of the app:** Use it on **Bloc** (\`atralice/gb\`), which already has code.

**Note on ordering:** PRODUCT dogfood comes first (AppMap managing AppMap's product), then engineering use on Bloc. This reflects that we need product management tooling before pure code navigation.

---

## Success signals (early)

- Agent task using `map pack` uses fewer tokens / less rediscovery than cold explore  
- Important decisions show up as documented + human-confirmed before they solidify in prod  
- Owners can confirm inferred flows without wiki busywork  
- Suite view answers “what’s critical and who’s on the hook?” without an eng tour  
- Lint-for-agents experiment shows a measurable win — or we drop it  
- Token-point estimates correlate with actual agent spend well enough to prioritize (or we drop it)  

---

## Hypothesis: token-pointing tickets (nice-to-have / future)

**Idea:** Estimate work in **predicted token consumption** (and $), not story points / hours. Use that to prioritize, batch, and cut agent spend.

| Input signals (examples) | Output |
|---|---|
| Map region(s) touched, flow criticality | Complexity / blast radius |
| Pack size if `map pack` for that area | Baseline context tokens |
| Similar past tasks’ actual token use | Calibrated prediction |
| Lint/structure score of the region | “Agent-friendliness” discount or premium |
| Decision queue (important gates) | Human wait ≠ tokens, but blocks cost burn |

**Uses:** pick low-token / high-value work first; flag “this ticket will burn 10×”; show suite dashboard spend by region; prove that better packs + lint *reduce* predicted and actual tokens.

**Status:** hypothesis — validate with logged agent runs on Bloc before building a predictor.

---

## Competitive clarity

### What is Backthread?

**TODO:** Fill from existing research notes in-repo or external research.

### AppMap differentiators vs Backthread

| What AppMap puts on the table | Notes |
|---|---|
| Repo-centric SoT (`.map/` in git) | Versioned, harness-agnostic, everyone sees same map |
| Mission control / suite dashboard | See and control agent operations; leadership verify |
| Human gates + importance threshold | Classifier scores decisions; threshold determines autonomy |
| Ownership + criticality first-class | Who owns what; whiteboard pressure only where it matters |
| Harness-agnostic CLI packs | Works with Claude Code, Codex, Cursor, custom — not locked to one IDE |
| Agency distribution model | Agencies install/maintain map for clients |
| Tooling + caps declarations | Local enforcement of capabilities, not cloud-stored secrets |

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

**Product flow to build:** Capturing strategy and product discussions into the map should be a first-class AppMap capability. We should dogfood this on AppMap itself.

**Seed example:** Consider adding a `.map/decisions/` entry or product strategy log that captures talks like this one as structured decisions.

---

## Related docs

- [`SPEC.md`](../SPEC.md) — technical / MVP milestones  
- Research briefs from product discovery (human context layer landscape)

---

## One-line stack

**Infer → classify → human-confirm (when important) → document always → pack cheap → constrain with lint/caps → verify on the dashboard.**
