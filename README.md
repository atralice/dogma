# AppMap

AppMap turns one developer into a one-man software factory. It guides agents working on a project so one developer can move very fast. The people who own the app stay in control of what matters, without reading code and without needing an agent of their own.

## Documentation

- **Product Specification:** [`docs/PRODUCT_SPEC.md`](./docs/PRODUCT_SPEC.md) — the single source of truth for what AppMap is and how it works
- **Developer Handoff:** [`docs/HANDOFF.md`](./docs/HANDOFF.md) — what's built, what's not, and where to start
- **Schema Reference:** [`docs/SCHEMA.md`](./docs/SCHEMA.md) — technical reference for the current v3 implementation

## Running locally

**Prerequisites:** Node 22

**Core + CLI:**
```bash
npm ci
npm run build:core
cd cli && npm run build && npm link
map validate  # validates .map/ in current directory
```

**Web app (Next.js 16, React 19):**
```bash
cp web/.env.example web/.env.local
# Edit web/.env.local: set ALLOWED_GITHUB_LOGINS, GitHub OAuth/App credentials, and NEXTAUTH_SECRET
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
