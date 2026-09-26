# AppMap

Repo-centric software map for agent-speed teams.

**The map lives in the repo. Any agent harness uses it. Developers keep it honest. Suits verify the operation from a dashboard.**

## Status

Milestone A (skeleton): in progress.

| Piece | Location |
|---|---|
| Product spec | [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) |
| Product brief | [`docs/PRODUCT.md`](./docs/PRODUCT.md) |
| Technical spec | [`SPEC.md`](./SPEC.md) |
| Schema v3 docs | [`docs/SCHEMA.md`](./docs/SCHEMA.md) |
| Dogfood map (v3) | [`.map/`](./.map/) — AppMap-on-AppMap |
| Web + API (soon) | Railway project `appmap` |
| CLI (soon) | `cli/` |
| Design system (React) | [`ui/`](./ui/) — `@appmap/ui` |

## Shape

- **Source of truth:** `.map/` in each product repo + GitHub (PRs/issues)
- **Web:** eng map + product/dashboard modes
- **Local:** thin CLI (`map doctor`, `map pack`, …) — not MCP-first, not a Mac app

## Dogfood

Deferred + Bloc (URLs TBD).

## License

Private — all rights reserved for now.
