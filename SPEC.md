# AppMap — Product & Technical Spec (v0.1)

**Date:** 2026-09-18  
**Owner:** Antonio Tralice  
**Status:** Draft for dogfood on Bloc first; Deferred later  
**Deploy target:** Railway (web) · GitHub (SoT + App) · thin CLI (local)

---

## 1. One-liner

**The map lives in the repo. Any agent harness uses it. Developers keep it honest. Suits verify the operation from a dashboard.**

Primary pitch: **Mission control for your app** — agents move so fast you need a place to see and control the operation.

---

## 2. Problem

Coding agents ship faster than human understanding. Teams lose:

- what the product is for and which flows exist  
- why decisions were made  
- who owns what (and who’s blind on critical paths)  
- which local tools/creds an agent can actually use  
- rising token cost from rediscovering context every session  

Tickets and Slack don’t hold this. Agent-only RAG optimizes the model, not the team.

---

## 3. Goals / non-goals

### Goals (v0)
1. **Repo-centric map** — flows, decisions, ownership, criticality live as versioned data in git (plus derived views from GitHub).  
2. **Harness-agnostic** — Claude Code, Codex, Grok, Cursor, custom: all consume the same map via files + CLI.  
3. **Web AppMap** — eng map UI + calmer non-tech dashboard (control/verify).  
4. **Thin CLI** — `map pack` (primary at project setup), `sync|next|whoowns` for local operations. `map doctor` demoted. **Not MCP-first.**  
5. **Importance-weighted understanding** — coverage / whiteboard pressure only on `critical` + `owned` regions.  
6. **Dogfood** — Bloc first (solo side project); Deferred later (team).
7. **Agent awareness** — Agents must know they're working with AppMap via repo cue (`AGENTS.md` or equivalent) + harness skill that teaches `map pack`, decision surfacing, and human-gate behavior.

### Non-goals (v0)
- Replacing Linear/Jira as the tracker of record  
- Replacing Sourcegraph / Augment as full code search  
- Full Mac/Electron app  
- MCP as primary integration  
- Storing secrets in AppMap or the web app  
- Enforcing whiteboard coverage on experimental code  
- Multi-tenant SaaS polish (billing, orgs UI) beyond single-team dogfood  

---

## 4. Users & jobs

| Persona | Job | Surface |
|---|---|---|
| Eng / technical founder | Navigate map, confirm decisions, get agent packs, see gaps | Web (eng mode) + CLI |
| Any coding agent | What’s next, which skill/tool, flow+decision slice, patterns | Repo files + CLI stdout |
| Product | Flows, ownership, decisions, status — no DB/MCP guts | Web (product mode) |
| Leadership / “suits” | Verify operation: owners, critical blind spots, what’s shipping | Web (dashboard mode) |

Primary buyer/user day 1: **eng lead / staff eng / technical founder**.  
Product & leadership are day-1 consumers of the calm view, not authors of architecture.

---

## 5. Product shape (locked)

```
┌──────────────────────────────────────────────┐
│  GitHub / repo  =  source of truth           │
│  map data · skills · AGENTS.md · PRs/issues  │
└───────────────┬──────────────────────────────┘
                │
     ┌──────────┴──────────┐
     ▼                     ▼
┌─────────┐         ┌─────────────┐
│ Web UI  │         │ Thin CLI    │
│ eng map │         │ local only  │
│ product │         │ doctor/pack │
│ dash    │         └─────────────┘
└─────────┘
     ▲
     │ sync derived + auth
┌────┴────┐
│ Railway │  AppMap API + web
└─────────┘
```

- **Work center:** repo + whatever harness the dev already uses.  
- **AppMap:** lens + sync + verify — not a forced IDE.  
- **CLI > MCP** for local. MCP may wrap CLI later if needed.

---

## 6. Domain model (v0)

### 6.1 Map objects (in repo)

Suggested layout (convention; exact paths TBD):

```
.map/
  appmap.yaml          # workspace meta, GitHub link, modes
  flows/               # capability / user journeys
  decisions/           # ADRs tied to flows
  regions/             # eng regions (services, packages, 3p)
  ownership.yaml       # person/team → region/flow
  criticality.yaml     # critical | owned | experimental
  tooling/             # declared inventory (not secrets)
    skills.md          # or index to .agents/skills
    clis.yaml
    caps.yaml          # capability → roles
```

| Object | Fields (min) |
|---|---|
| **Flow** | id, title, what/why, steps, links→regions, criticality, owners |
| **Decision** | id, flow_id, chosen, rejected, assumption?, status (confirmed\|inferred), evidence (PR/commit) |
| **Region** | id, kind (service\|db\|3p\|package), paths[], deps[] |
| **Ownership** | subject (flow\|region), owners[], backup? |
| **Criticality** | subject, level: `critical` \| `standard` \| `experimental` |
| **Coverage** | person × subject: touched (derived) vs explained (explicit) — explained only required if critical+owned |
| **Tooling decl** | name, kind (cli\|skill\|script), requires_caps[], install_hint |
| **Caps** | e.g. `db:write`, `aws:readonly`, `preview:deploy` → roles |

### 6.2 Derived from GitHub (not hand-authored)
- Open PRs, previews, CI status  
- Touched coverage (commits/reviews per path → region)  
- “What to pick up next” (issues/PRs labeled or mapped to flows)  
- Change pulse (files changed this week → regions/flows)

### 6.3 Local-only (CLI, never uploaded as secrets)
- CLI/MCP install presence  
- Auth readiness (`gh auth`, sentry login, env vars *present* yes/no)  
- Effective caps for current user role  

---

## 7. Surfaces

