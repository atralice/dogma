# AppMap CLI

Thin CLI for packing and validating your repository's AppMap data.

## Installation

```bash
cd cli
npm install
npm run build
npm link  # Makes 'map' command available globally
```

Or install locally in a project:

```bash
npm install /path/to/appmap/cli
```

## Commands

### `map pack [flow-id]`

Pack map data into agent-consumable JSON format.

**With flow ID:** Pack a specific flow with related decisions and regions.

```bash
map pack checkout
```

Output includes:
- The specified flow definition
- Related decisions (by subjects/scope)
- Related regions
- Metadata (packed_at, filter)

**Without flow ID:** Pack all confirmed flows with their related decisions.

```bash
map pack
```

Output includes:
- All flows with `status: confirmed`
- All confirmed workspace-scoped decisions
- Flow/region-scoped decisions related to included flows
- Related regions

### `map validate`

Validate all `.map/` files against the schema.

```bash
map validate
```

Checks:
- Required fields present
- Valid enum values
- Proper data types
- Slug format for IDs
- Nested object structure (assumptions, importance, decided_by, evidence)

Exits with code 0 on success, 1 on validation failure.

### `map --help`

Show help message.

## Examples

### Pack a specific flow

```bash
map pack checkout
```

```json
{
  "flows": [
    {
      "id": "checkout",
      "title": "Checkout",
      "what": "User places an order; charge happens asynchronously.",
      "why": "Order should stand even if the payment provider is down.",
      "status": "confirmed",
      "criticality": "critical",
      "owners": ["atralice"],
      "steps": ["cart", "payment_method", "enqueue_order", "confirm_or_fail"],
      "regions": ["orders-svc", "postgres", "stripe", "trigger"]
    }
  ],
  "decisions": [
    {
      "id": "checkout-queue",
      "title": "Use async queue for orders",
      "status": "confirmed",
      ...
    }
  ],
  "regions": [
    {
      "id": "orders-svc",
      "kind": "service",
      "title": "Orders service",
      ...
    }
  ],
  "metadata": {
    "packed_at": "2026-09-20T16:49:00.000Z",
    "filter": "flow:checkout"
  }
}
```

### Pack all confirmed flows

```bash
map pack
```

Returns JSON with all confirmed flows, their decisions, and regions.

### Validate schema

```bash
map validate
```

```
Validating .map/ schema...

✓ All map files are valid
```

Or with errors:

```
Validating .map/ schema...

✗ Found 2 validation error(s):

  .map/flows/bad-flow.yaml [status]: status must be one of: candidate, confirmed, deprecated
  .map/decisions/bad-decision.yaml [importance.jev]: importance.jev must be a number between 0 and 1
```

## Exit Codes

- `0` - Success
- `1` - Validation error or command failure

## Schema

See [../docs/SCHEMA.md](../docs/SCHEMA.md) for complete schema documentation.

## Development

```bash
# Build
npm run build

# Watch mode
npm run dev

# Run tests
npm test
```
