# AppMap Mission Control Web

Read-only web interface for AppMap with GitHub App least-privilege access.

## Architecture

- **Stack:** Next.js 16 App Router + TypeScript + NextAuth.js
- **Auth:** GitHub App (Contents:Read) OR OAuth fallback
- **Data:** Loads `.map/` from default branch via GitHub Contents API
- **Cache:** In-memory MapModel with 5-minute TTL, keyed by `owner/repo@sha`
- **Core:** Shared `@appmap/core` package (types, loader, control, validate, formatters)

## Authentication Modes

### GitHub App (Preferred - Least Privilege)

Install the AppMap GitHub App on target repos (`atralice/gb`, `atralice/appmap`):
- **Permission:** Contents: Read (+ Metadata: Read)
- **User sign-in:** Identity only (`read:user`) — session proves who is browsing
- **Server loads:** Uses installation access token (not user repo scope)
- **Access:** Any GitHub account can sign in. A person opens a repo only when they can read it on GitHub (any role, from the repo, a team or the org; anyone for a public repo). The server asks GitHub with the installation token and keeps the answer 5 minutes (1 minute for a no).
- **Env:** `GITHUB_AUTH_MODE=app` (default when App creds present)

### OAuth Fallback (Temporary)

Classic OAuth with `repo` scope:
- **User sign-in:** OAuth with `repo` + `read:user`
- **Server loads:** Uses user's access token (GitHub checks access)
- **Env:** `GITHUB_AUTH_MODE=oauth_repo`
- **Caveat:** GitHub has no read-only OAuth scope for private repos, so `repo` grants **write** access to every repo the user can reach. The app only reads, but the token could write if leaked. Prefer `app` mode (read-only, per-repo tokens); use `oauth_repo` only for local development. PR previews require `app` mode.

## GitHub API use

All GitHub calls run on the server; no token reaches the browser. Answers are cached in memory, one cache per server process (`src/lib/ttl-cache.ts`):

| What | Kept | Notes |
|---|---|---|
| App installation of a repo | 10 min (1 min if none) | One call (`/repos/{o}/{r}/installation`) instead of listing every installation |
| Installation token | 50 min | GitHub gives it 60 min |
| Login can read repo | 5 min (1 min for a no) | See Access above |
| Default branch | 10 min | |
| Map at a commit | 5 min | Keyed by commit SHA |
| Map files | by blob SHA | The `.map/` tree is 2 calls; a new commit fetches only the files it changed |
| Glance history | by commit SHA | Snapshots read through the same blob cache |
| "Has a map" on the repo list | 5 min | |