### 7.1 Web — Eng mode
Visual map: flows ↔ regions, decisions on selection, ownership badges, criticality, change pulse, links to PRs/Sentry (read-only deep links). Toggle to product/dashboard.

### 7.2 Web — Product / dashboard mode
Flows, owners, decisions, health summaries, critical blind spots. **No** tooling guts, no raw paths required. Mission control for verify.

### 7.3 CLI (thin)

| Command | Behavior |
|---|---|
| `map sync` | Pull/push map meta; refresh GitHub-derived cache |
| `map next` | Suggest next work items projected on map |
| `map pack <flow\|region>` | Emit token-budgeted context pack (flow, decisions, paths, allowed tools) |
| `map doctor` | Local readiness + gaps vs declared tooling |
| `map whoowns [subject]` | Ownership + coverage for subject |
| `map explain <subject>` | Record “explained” coverage for current user (critical paths) |

Exit codes non-zero when required caps missing for a pack that needs them.

---

## 8. Permissions & secrets

- Roles: at least `product` \| `junior` \| `senior` (extensible).  
- Caps declared in repo; **enforced by CLI** on the machine.  
- Web may *display* policy; it does not execute privileged tools.  
- **Never** store raw secrets in git, AppMap DB, or dashboard. Only readiness booleans and setup pointers.

---

## 9. Technical architecture (v0 dogfood)

| Layer | Choice (proposed) | Notes |
|---|---|---|
| Web + API | TypeScript / Next.js (or similar) on **Railway** | Matches Deferred familiarity |
| DB | Postgres on Railway | Users, GitHub install, derived caches, explained coverage |
| Auth | GitHub OAuth | Team = GitHub users with repo access |
| GitHub | GitHub App or OAuth + webhooks | Repos, PRs, checks, file tree for `.map/` |
| Map files | In each dogfood repo under `.map/` | SoT; API indexes them |
| CLI | Node or Go single binary | Reads `.map/`, talks to API optionally, runs doctor locally |
| Hosting | Railway project `appmap` | Web service + Postgres |

### Sync model
1. GitHub webhook / poll → index `.map/**` + PR/issue signals.  
2. CLI `map sync` refreshes local cache + optional push of explained coverage.  
3. Dashboard reads API (never needs local CLI).

---

## 10. MVP scope (ship order)

### Milestone A — Spec + skeleton
- This spec agreed  
- Empty GitHub repo + Railway project  
- `.map/` schema + example from one Deferred flow (e.g. Checkout or Disbursements)

### Milestone B — CLI dogfood
- `map doctor`, `map pack`, `map whoowns` reading local `.map/` only (no web required)

### Milestone C — GitHub connect + web read
- OAuth, select repo, render flows/regions/ownership  
- Product mode strip-down of same data  
- `map next` using issues/PRs

### Milestone D — Coverage + caps
- Explained vs touched on critical+owned  
- Role caps in `map pack` / `map doctor`  
- Dashboard “blind spots” widget  

### Out of MVP
Sentry live panels, full architecture auto-layout ML, MCP wrapper, billing.

---

## 11. Success metrics (dogfood)

- Time for a teammate to answer “what does X do and why?” from the map < 2 min on a critical flow  
- Agent run using `map pack` uses fewer tokens than cold explore (spot check)  
- Critical flows have an owner + at least one “explained” human  
- Product can use dashboard without asking eng for a tour  
- CLI works the same under Claude Code and Codex on Deferred  

---

## 12. Risks

| Risk | Mitigation |
|---|---|
| Stale map | Derive pulse from git; flag inferred decisions |
| Another wiki | Prefer short structured YAML; confirm UX over prose |
| Setup friction | CLI doctor + one GitHub connect path |
| Too technical for business | Strict product/dashboard mode |
| SoT conflict with Backstage/Notion | v0: `.map/` wins for AppMap; link out only |
| Surveillance optics | No keystroke capture; coverage is opt-in explain |

---

## 13. Open decisions → Locked 2026-09-20

1. ~~Name / GitHub home~~ → **AppMap** at https://github.com/atralice/appmap  
2. ~~Railway~~ → project `appmap` created  
3. ~~Dogfood repos~~ → **Bloc first** (https://github.com/atralice/gb); Deferred later
4. ~~CLI priority~~ → **`map pack` at project setup**; `map doctor` demoted
5. ~~Cold start~~ → Hand-authored `.map/` acceptable
6. ~~Distribution~~ → **Software agency** channel
7. ~~Importance classifier~~ → **"jev"** (0–1 scoring + user threshold); needs design work
8. ~~Dogfood people~~ → Antonio + Esteban (multi-person beyond solo Bloc)
9. ~~Token-pointing & lint-for-agents~~ → Nice-to-have / future (not near-term bets)

**Still open:**
- Stack details (defaulting Next.js + Postgres on Railway)
- Auth details (GitHub OAuth only for v0?)
- First flow to model for Bloc
- Role mapping

---

## 14. What we need to start building

| Need | Status |
|---|---|
| Product decisions locked (this doc §§3–8) | Mostly locked; §13 open |
| GitHub connector | Ready (`user-Github`) |
| Railway connector | Ready (`user-Railway`) |
| New GitHub repo for AppMap | Done — https://github.com/atralice/appmap |
| Railway project | Done — `appmap` (id `649e55c8-b7fd-4c7c-a8c8-bd4e17e3e5e5`) |
| Access to Deferred + Bloc repos | Confirm URLs + AppMap GitHub App install later |
| Design reference | Existing HTML mock in `/workspace/software-map-ui/` |

---

## 15. References

- Research briefs (local workspace during research)  
- Closest market neighbor: Backthread (validation, not clone)  
- Inspiration: Mitchell Hashimoto “whiteboard defense” (critical paths only)
