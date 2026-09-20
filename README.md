# AppMap

Repo-centric software map for agent-speed teams.

**The map lives in the repo. Any agent harness uses it. Developers keep it honest. Suits verify the operation from a dashboard.**

## Status

Milestone B (CLI): ✅ Done

| Piece | Location |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Example map schema | [`.map/`](./.map/) |
| **CLI** | Built-in (see below) |
| Web + API (soon) | Railway project `appmap` |

## Shape

- **Source of truth:** `.map/` in each product repo + GitHub (PRs/issues)
- **Web:** eng map + product/dashboard modes (coming soon)
- **Local:** thin CLI (`map doctor`, `map pack`, `map whoowns`) — not MCP-first, not a Mac app

## CLI Installation & Usage

### Install

```bash
npm install
npm run build
```

### Commands

#### `map doctor`

Check local readiness: declared CLIs vs. what's installed, role capabilities, and map structure.

```bash
node dist/cli.js doctor
```

Example output:
```
🔍 AppMap Doctor

Map Structure:
  ✓ Config: example (version 1)
  ✓ Flows: 1
  ✓ Decisions: 1
  ✓ Regions: 1
  
Declared CLIs:
  ✓ gh - available
  ⚠ psql - not found
    Hint: Requires DATABASE_URL; senior role for write

Role Capabilities:
  product: flows:read, map:ask, sentry:read
  junior: flows:read, map:ask, aws:readonly, preview:deploy
  senior: flows:read, map:ask, db:write, aws:readonly, preview:deploy

Summary:
  ✗ 1 CLI(s) missing with required capabilities
```

Exit codes:
- `0` = all declared CLIs available
- `1` = one or more CLIs missing

#### `map pack <target>`

Emit a context pack for a flow or region. Outputs markdown with flow details, decisions, linked regions, and (optionally) allowed tools for a specific role.

```bash
# Pack a flow
node dist/cli.js pack checkout
node dist/cli.js pack flow:checkout

# Pack with role filtering
node dist/cli.js pack checkout --role senior

# Pack a region
node dist/cli.js pack region:orders-svc
```

Options:
- `--role <role>` — Show capabilities and allowed CLIs for this role
- `--repo-path <path>` — Path to repo root (default: current directory)

**Note:** SPEC §7.3 requires `map pack` to exit non-zero when required caps are missing for a pack target. However, Flow and Region types currently have no `requires_caps` field in the schema. This enforcement is **deferred** pending a product/schema decision to add `requires_caps[]` to Flow/Region. Currently, the CLI filters CLIs by role capabilities but cannot enforce flow/region-level capability requirements.

#### `map whoowns [subject]`

Show ownership and criticality for a subject (flow or region). If no subject is provided, lists all ownership.

```bash
# Show all ownership
node dist/cli.js whoowns

# Show ownership for a specific flow
node dist/cli.js whoowns flow:checkout
node dist/cli.js whoowns checkout  # auto-inferred

# Show ownership for a region
node dist/cli.js whoowns region:orders-svc
```

### Using with another repo

Point the CLI at another checkout by using the `--repo-path` option:

```bash
node dist/cli.js doctor --repo-path ~/code/deferred
node dist/cli.js pack checkout --repo-path ~/code/deferred
```

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Watch mode
npm run watch

# Run tests
npm test
```

## Dogfood

Deferred + Bloc (URLs TBD).

## License

Private — all rights reserved for now.