Loading an unchanged map costs one call (the branch's head commit). Issues, pull requests, branches, checks and reviews are never cached: they are read from GitHub on every view, so they are always up to date. Keys that hold data from a token include the token.

## Information Architecture

- `/` — Pick repo (GitHub App installations OR repos with `.map/appmap.yaml`)
- `/r/:owner/:repo` — Map home with three lens tabs:
  - **Product:** Surfaces → Features (critical badge from `control.yaml`)
  - **Implementation:** Zones
  - **Control:** Developer and stakeholder, critical marks, always-ask list
- **Empty-state:** When `.map/appmap.yaml` missing → the one onboarding prompt to paste into an agent
- `/r/:owner/:repo/map` — **Map:** surfaces → features → zones on one canvas. Select a node to light up its path and see reach, entry points, who decides (with who marked it and when), owners and decisions

## Preview the map locally

No GitHub sign-in needed: this renders the real Map page from a repo's `.map/` on disk.

```bash
npm run build:core && npm run build:ui
npm run preview:map --workspace=@appmap/web            # this repo
npm run preview:map --workspace=@appmap/web -- ../gb   # any repo with a v4 map
npm run preview:map --workspace=@appmap/web -- --sync=30   # also run the GitHub sync (30 newest PRs) through gh into PGlite
python3 -m http.server 5180 --directory web/.preview   # then open http://localhost:5180/map.html
```

In the Claude desktop app, `.claude/launch.json` has this server as `map-preview`.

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

## Railway Deployment

AppMap web deploys to Railway with monorepo support.

### Setup Railway Project

1. Create Railway project `appmap` linked to this repo
2. **CRITICAL:** Set root directory to `/` (repo root, NOT `web/`)
   - Reason: `web/package.json` has `"@appmap/core": "file:../packages/core"` — the `packages/core` directory is outside `web/`
3. Add environment variables in Railway dashboard (shared across preview + prod):
   - `GITHUB_CLIENT_ID`
   - `GITHUB_CLIENT_SECRET`
   - `NEXTAUTH_SECRET` (generate: `openssl rand -base64 32`)
   - `NEXTAUTH_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}` (set explicitly - Railway provides the variable)
   - `GITHUB_AUTH_MODE=app`
   - `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY` (paste full PEM)
   - `GITHUB_APP_INSTALLATION_ID` (optional - not needed: the server finds each repo's installation. When set, only repos of that installation open.)
   - `AUTH_BASE_URL` (production origin), `HANDOFF_SECRET`, `PREVIEW_RETURN_ALLOWLIST=web-appmap-pr-*.up.railway.app`: PR previews
   - `GITHUB_WEBHOOK_SECRET` (production only; generate: `openssl rand -hex 32`, and paste it into the webhook settings of the GitHub App). Without it, the app refuses every webhook.
   - `APPMAP_MAP_BRANCH` (optional): read the map from this branch instead of the default branch

**PR previews:** the GitHub OAuth App allows one callback URL (production), so a preview's "Sign in with GitHub" goes to production's `/api/handoff`. Production signs you in and redirects back with a 60-second, single-use code addressed to that preview only; the preview's `/api/handoff/finish` redeems it and starts its own session. Previews need `GITHUB_AUTH_MODE=app` and `NEXTAUTH_URL=https://${{RAILWAY_PUBLIC_DOMAIN}}` (a reference, so each PR environment gets its own URL).

**Build/Start** live in each service's Railway settings (config-as-code files are deprecated, and a root `railway.toml` would also apply to `ui-gallery`):
- **web** (root `/`): build `npm install && npm run build:web` (builds core and ui, then web), start `npm run start:web`
- **ui-gallery** (root `/ui`): build `npm run gallery:build`, start `npm run gallery:serve`, watch `/ui/**`

### Database

The database is optional. Without `DATABASE_URL`, every page that works from plain files works, and the pages that need the database say so. PR previews have no database.

1. In the Railway project `appmap`, add a Postgres service (production environment).
2. On the **web** service, set `DATABASE_URL=${{Postgres.DATABASE_URL}}` (a reference, so the value never leaves Railway).
3. Deploy. The web app applies the migrations (`web/src/lib/db/migrations.ts`) the first time it uses the database.

See "Database" below for what it holds and for the rebuild.

### Secrets in Railway

Never commit secrets. All sensitive values live in Railway environment variables (encrypted at rest).

## Database

Postgres, one per deployment (spec 4d). It holds **IDs, counts and times only**: GitHub logins, pull request numbers, commit shas, branch names, decision uids and map ids. Never a title, a description, a commit message, a summary or a secret value: a page reads text from GitHub when it shows it. The test "every text column is an id" (`src/lib/__tests__/db-rebuild.test.ts`) fails on a new text column that is not an id.

| What | Table | After a rebuild |
|---|---|---|
| Repos | `repos` | back |
| Closed pull requests: state, times, the issues each closes, whether it has a proof and a plain summary | `pull_requests` | back, the same |
| Default-branch commits and the PR that brought each (none: outside the proof loop) | `commits` | back (the last 90 days) |
| Parts and zones each PR and each commit outside the proof loop touched, as map ids | `pr_subjects`, `commit_subjects` | back |
| Reviews of closed pull requests: who, when, the state | `reviews` | back |
| People who signed in | `users` | reset: people sign in again |
| Last visit of each page | `visits` | reset |
| Event log: webhook deliveries | `events` | reset |
| Audit log | `audit_log` | reset |

Open pull requests are not stored: the decisions inbox, "in flight" and the reviews in Needs you read them from GitHub when a page shows them (`src/lib/open-pulls.ts`, cached by head commit; the reviews in `src/lib/waiting-service.ts`, never cached). The GitHub App's webhook sends only finished work, a pull request that closes and a push to the default branch (`/api/github/webhook`, events Pull request and Push).

Schema and migrations: `src/lib/db/migrations.ts`. Every table is in the schema `appmap`; nothing else in the database is touched.

```bash
npm run db:migrate --workspace=@appmap/web               # apply new migrations (the app also does this when it starts)
npm run db:rebuild --workspace=@appmap/web -- --yes      # delete every AppMap table, then read GitHub again
npm run db:rebuild --workspace=@appmap/web -- --yes atralice/appmap   # only these repos: other repos and sign-ins stay
```

Both read `DATABASE_URL`. The rebuild reads GitHub as the GitHub App (`GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`), for every repo the App is installed on unless you name some. If GitHub fails during a rebuild, run it again: everything in the database comes from GitHub or starts fresh.

**Rebuild drill** (Phase 1b exit test 4): `src/lib/__tests__/db-rebuild.test.ts` runs it on an in-process Postgres (PGlite). On a real deployment: note the pull request metrics, run the rebuild, and check that they match.

## Empty-State Experience

When `/r/:owner/:repo` and `.map/appmap.yaml` missing:

- Show **Install Map** empty-state (don't invent objects)
- Provide the copyable onboarding prompt (`ONBOARD_PROMPT` from `@appmap/core`)
- After the agent pushes the map, **Refresh** reloads the dashboard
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

## Screenshots

To generate screenshots for documentation:

**Prerequisites:**
1. Build the UI package first: `npm run build:ui` (from monorepo root, or `npm run build` in `ui/`)
2. Install Chromium browser: `npx playwright install chromium`

**Generate** (renders the local preview of this repo's `.map/`, then captures the Product, Map, Decisions and Control pages):
```bash
npm run screenshots --workspace=@appmap/web
```

Screenshots are saved to `docs/screenshots/` (set `OUTPUT_DIR` for another folder).

Run the command from the monorepo root. npm runs the script in `web/`, so a relative `OUTPUT_DIR` starts from `web/`. Use an absolute path to be sure.
