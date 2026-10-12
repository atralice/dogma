# AppMap

AppMap is rails for agents, generated from the code, and one window where a person who reads no code sees what the app is, what changed, what needs them, and what it costs and how fast it goes. Agents do the work. The tracker owns the future. The definition, the features that stay and the non-goals are sections 1 to 3 of the product spec.

## Documentation

- **Product Specification:** [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) — the single source of truth for what AppMap is and how it works
- **Developer Handoff:** [`docs/HANDOFF.md`](./docs/HANDOFF.md) — what's built, what's not, and where to start
- **Schema Reference:** [`docs/SCHEMA.md`](./docs/SCHEMA.md) — what the code reads and checks (schema v4)

## Onboard a repo

Paste this into Claude Code (or another agent) in the repo. It needs `gh` with access to `atralice/appmap`, and nothing else:

```
Set up AppMap in this repo. Read the onboarding skill with `gh api repos/atralice/appmap/contents/skills/appmap-onboard/SKILL.md -H 'Accept: application/vnd.github.raw'` and follow it.
```

The skill ([`skills/appmap-onboard/SKILL.md`](./skills/appmap-onboard/SKILL.md)) drafts the map, validates it, lists what it checked and what it guessed, records the first round of control, drafts the tool catalog, and adds the AppMap block to `AGENTS.md` or `CLAUDE.md`. It never commits or pushes.

## Claude Code plugin (optional)

The AppMap plugin carries the onboarding and work skills (`skills/`), the control hook (`hooks/hooks.json`) and the AppMap MCP server (`map mcp`). It reads the map and writes proposals only. An agent with no plugin works the same from `.map/` and the AppMap block in AGENTS.md.

```
/plugin marketplace add atralice/appmap
/plugin install appmap@appmap
```

The marketplace is this private repo (`.claude-plugin/`), so it needs read access to `atralice/appmap`. Check the manifests with `claude plugin validate .`.

## Local companion (optional)

`map connect` runs on your machine, in the repo. With it, AppMap can hand a prompt to Claude Code with one click (you press Enter there), and check this machine's setup (present, missing or wrong version, never values). Design: [`docs/design/MAP_CONNECT.md`](./docs/design/MAP_CONNECT.md).

```bash
npx -y github:atralice/appmap connect --origin https://<your AppMap address>
```

Then open the Control page and select **Connect this machine**, type the code, and confirm in the terminal.

## Running locally

**Prerequisites:** Node 22

**CLI** (no install needed, see [`cli/README.md`](./cli/README.md)):
```bash
npx -y github:atralice/appmap validate   # in any repo with .map/
node cli/bin/map.mjs pack                # in this repo
```

**Core + CLI from source:**
```bash
npm ci
npm run build:core
cd cli && npm test
npm run bundle:cli   # from the root: rebuild cli/bin/map.mjs, then commit it
```

**Web app (Next.js 16, React 19):**
```bash
cp web/.env.example web/.env.local
# Edit web/.env.local: set GitHub OAuth/App credentials, and NEXTAUTH_SECRET
npm run dev --workspace=@appmap/web
# Open http://localhost:3000
```

**UI components:**
```bash
cd ui
npm run gallery  # http://localhost:5178
```

## Testing

```bash
cd cli && npm test                    # CLI tests
npm test --workspace=@appmap/web      # Web tests
cd ui && npm test                     # UI tests
```

## Deploying

Railway runs:
- **web:** build `npm run build:web`, start `npm run start:web`
- **ui-gallery:** build `npm run gallery:build`, start `npm run gallery:serve`

## License

Private — all rights reserved.
