# AppMap CLI Implementation Summary

**Milestone:** B - `map pack` + schema validation  
**Status:** Complete  
**PR:** [#3](https://github.com/atralice/appmap/pull/3)  
**Branch:** `cursor/milestone-b-cli-pack-336f`

## What Was Built

### 1. CLI Package Structure

```
cli/
├── package.json          # Node/TypeScript package with 'map' bin
├── tsconfig.json         # TypeScript config
├── src/
│   ├── index.ts         # CLI entry point with command routing
│   ├── schema.ts        # Type definitions + validation functions
│   └── commands/
│       ├── pack.ts      # map pack implementation
│       └── validate.ts  # map validate implementation
├── test-cli.sh          # Test suite
└── README.md            # Usage documentation
```

### 2. Commands Implemented

#### `map pack [flow-id]`

Packs map data into agent-consumable JSON.

**With flow-id:**
- Loads the specified flow
- Finds related decisions (by subjects: `flow:<id>`, `region:<id>`)
- Includes workspace-scoped confirmed decisions
- Loads related regions

**Without flow-id:**
- Loads all flows with `status: confirmed`
- Includes workspace-scoped confirmed decisions
- Includes flow/region-scoped decisions related to loaded flows
- Loads related regions

**Output format:**
```json
{
  "flows": [...],
  "decisions": [...],
  "regions": [...],
  "metadata": {
    "packed_at": "ISO timestamp",
    "filter": "flow:<id>" // optional
  }
}
```

#### `map validate`

Validates all `.map/` files against schema:
- Flows: `.map/flows/*.yaml`
- Decisions: `.map/decisions/*.yaml`
- Regions: `.map/regions/*.yaml`

**Validation checks:**
- Required fields present
- Valid enum values (status, criticality, scope, importance.gate, decided_by.actor)
- ID format (lowercase-hyphen slugs)
- Nested object structure (assumptions, importance, decided_by, evidence)
- Array types
- Date format (ISO YYYY-MM-DD)

**Error reporting:**
```
.map/flows/bad.yaml [field]: error message
```

#### `map --help`

Shows usage information for all commands.

### 3. Schema Validation Rules

**Flows:**
- Required: id, title, what, why, status, criticality, owners, steps, regions
- status enum: candidate | confirmed | deprecated
- criticality enum: critical | standard | experimental
- steps: array of lowercase-hyphen slugs
- owners: array of strings

**Decisions:**
- Required: id, title, status, chosen, alternatives, rationale, assumptions, subjects, scope, importance, decided_by, evidence, decided_at
- status enum: proposed | confirmed | superseded
- scope enum: flow | region | workspace
- assumptions: array with text + status (confirmed | inferred)
- importance: object with jev (0-1) + gate (human | agent)
- decided_by: object with actor (human | agent) + who (string)
- evidence: array with type + ref
- decided_at: ISO date string

**Regions:**
- Required: id, kind, paths, deps
- kind enum: service | package | db | 3p | frontend
- paths: array of strings
- deps: array of strings

### 4. Test Results

Running `cli/test-cli.sh`:
```
✓ CLI builds successfully
✓ Help text works
✓ Validation passes on seed
✓ Pack checkout returns valid JSON
✓ Pack contains exactly 1 flow (checkout)
✓ Pack contains related decisions
✓ Pack all returned valid JSON with 1 flow(s)
✓ Invalid flow ID handled correctly
```

### 5. Sample Output

**Command:** `map pack checkout`

**Result:**
- 1 flow (checkout)
- 5 decisions:
  - checkout-queue (flow-scoped)
  - cli-pack-first (workspace-scoped)
  - gtm-agency-channel (workspace-scoped)
  - jev-importance-gates (workspace-scoped)
  - pitch-mission-control (workspace-scoped)
- 1 region (orders-svc)

The workspace-scoped decisions are included because they apply to all flows, demonstrating the pack logic correctly prioritizes broad architectural decisions alongside flow-specific ones.

## Design Decisions

1. **Node/TypeScript** — Smaller implementation, faster iteration, aligns with Next.js ecosystem
2. **Pack-first CLI** — Per `cli-pack-first` decision; `map doctor` absent (can be added later)
3. **JSON stdout** — Easy for agents to parse; markdown output can be added if needed
4. **Local-only** — No network/API calls; reads `.map/` directly from filesystem
5. **Confirmed flows default** — When no flow-id specified, only include confirmed flows (high signal)
6. **Workspace decisions always included** — They apply everywhere, should always be in context

## Installation

```bash
cd cli
npm install
npm run build
npm link  # Makes 'map' available globally
```

Or install locally in a project:
```bash
npm install /path/to/appmap/cli
```

## Usage Examples

### Validate map data
```bash
map validate
```

### Pack specific flow
```bash
map pack checkout > context.json
```

### Pack all confirmed flows
```bash
map pack | jq '.flows | length'  # Count flows
```

### Use in agent workflow
```bash
# At project setup, agent gets context
CONTEXT=$(map pack checkout)
# Feed to agent with: "Here's the packed flow context: $CONTEXT"
```

## Files Changed

### New Files
- `cli/` directory with full CLI implementation
- `cli/README.md` — Usage documentation
- `cli/test-cli.sh` — Test suite

### Fixed Files
- `.map/flows/checkout.yaml` — Fixed step IDs to hyphen-case
- `.map/decisions/*.yaml` — Fixed assumption status values and YAML parsing issues

All changes maintain compatibility with SCHEMA.md and MAP_SPEC.md.

## What's NOT Included

Per task specification, explicitly out of scope:
- `map doctor` (workflow checker)
- Web UI / Railway app
- jev ML classifier (fields exist, values manual)
- MCP integration
- Token-pointing, lint-for-agents
- Network/API/sync features
- `map next`, `map whoowns`, other commands

These can be added in future milestones as needed.

## Success Criteria Met

✅ **CLI skeleton** with `map pack` as primary command  
✅ **Schema validation** for flows + decisions per SCHEMA.md  
✅ **Invalid files fail clearly** with path, field, error message  
✅ **`map pack` works** with flow filtering and sensible default  
✅ **Tight agent-consumable output** (JSON to stdout)  
✅ **Local `.map/` only** (no network)  
✅ **Tests prove it works** against seed  
✅ **Documentation** in README  
✅ **PR created** and ready for review

## Next Steps

For future milestones:
1. Add `map doctor` for local readiness checks (optional)
2. Add markdown output format for `map pack` (optional)
3. Integrate with web UI for flow browsing
4. Add `map next` for work suggestions
5. Add `map whoowns` for ownership queries
6. Build MCP wrapper if needed for specific harnesses

The core pack + validate functionality is complete and ready for agent consumption.
