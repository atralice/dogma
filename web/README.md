# Mission Control Web

Next.js application for AppMap Mission Control.

## Development

```bash
npm run dev
```

## Building

```bash
npm run build
```

## Testing

```bash
npm run test
```

## Screenshots

To generate screenshots for documentation:

**Prerequisites:**
1. Build the UI package first: `npm run build:ui` (from monorepo root, or `npm run build` in `ui/`)
2. Install Chromium browser: `npx playwright install chromium`

**Generate:**
```bash
GB_MAP_DIR=/path/to/gb/.map npm run screenshots
```

Optionally set `ARTIFACTS_DIR` to copy screenshots to a specific location:
```bash
GB_MAP_DIR=/path/to/gb/.map ARTIFACTS_DIR=/opt/cursor/artifacts npm run screenshots
```

Screenshots are saved to `docs/screenshots/`.
