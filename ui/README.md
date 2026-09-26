# @appmap/ui

AppMap's design system as React components: tokens, one stylesheet, and typed components whose props use the `.map/` schema enums (`FeatureStatus`, `CriticalityLevel`, `DecisionStatus`…).

The visual spec (brand book, usage rules, previews) lives in the design-system artifact; this package is its implementation.

## Use

```tsx
import '@appmap/ui/styles.css';
import { ThemeRoot, StatusGlyph, Criticality, SubjectId } from '@appmap/ui';

<ThemeRoot theme="dark">
  <SubjectId subject="feature:map-pack" />
  <StatusGlyph status="building" />
  <Criticality level="critical" />
</ThemeRoot>;
```

- Wrap every app (or island) in `ThemeRoot`; `theme` is `dark` (default) or `light`. Nest another root to flip a subtree.
- Load the fonts: [Geist and Geist Mono](https://fonts.google.com/specimen/Geist) (`wght@400;500;600`). The stacks fall back to system fonts.
- Styling is plain CSS with `am-` class names and token custom properties (`var(--accent)`), so it works with any bundler and no CSS-in-JS runtime. `className` and `style` pass through on every component.
- React ≥ 18 is a peer dependency.

## Components

| Group | Components |
| --- | --- |
| Shell | `ThemeRoot`, `AppBar`, `AppBarSpacer`, `Wordmark`, `RepoCrumb`, `SyncStatus`, `SearchTrigger`, `CommandPalette` |
| Actions & navigation | `Button`, `Kbd`, `ModeSwitch`, `Tabs` |
| Overlays | `Modal` (native `<dialog>`; `bare` hosts the palette), `Tooltip` |
| Signals | `SubjectId`, `Tag`, `CritBadge`, `StatusGlyph`, `Criticality`, `Owner`, `BusFactor` |
| Data | `Readout`, `ReadoutStrip`, `Coverage`, `Sparkline`, `ChangePulse`, `PulseLegend`, `DataTable`, `CellTitle`, `KeyValue` |
| Control | `DecisionGate`, `PackBudget`, `CodeBlock` |
| Layout | `Panel`, `PanelHeader`, `PanelBody`, `Label` |
| Map | `MapCanvas`, `MapLane`, `MapEdges`, `MapNode`, `edgePath` |

Helpers: `parseSubject`, `pulseLevel`, `placeTooltip`, `formatInt`, `formatCompact`, `initials`, `cx`, `token('accent')`.

Interactive components are controlled (`value` + `onChange`, `query` + `onQueryChange`) and keyboard-complete: `Tabs` uses a roving tabindex with arrow keys, `CommandPalette` is a combobox with ↑/↓/Enter/Esc, clickable `DataTable` rows activate with Enter/Space. `Modal` is controlled too: Escape, the × button and the backdrop call `onClose`; the browser traps focus and returns it to the trigger. `Tooltip` wraps one focusable element — wrap glyphs in something focusable (`tabIndex={0}`) so keyboard users get the tooltip too.

## Rules the components encode

- Meaning is never colour alone: every status and criticality has a shape, and hidden labels stay readable to screen readers.
- `crit` is reserved for criticality, blind spots and failures. `accent` marks attention: selection, focus, the primary action. Use at most one primary `Button` per panel.
- Show subjects as full `kind:id` references so they can be pasted into `map pack`.

## Develop

```bash
npm install
npm run gallery   # every component on AppMap's own map, http://localhost:5178
npm test          # vitest + Testing Library
npm run lint      # tsc --noEmit
npm run build     # dist/: ESM + .d.ts, styles.css, tokens.json
```

### Gallery on Railway

Service `ui-gallery` in the Railway project `appmap` serves the gallery: https://ui-gallery-production.up.railway.app (PRs get their own preview environment). Its settings live on the service, not in the repo, because Railway no longer accepts `railway.json`:

| Setting | Value |
| --- | --- |
| Root directory | `/ui` |
| Build command | `npm run gallery:build` |
| Start command | `npm run gallery:serve` (dependency-free Node server on `$PORT`) |
| Healthcheck | `/` |
| Watch paths | `/ui/**` |

`?theme=light` opens the gallery in the light theme.
