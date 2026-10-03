# @appmap/ui

AppMap's design system as React components styled with [StyleX](https://stylexjs.com): tokens as StyleX variables, a dark and a light theme, and typed components for the `.map/` model (schema v4): parts and zones with no stored work status, critical marks, and people as owners.

The visual spec (brand book, usage rules, previews) lives in the design-system artifact; this package is its implementation.

## Use

```tsx
import '@appmap/ui/styles.css';
import { ThemeRoot, CriticalMark, OwnerList, SubjectId } from '@appmap/ui';

<ThemeRoot theme="dark">
  <SubjectId subject="feature:map-pack" />
  <CriticalMark />
  <OwnerList people={[{ id: 'antonio', name: 'Antonio Tralice', role: 'Developer' }]} showRoles />
  <OwnerList people={[]} /> {/* no owner yet */}
</ThemeRoot>;
```

- Wrap every app (or island) in `ThemeRoot`; `theme` is `dark` (default) or `light`. Nest another root to flip a subtree.
- Load the fonts: [Geist and Geist Mono](https://fonts.google.com/specimen/Geist) (`wght@400;500;600`). The stacks fall back to system fonts.
- The build is one `'use client'` module, so Next server components can render any component directly. Helpers like `parseSubject` or `matches` become client references there: call them from client components only.
- The package ships **compiled**: `dist/index.js` plus one atomic stylesheet, `@appmap/ui/styles.css`. Apps don't need StyleX in their own build to use it.
- Every component takes `xstyle` (StyleX overrides — last one wins), plus `className` and `style` for code that doesn't use StyleX.
- React ≥ 19 is a peer dependency (components take `ref` as a plain prop); `@stylexjs/stylex` is a dependency (its tiny runtime merges styles).

## Components

| Group | Components |
| --- | --- |
| Shell | `ThemeRoot`, `AppBar`, `AppBarSpacer`, `Wordmark`, `RepoCrumb`, `SyncStatus`, `SearchTrigger`, `CommandPalette` (+ `CommandInput`, `CommandList`, `CommandGroup`, `CommandItem`, `CommandCliItem`, `CommandEmpty`, `CommandFooter`; filter with `matches`) |
| Actions & navigation | `Button`, `LinkButton`, `TextLink`, `Kbd`, `ModeSwitch`, `Tabs`, `Disclosure` |
| Overlays | `Modal` (native `<dialog>`, with `ModalHeader`, `ModalTitle`, `ModalDescription`, `ModalBody`, `ModalFooter`), `BareModal` (hosts the palette), `Tooltip` |
| Signals | `SubjectId`, `Tag`, `CritBadge`, `CriticalMark`, `Person`, `Avatar`, `AvatarStack`, `OwnerList`, `BusFactor` |
| Data | `Readout`, `ReadoutStrip`, `Coverage`, `Sparkline`, `ChangePulse`, `PulseLegend`, `DataTable`, `CellTitle`, `KeyValue`, `List`, `ListItem` |
| Control | `DecisionGate`, `DecisionList`, `PackBudget`, `CodeBlock`, `InlineCode`, `Callout` |
| Layout & text | `Panel`, `PanelHeader`, `PanelBody`, `Text` (variants `display`…`code`, tones `muted`/`faint`/…), `Label` |
| Map | `MapCanvas`, `MapLane`, `MapEdges`, `MapNode`, `edgePath` |

Helpers: `parseSubject`, `pulseLevel`, `sparkHeight`, `placeTooltip`, `formatInt`, `formatCompact`, `nameInitials`, `cx`.

Interactive components are controlled (`value` + `onChange`, `query` + `onQueryChange`) and keyboard-complete: `Tabs` uses a roving tabindex with arrow keys, `CommandPalette` is a combobox with ↑/↓/Enter/Esc, clickable `DataTable` rows activate with Enter/Space. `Modal` is controlled too: Escape, the × button and the backdrop call `onClose`; the browser traps focus and returns it to the trigger. `Tooltip` wraps one focusable element — wrap glyphs in something focusable (`tabIndex={0}`) so keyboard users get the tooltip too.

## Styling inside the package

- **Tokens** live in `src/tokens/tokens.json`. `npm run tokens` generates `src/tokens/tokens.stylex.ts` (`defineVars` for the themed `colors` and `shadows`, `defineConsts` for `space`, `radius`, `fonts`) and `src/tokens/themes.ts` (`stylex.createTheme` per theme). Naming: `ink-muted` → `colors.inkMuted`, `space-4` → `space.s4`, `radius-sm` → `radius.sm`. Don't edit the generated files — CI fails if they drift from `tokens.json`.
- **Each component** keeps its styles in a `stylex.create` block next to its markup. Shared pieces live in `src/lib`: `shared.focusRing`, `shared.visuallyHidden`, the `text` styles, segment tones, and `media.motionOk` (every animation sits behind it).
- **State for tests and tooling** is exposed as `data-*` attributes (`data-status`, `data-risk`, `data-selected`, `data-critical`, `data-missing`…) since StyleX class names are hashes. Test against those and roles, never class names.
- **Tests** live in a `__tests` folder next to what they test (`components/Tabs/__tests/Tabs.test.tsx`).
- The StyleX rules and this package's conventions are in the project skill at `.claude/skills/stylex/`; Claude Code loads it when working on `ui/`.
- The same StyleX options (`stylex.config.ts`) drive the library build, the tests and the gallery, so variable hashes always match.

## Rules the components encode

- Meaning is never colour alone: a critical mark is ▲ plus the word, decision states have a word, and hidden labels stay readable to screen readers.
- The map stores no work status, so there is no status glyph: a part is present or deprecated (hidden). Criticality is a mark (`CriticalMark`), not a level; render it only for marked subjects.
- Owners are people (`Person`, `OwnerList`: `Antonio Tralice` → `AT`). No owner is a normal state ("no owner yet"), never shown in `crit`.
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
