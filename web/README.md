# AppMap Mission Control Web

Read-only web interface for AppMap with GitHub App least-privilege access.

## Architecture

- **Stack:** Next.js 14 App Router + TypeScript + NextAuth.js
- **Auth:** GitHub App (Contents:Read) OR OAuth fallback
- **Data:** Loads `.map/` from default branch via GitHub Contents API
- **Cache:** In-memory MapModel with 5-minute TTL, keyed by `owner/repo@sha`
- **Core:** Shared `@appmap/core` package (types, loader, pack, whoowns, validate, formatters)

## Authentication Modes

### GitHub App (Preferred - Least Privilege)

Install the AppMap GitHub App on target repos (`atralice/gb`, `atralice/appmap`):
- **Permission:** Contents: Read (+ Metadata: Read)
- **User sign-in:** Identity only (`read:user`) — session proves who is browsing
- **Server loads:** Uses installation access token (not user repo scope)
- **Env:** `GITHUB_AUTH_MODE=app` (default when App creds present)

### OAuth Fallback (Temporary)

Classic OAuth with `repo` scope:
- **User sign-in:** OAuth with `repo` + `read:user`
- **Server loads:** Uses user's access token
- **Env:** `GITHUB_AUTH_MODE=oauth_repo`

## Information Architecture

- `/` — Pick repo (GitHub App installations OR repos with `.map/appmap.yaml`)
- `/r/:owner/:repo` — Map home with three lens tabs:
  - **Product:** Surfaces → Features (critical badge from criticality.yaml)
  - **Implementation:** Zones
  - **Control:** Ownership + criticality lists (criticals first)
- **Empty-state:** When `.map/appmap.yaml` missing → Install Map UI with seed commands
- Feature detail with **Copy pack** (Markdown primary / JSON secondary)
- Subject/whoowns view with **Copy whoowns**

## Setup

### Prerequisites

1. **Node.js 20+**
2. **GitHub App** (create at https://github.com/settings/apps) — **Recommended**
   - Permissions: Contents: Read, Metadata: Read
   - Install on target repos
3. **GitHub OAuth App** (create at https://github.com/settings/developers) — Fallback
   - Callback URL: `http://localhost:3000/api/auth/callback/github`
   - Scopes: `repo`, `read:user`

### Installation

```bash
cd web
npm install
```

### Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

#### Core Variables (Required)

```bash
# GitHub OAuth (for user identity)
GITHUB_CLIENT_ID=your_oauth_client_id
GITHUB_CLIENT_SECRET=your_oauth_client_secret

# NextAuth
NEXTAUTH_SECRET=$(openssl rand -base64 32)
NEXTAUTH_URL=http://localhost:3000
```

#### GitHub App (Preferred)

```bash
GITHUB_AUTH_MODE=app
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----
...
-----END RSA PRIVATE KEY-----"
GITHUB_APP_INSTALLATION_ID=optional_specific_installation
```

#### OAuth Fallback

```bash
GITHUB_AUTH_MODE=oauth_repo
```

### Development

```bash
npm run dev
```

Open http://localhost:3000

## Railway PR Previews

AppMap web supports unique HTTPS per PR via Railway preview environments.

### Setup Railway Project

1. Create Railway project `appmap` linked to this repo
2. **CRITICAL:** Set root directory to `/` (repo root, NOT `web/`)
   - Reason: `web/package.json` has `"@appmap/core": "file:../packages/core"` — the `packages/core` directory is outside `web/`
   - The repo includes `railway.toml` at root that defines the correct build/start commands
3. Add environment variables in Railway dashboard (shared across preview + prod):
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
   - `NEXTAUTH_SECRET` (generate: `openssl rand -base64 32`)
   - `HANDOFF_SECRET` (generate: `openssl rand -base64 32`)
   - `GITHUB_AUTH_MODE=app`
   - `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY` (paste full PEM)
   - `GITHUB_APP_INSTALLATION_ID` (optional - hardcoded OK day-1 for solo install)
   - `AUTH_BASE_URL=https://appmap.yourdomain.com` (stable prod URL)
   - `PREVIEW_RETURN_ALLOWLIST=*.up.railway.app,localhost:3000`

4. Railway auto-sets `NEXTAUTH_URL=https://$RAILWAY_PUBLIC_DOMAIN` per preview deploy

**Build/Start:** `railway.toml` at repo root is authoritative:
- **buildCommand:** `npm install && npm run build:web` (builds `@appmap/core` first, then web)
- **startCommand:** `npm run start:web` (runs Next from web workspace)

### Auth Handoff for Previews

Since GitHub OAuth apps can't register per-PR callbacks:

1. **Stable auth host** (production) is the registered GitHub callback: `https://appmap.yourdomain.com/api/auth/callback/github`
2. **Preview `/login`** redirects to `AUTH_BASE_URL` with `returnTo=<preview-origin>`
3. **Auth host** completes OAuth, issues short-lived handoff JWT (user id + exp, TTL ≤60s via HANDOFF_SECRET)
4. Redirects to `returnTo/api/auth/handoff?code=...`
5. **Preview** verifies code server-side, sets httpOnly session cookie, redirects to `/`
6. **Contents access** uses GitHub App installation token (from Railway secrets, cached ~50min)

Allowlist: `PREVIEW_RETURN_ALLOWLIST` validates returnTo hosts (e.g., `*.up.railway.app,localhost:3000`)

### Secrets in Railway

Never commit secrets. All sensitive values live in Railway environment variables (encrypted at rest).

## Empty-State Experience

When `/r/:owner/:repo` and `.map/appmap.yaml` missing:

- Show **Install Map** empty-state (don't invent objects)
- Provide copyable CLI seed commands (schema v3)
- After `git push`, **Refresh** button reloads dashboard
- Web never writes to git

## Dogfooding

### App Mode (Preferred)

1. Install AppMap GitHub App on `atralice/gb`, `atralice/appmap`
2. Sign in (identity only)
3. Browse installed repos
4. Test empty-state on new repo

### OAuth Fallback

1. Set `GITHUB_AUTH_MODE=oauth_repo`
2. Sign in with GitHub (grants `repo` scope)
3. Browse accessible repos with `.map/`

## Non-goals (not implemented)

- In-browser seed/write
- Git write-back
- Wider scopes
- Foam, MCP
- Edit suite
- New lenses
- Per-PR callback registration
- App private key in browser

## SoT

Source of truth is `.map/` in each repo's default branch. Web is read-only.
