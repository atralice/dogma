# AppMap CLI

Command-line tool for AppMap schema v3. Provides validation and packing of features, surfaces, zones, and decisions.

## Installation

```bash
cd cli
npm install
npm run build
npm link  # Makes 'map' command available globally
```

## Usage

### Validate

Validates all `.map/` files against schema v3:

```bash
map validate
```

Checks:
- Schema version is 3
- Required fields present
- Enum values valid
- Cross-references resolve (surface in feature, zone in feature.zones, etc.)
- Subject format valid (`feature:id`, `surface:id`, `zone:id`, etc.)
- No duplicate IDs
- Filename matches ID
- Pattern references exist

Exits with code 0 on success, 1 on failure with clear error messages.

The CLI walks up from the current directory to find `.map/` automatically.

### Pack

Pack features and/or surfaces into JSON for agent consumption:

```bash
# Pack a specific feature
map pack feature:map-pack
map pack map-pack  # Infer "feature:" prefix

# Pack a surface and all its features
map pack surface:cli

# Pack all shipped + critical features (default)
map pack
```

Output is JSON to stdout:

```json
{
  "schema_version": 3,
  "type": "feature",
  "data": {
    "feature": { "id": "map-pack", ... },
    "surface": { "id": "cli", ... },
    "zones": [...],
    "decisions": [...],
    "ownership": { ... },
    "criticality": { ... }
  }
}
```

**Pack types:**

- `feature` — Single feature with its surface, zones, decisions, ownership, criticality
- `surface` — Surface with all features, zones, decisions, ownership, criticality
- `multi-feature` — Array of packed features (default: shipped + critical features only)

### WhoOwns

Query ownership and criticality information for a subject:

```bash
# Query a specific feature
map whoowns feature:map-pack
map whoowns map-pack  # Infer "feature:" prefix

# Query a surface
map whoowns surface:cli

# Query a zone
map whoowns zone:cli

# List all critical subjects (or all ownership if no criticals)
map whoowns
```

Output is JSON to stdout:

```json
{
  "subject": "feature:map-pack",
  "ownership": {
    "owners": ["atralice"],
    "backup": []
  },
  "criticality": {
    "level": "critical"
  },
  "metadata": {
    "title": "Map Pack",
    "what": "CLI command to pack features and surfaces",
    "status": "shipped"
  }
}
```

When called without a subject, returns an array of all critical subjects. If no critical subjects exist, returns all subjects with ownership entries.

**Output fields:**

- `criticality` is `null` when the subject has no entry in `criticality.yaml`

**Subject resolution:**

- Explicit prefixes: `feature:id`, `surface:id`, `zone:id`
- Bare ID inference: searches features, then surfaces, then zones
- Exits with code 1 if subject not found

**Note:** Currently requires running from a directory containing `.map/` or a parent with `.map/`. The `--cwd` and `--map-dir` flags are deferred for a future update.

### Help

```bash
map --help
map --version
```

## Testing

Run tests from the CLI directory:

```bash
npm test
```

Tests include:
- Valid fixture validation
- Bad reference detection
- Invalid enum detection
- Duplicate ID detection
- Filename/ID mismatch detection
- Malformed YAML handling
- Empty YAML handling
- Ownership/criticality array validation
- Pattern reference validation
- Feature and surface packing
- Error handling
- Smoke tests on real seed

## Schema Version

The CLI reads `schema_version` from `.map/appmap.yaml` and validates it's set to `3`. Errors clearly if missing or unsupported.

## Error Messages

Clear, actionable error messages with file and field references:

```
features/map-pack.yaml [surface]: references unknown surface "nonexistent"
features/map-pack.yaml [title]: missing required field
features/map-pack.yaml [status]: invalid value "invalid", expected one of: candidate, building, shipped, deprecated
surfaces/dup.yaml [id]: duplicate id "dup" (also in surfaces/dup2.yaml)
surfaces/wrong.yaml [id]: id "actual-id" does not match filename "wrong"
ownership.yaml: expected array, got object
```

## Deferred Features

The following features are **not yet implemented**:

- **Packing `depends_on`**: Feature dependencies are validated but not recursively packed
- **Tooling directory**: `.map/tooling/` files are not loaded or validated
- **Environment catalog**: `.map/env/` files are not validated
- **Integrations**: `.map/integrations/` files are not validated
- **Quality gates**: `.map/quality-gates/` files are not validated
- **Jobs**: `.map/jobs/` files are not validated
- **Deploy targets**: `.map/deploy/` files are not validated
- **Skills**: `.map/skills/` files are not validated

The claim "validates all .map/" is currently limited to:
- `appmap.yaml`
- `surfaces/`
- `features/`
- `zones/`
- `decisions/`
- `patterns/` (subject references only)
- `ownership.yaml`
- `criticality.yaml`

**Pack default behavior**: Only packs features that are both `shipped` AND have `critical` criticality (from `criticality.yaml`). Does not pack `standard` or `experimental` features by default.

## Development

Watch mode for development:

```bash
npm run dev
```

Lint (type-check only):

```bash
npm run lint
```

## Out of Scope

This CLI is intentionally minimal for schema v3:

- No `map doctor` or workflow nagging
- No web UI integration
- No network calls (local `.map/` only)
- No ML/jev features

See `docs/SCHEMA.md` for the schema v3 specification.
