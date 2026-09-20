# AppMap

Repo-centric software map for agent-speed teams.

**The map lives in the repo. Any agent harness uses it. Developers keep it honest. Suits verify the operation from a dashboard.**

## Status

Milestone A (skeleton): in progress.

| Piece | Location |
|---|---|
| Product brief | [`docs/PRODUCT.md`](./docs/PRODUCT.md) |
| Technical spec | [`SPEC.md`](./SPEC.md) |
| Schema & storage | [`docs/SCHEMA.md`](./docs/SCHEMA.md) |
| Example map data | [`.map/`](./.map/) |
| Web + API (soon) | Railway project `appmap` |
| CLI (soon) | `packages/cli` |

## Shape

- **Source of truth:** `.map/` in each product repo + GitHub (PRs/issues)
- **Web:** eng map + product/dashboard modes
- **Local:** thin CLI (`map doctor`, `map pack`, …) — not MCP-first, not a Mac app

## Dogfood

Bloc first (https://github.com/atralice/gb), Deferred later (https://github.com/deferredinc/deferred).

## License

Private — all rights reserved for now.
