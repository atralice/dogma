# AppMap Mission Control Web

Read-only web interface for AppMap (Day 1).

## Architecture

- **Stack:** Next.js 14 App Router + TypeScript + NextAuth.js
- **Auth:** GitHub OAuth with read-only repo scopes
- **Data:** Loads `.map/` from default branch via GitHub Contents API
- **Cache:** In-memory MapModel with 5-minute TTL, keyed by `owner/repo@sha`
- **Core:** Shared `@appmap/core` package (types, loader, pack, whoowns, validate, formatters)

## Information Architecture

- `/` — Pick repo (connected + has `.map/appmap.yaml`)
- `/r/:owner/:repo` — Map home with three lens tabs:
  - **Product:** Surfaces → Features (critical badge from criticality.yaml)
  - **Implementation:** Zones
  - **Control:** Ownership + criticality lists (criticals first)
- Feature detail with **Copy pack** (Markdown primary / JSON secondary)
- Subject/whoowns view with **Copy whoowns**

## Setup

### Prerequisites

1. Node.js 20+
2. GitHub OAuth App (create at https://github.com/settings/developers)
   - Authorization callback URL: `http://localhost:3000/api/auth/callback/github`
   - Scopes: `repo` and `read:user` (read-only)

### Installation

```bash
cd web
npm install
```

### Environment Variables

Copy `.env.example` to `.env.local` and fill in:

```bash
cp .env.example .env.local
```

Required variables:
- `GITHUB_CLIENT_ID` — from GitHub OAuth App
- `GITHUB_CLIENT_SECRET` — from GitHub OAuth App  
- `NEXTAUTH_SECRET` — generate with `openssl rand -base64 32`
- `NEXTAUTH_URL` — `http://localhost:3000` for local dev

### Development

```bash
npm run dev
```

Open http://localhost:3000

### Dogfooding

Once environment variables are set:

1. Sign in with GitHub
2. Repository list will show repos with `.map/appmap.yaml`
3. For **atralice/appmap** (this repo): Browse surfaces, features, zones; test Copy pack/whoowns
4. For **atralice/gb** (Bloc seed, private): Same workflow if you have access

## Non-goals (not implemented)

- Edit suite
- Git write-back
- Foam
- MCP
- New lenses beyond Product/Implementation/Control
- PR/CI pulse
- Decision timeline
- Secrets in cloud
- Graph physics
- Local folder upload

## SoT

Source of truth is `.map/` in each repo's default branch. Web never writes back.
