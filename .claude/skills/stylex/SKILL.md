---
name: stylex
description: Write and review StyleX styles the way this repo does. Use whenever creating or editing React components or styles that import `@stylexjs/stylex` — anything in `ui/` (the @appmap/ui design system), its gallery, or app code consuming it — and when adding tokens, themes, animations, media queries or style props. Covers stylex.create/props, pseudo-classes, dynamic styles, defineVars/defineConsts, themes, keyframes, typing style props, and the antipatterns to avoid.
---

# StyleX

Rules for authoring StyleX in this repo. The full API guide with examples is in [reference.md](reference.md) — read the relevant section before using an API you haven't used here yet (relational selectors, view transitions, anchor positioning, `firstThatWorks`).

## Core rules

1. **Styles come only from `stylex.create()`**, applied with `{...stylex.props(...)}`. Later arguments win; pass falsy values for conditions: `stylex.props(s.base, active && s.active)`.
2. **Longhands over multi-value shorthands** (`paddingBlock`, `borderBottomWidth`/`Style`/`Color`, not `padding: '4px 8px'` or `border: '1px solid …'`). Single-value shorthands are fine. Numbers are px.
3. **`null` unsets** a property; it's also the `default` when a condition should apply only sometimes.
4. **Pseudo-classes and `@media`/`@supports`/`@container` nest inside the property value**, always with a `default` key: `color: { default: colors.inkMuted, ':hover': colors.ink }`. Never at the top level of a namespace.
5. **Pseudo-elements** (`'::placeholder'`, `'::backdrop'`, `'::selection'`) are top-level keys in a namespace. **Don't use `::before`/`::after`** — render a real element (usually `aria-hidden`).
6. **Prefer JS over structural pseudo-classes** (`:first-child`, `:last-child`, `:nth-child`): pass the index/`last` flag and apply a style conditionally.
7. **Runtime values use dynamic styles**: `width: (w: string) => ({ width: w })`, then `stylex.props(s.width(pct))`. Never build style objects inline or use `style={{…}}` for values StyleX can express.
8. **Only StyleX values inside `stylex.create`**: literals, `defineVars` / `defineConsts` imports from `*.stylex.ts` files, and `keyframes` defined in the same file. A plain `export const X = …` imported from another module is not statically resolvable and breaks compilation.
9. **`defineVars` / `defineConsts` live in `*.stylex.ts` files** with named exports only — nothing else exported from that file. Use `defineConsts` for values that are never themed (media queries, z-indices); `defineVars` only for values a theme or runtime override changes.
10. **Themes**: `stylex.createTheme(vars, overrides)` can live anywhere; apply it with `stylex.props(theme)` on a container.
11. **Don't combine `className` / `style` props with a `stylex.props()` spread on the same element** — one would clobber the other. In `ui/`, merge through the `sx()` helper instead (below).
12. **Type style props with `StyleXStyles`** (or `StyleXStyles<{…}>` / `StyleXStylesWithout<{…}>` to constrain). Put the caller's styles last so they win.

## This repo's conventions (`ui/`)

- **Tokens**: edit `ui/src/tokens/tokens.json`, then `npm run tokens`. That generates `tokens.stylex.ts` (`colors`, `shadows`, `space`, `radius`, `fonts`) and `themes.ts` (`themeStyles.dark` / `.light`, applied by `ThemeRoot`). Never hand-edit the generated files; CI fails on drift. Names: `ink-muted` → `colors.inkMuted`, `space-4` → `space.s4`, `radius-sm` → `radius.sm`, `shadow-overlay` → `shadows.overlay`.
- **Never hard-code a colour, spacing step or radius** that has a token. Colours in particular must come from `colors.*` so both themes work.
- **Component shape**: one `const s = stylex.create({...})` per file, next to the markup. Root element takes `xstyle`, `className`, `style` (`StyleProps` from `lib/sx.ts`) and spreads `{...sx([s.root, …, xstyle], className, style)}`; inner elements use plain `stylex.props`.
- **Shared styles** (import, don't copy): `shared.focusRing` on every focusable element, `shared.visuallyHidden` for screen-reader-only text, `text.*` for the type scale (`label`, `data`, `small`, `numeral`…) from `lib/styles.ts`; bar/legend fills from `lib/tones.ts`.
- **Motion**: every animation goes behind `media.motionOk` from `lib/media.stylex.ts`: `animationName: { default: null, [media.motionOk]: fadeIn }`. Define `keyframes` in the file that uses them.
- **Meaning is never colour alone**: status/criticality also get a shape or a word.
- **State for tests**: StyleX class names are hashes, so expose state as `data-*` attributes (`data-status`, `data-selected`, `data-risk`, `data-level`…) and test those plus roles — never class names.
- **Where tests live**: in a `__tests` folder next to the code under test, one file per module — `components/Tabs/__tests/Tabs.test.tsx`, `lib/__tests/format.test.ts`. Import the subject with `../Tabs.js`. Vitest only picks up `src/**/__tests/*.test.{ts,tsx}`, and the build excludes `__tests`.
- **Position-dependent styles** (dividers, edge padding): the parent passes the index down — `ReadoutStrip` and `DecisionList` set `divided` on every child after the first, `DataTable` styles its first and last cells by column index.
- **Compilation**: `ui/stylex.config.ts` holds the one set of StyleX options shared by the library build, Vitest and the gallery, so variable hashes match. Tests must compile StyleX too (`stylex.create` throws at runtime otherwise).
- **Verify** after style changes: `npm run lint && npm test` in `ui/`, then look at the component in the gallery (`npm run gallery`, both themes via the toggle or `?theme=light`).

## Review checklist

- [ ] No top-level pseudo-classes or media queries; every conditional value has `default`.
- [ ] No `::before`/`::after`, no `:first-child`/`:nth-child` where JS knows the position.
- [ ] No multi-value shorthands; no raw colours or spacing that has a token.
- [ ] No `className`/`style` next to a `stylex.props` spread (use `sx()`).
- [ ] Only StyleX-resolvable values inside `stylex.create`; `.stylex.ts` files export only vars/consts.
- [ ] Focus ring on focusables, animations behind `media.motionOk`, state exposed as `data-*`.
