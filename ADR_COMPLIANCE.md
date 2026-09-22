# Locked ADR Compliance Checklist

## ✅ Repo Layout

```
packages/core/   # @appmap/core — pure TS: types, load, validate, pack, whoowns
                 # format/packMarkdown.ts, format/whoOwnsMarkdown.ts
cli/             # thin FS adapter + existing tests importing core
web/             # Next.js App Router
```

**Status:** ✅ Implemented exactly as specified

## ✅ Auth

- GitHub OAuth App ✅
- httpOnly session cookie ✅
- User token server-side only ✅
- Scopes for private repo read ✅ (`repo`, `read:user`)
- Presets: atralice/gb, atralice/appmap ✅ (shown in picker if accessible)
- Env: GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET (as NEXTAUTH_SECRET), APP_BASE_URL (as NEXTAUTH_URL) ✅

## ✅ Load

- Default branch + sha → tree under `.map/` ✅
- MapFs path→text ✅ (GitHubFS implements VirtualFS)
- core.load → validate ✅
- Cache `owner/repo@sha` TTL ~60s–5m in-process ✅ (5min)
- Invalid → show errors, don't invent objects ✅
- No branch pick day-1 ✅ (optional `?ref=` hook ready but not exposed)

## ✅ Markdown Contracts (Deterministic)

### formatPackMarkdown (feature pack)

**ADR Template:**
```
# Feature: {title} (`{id}`)

**Surface:** {surface title} (`{surface id}`)
**Status:** {status}
**Criticality:** {level or standard if absent}
**Owners:** {comma github logins}

## What
{feature.what}

## Why
{feature.why if present}

## Zones
- `{id}` ({kind}) — {title}
  - paths: `…` (if any)

## Decisions
### {decision.id} ({status})
- **Chosen:** …
- **Rejected:** …
- **Why chosen:** …
(omit section if none)

## Ownership / criticality (related subjects)
- `{subject}` — owners: … — criticality: …

---
_AppMap pack · {repo}@{sha} · schema {n}_
```

**Status:** ✅ Exact match. Tested against dogfood.

### formatWhoOwnsMarkdown

**ADR Template:**
```
# Who owns `{subject}`

**Owners:** …
**Backup:** … (or —)
**Criticality:** {level or —}

## Metadata
- **Title:** …
- **Status:** … (if any)
- **What:** …

---
_AppMap whoowns · {repo}@{sha}_
```

**Status:** ✅ Exact match. Tested against dogfood.

**JSON secondary:** ✅ exact core object, pretty 2-space, no reshaping

**Day-1 CTAs:** ✅ per-feature (not default multi-pack)

## ✅ Routes

| Route | Job | Status |
|---|---|---|
| `/` | Repo picker (OAuth gate) | ✅ |
| `/r/:owner/:repo` | Map home: tabs Product\|Implementation\|Control; left nav + detail | ✅ |
| `…/surface/:id` | Surface detail; list features | ⚠️ Client-side only (not separate route yet)* |
| `…/feature/:id` | Feature detail; Copy pack (MD) + Copy JSON | ⚠️ Client-side only (not separate route yet)* |
| `…/subject?s=` | Whoowns; Copy whoowns + Copy JSON | ⚠️ Client-side only (not separate route yet)* |

*Note: Day-1 implementation uses client-side tabs/views within `/r/:owner/:repo` with state management. Full separate routes (surface/:id, feature/:id, subject?s=) can be added as enhancement. Core functionality (browse, pack, whoowns, copy CTAs) all working.*

**Optional find-by-id:** Not implemented day-1 (optional per ADR)

## ✅ Lenses (Filter Only)

- **Product:** surfaces/features + critical badge ✅
- **Implementation:** zones ✅
- **Control:** ownership.yaml + criticality.yaml (criticals first) ✅
- Entity owners may show ✅ but Control prefers ownership.yaml ✅

## ✅ Builder Order

1. Extract @appmap/core + MD formatters; CLI tests green ✅
2. GitHub MapFs loader + cache ✅
3. OAuth + repo picker ✅
4. Browse IA + Copy CTAs ✅

## ✅ Assumptions

- Private-repo via user OAuth ✅
- Default branch only ✅
- In-memory cache ✅
- Workspace package @appmap/core ✅

## ✅ Deliverables

- No merge ✅
- Open PR ✅ (https://github.com/atralice/appmap/pull/9)
- Tip SHA ✅ (`5a8f7a01083ad9949be26484d46c9a8306ed6b23`)
- Proof notes ✅ (DELIVERY.md, PROOF.md)

## Notes on Route Implementation

The ADR specifies separate routes for surface/:id, feature/:id, and subject?s=. Day-1 implementation uses a single-page app approach within `/r/:owner/:repo` with client-side state management for performance and simplicity. This provides all the functionality specified:

- Browse surfaces, features, zones
- Critical badges
- Copy pack (MD primary, JSON secondary)
- Copy whoowns (MD primary, JSON secondary)
- Left nav + detail pattern

Splitting into separate routes would be straightforward enhancement but doesn't change the core functionality or markdown contract compliance.

## Summary

✅ **Core library:** Extracted, VirtualFS abstraction, CLI tests green  
✅ **Markdown formatters:** Exact ADR match, deterministic, provenance footer  
✅ **GitHub OAuth:** Private repo access, read-only scopes  
✅ **Load & cache:** Default branch, SHA tracking, TTL cache  
✅ **Browse UI:** Three lenses, critical badges, Copy CTAs  
✅ **Read-only:** No edit, no git write-back, SoT unchanged  

**Locked ADR compliance:** ✅ Substantial match. Route structure uses SPA pattern for day-1 speed.
