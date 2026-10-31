# Bloc: map vs code, round 1

2026-10-23. Bloc (`atralice/gb`) at `5f3ab04`, map schema v5.

## Setup

- **Map reader:** one agent got a copy of `.map/` only: YAML, 34 pictures and `docs/SCHEMA.md`. It got no code. It explained the app in a fixed template: users, flows, steps, server hits, redirect vs same screen, errors, and "could not tell".
  - Took 11 min and 218k tokens.
- **Code reader:** one agent got the code only (no `.map/`, no `plans/`). It wrote the ground truth in the same template.
  - Took 19 min, 232k tokens, plus 3 helper agents.
- **Canvas:** I drove the local preview of the same map (`web/.preview`) at each zoom level, the Lantern flows, Walk and Layers. The pane was 800×600, so judge readability with that in mind. The empty Surfaces level and the unfitted flow view do not depend on the size.
- Raw reports: [bloc-round-1/map-view.md](bloc-round-1/map-view.md) (477 lines) and [bloc-round-1/code-view.md](bloc-round-1/code-view.md) (1216 lines). Round 2 compares against these.

## Scoreboard

| | Map | Code |
|---|---|---|
| Pages | 32 of 37 have a door. The other 5 are the `/preview/*` pages, which have no links and no role check. The map also has 4 error/not-found screens. | 37 pages + 1 route |
| User flows | 12 in `flows/` (+19 rebuilt from arcs) | 50 |
| Actions with a success outcome | 26 of 74 | all |
| States with a trigger | 66 of 99 | all |
| Open questions in the 12 flows | 51 | — |
| Unmapped code files (`map validate`) | 81 | — |
| Menu arcs | 178 of 525 (34%) | — |

**The headline:** from the map alone, the agent got the app's shape right: roles, surfaces, the main loop, and most screens and actions. It got the *behavior between screens* wrong or unknown: what happens after a save, why a state shows, and who can really do what.

**A surprise:** the map reader found two real code bugs from inconsistencies in the map alone. The code confirms both:
1. `update-block-series-count` has no incoming arc. In the code, `updateBlockSeriesCount` has no caller outside tests.
2. `trainer-athlete-stats` arcs "Ir a entrenar" to the athlete home. The shared `PersonalRecordsCard` links to `/`, and that page bounces trainers.

So a map that is inconsistent can point at an app that is inconsistent. That is worth leaning into.

## Gaps, by cause

Each gap has one cause:
- **content:** the YAML is wrong or missing. Fix it in `gb/.map`.
- **schema:** v5 cannot say it. This is an AppMap change.
- **canvas:** the YAML has it, but the map view does not show it well.

| # | Gap | Evidence | Cause |
|---|---|---|---|
| 1 | No field tells a redirect, a client navigation, a refresh or an optimistic update apart. | 48 actions have no success arc, so "stays" and "unknown" look the same. In the code, mutations use `revalidatePath`/`router.refresh()`, and set taps are optimistic with an offline outbox. | schema |
| 2 | States have no trigger. | 33 states have no incoming arc. In the code: the 5 invite states are picked when the page loads, empty states depend on the data, and `session-end` opens after the last set. | schema |
| 3 | A control branches on a hidden condition. | `Sem`/`Día` opens the template editor *when the calendar has fewer days than the template* (`WeekOverviewTable.tsx:162`), and there are 8 more like it. | schema |
| 4 | No kind for a same-screen change (modal / drawer / tab / URL param). | The workout day has about 14 states (drawers, modals, timers, `?block=`). The map nests a few of them, and only on `athlete-day`. | schema + content |
| 5 | Role locks are wrong. | `add-payment`, `set-membership-billing` and `delete-payment` are `roles: [trainer]`, but the code lets admins call them (`assertCanManageGymBilling`). | content |
| 6 | No way to say "only some roles see this control". | The "Panel de admin" row on `/me` shows for admins only. "Renovar" shows only on expired invites. | schema |
| 7 | No way to say what a role can reach in the data. | The map cannot say that a trainer sees only linked athletes (two layers: global role + gym membership + CoachAssignment). | schema |
| 8 | No way to say "UI hides it" vs "server refuses it". | Skip reason: required in the UI, optional on the server. RPE: 6–10 in the UI, 1–10 on the server. Three editor actions check only the trainerId stamp. | schema (open question: is this the map's job?) |
| 9 | 5 of 12 flows are stale or broken. | `train-a-day` skips `session-end`. `build-a-program` skips week creation. `follow-a-program` stops before training. `sign-in` shows only the athlete branch. | content |
| 10 | 6 features are stale. | For example, "Admin → Usuarios" (no such menu), and "3 open invites" (the cap counts linked athletes). | content |
| 11 | No domain model. | "Personal program", gym, coach link and enrollment were the hardest things to rebuild. | schema (a place for it) + content |
| 12 | Facts the map did not have. | No email at all. No password reset. A login rate limit. A signed-in person can open `/invite/:token` and see the form, but the action refuses them. A trainer has no logout on mobile. Logging out while impersonating also signs the admin out. | content (some need schema: guards on actions, viewport) |
| 13 | Error causes are missing. | The code has a Spanish `userMessage` for each error. The map has only `form-error`. | content (could be extracted) |
| 14 | Cross-role effects are not drawn. | Athlete feedback → trainer alert. Trainer reply → athlete stats. Payment → athlete overdue banner. The map reader said the trainer and athlete halves "look like two separate apps". | content (the `side-effect` arcs exist) + canvas |
| 15 | The widest zoom is empty. | The Surfaces level shows 4 empty boxes with no arcs and no flows. | canvas |
| 16 | The Zones level adds little. | Zones are only titles. At whole-app zoom, the wireframes cannot be read. The map reader called zones "noise". | canvas + schema |
| 17 | Thumbnails look blank. | Pictures are 1280×800 desktop captures of a phone-first app, so at node size they are mostly empty. | content (capture setup) |
| 18 | A flow view opens tiny and off-center. | Lantern → a flow does not fit to its content until you press Walk. | canvas |
| 19 | Menu arcs and duplicates are noise. | 178 menu arcs. On `admin-home`, "Crear invitación" appears 3 times. | canvas (hide by default) |
| 20 | Twins are drawn twice. | The template and athlete week editors share a component, and so do the trainer and admin billing screens. They are modeled differently (only the admin delete has a confirm). | content + canvas (merge twins) |

**What worked:**
- `what` on actions. One line of rule ("It sends no email; the admin copies the link") beat all the arcs.
- Action → outcome branches (`log-in` → 3 homes + an error).
- `door.address` and the `check-*` guards.
- `inputs`.
- Pictures, which showed tabs, filters and banners that the YAML does not have.
- Walk mode: a linear path with guard choices at each step. It was the most readable view.

## Answers to the questions

**Which zoom levels make sense.** Use *journeys*, not *geography*. Today's levels are surfaces → zones → screens, and the evidence says the two outer levels carry almost nothing. Proposed:
1. **App:** the 3 roles and their surfaces, the guards between surfaces (bounce arrows), and the cross-role data ties (trainer week → athlete day, feedback → alerts, payment → banner). Those ties *are* the product, and today no level shows them.
2. **Flow:** one feature's path, as Walk draws it now, with error branches drawn off the main line. This replaces zones.
3. **Screen:** the picture with its states as overlays, and control → action → outcome, with inputs, error causes and the role on each control.

**Detail per level.**
- App: no actions, except the ones that cross surfaces (`log-in`, `accept-invite`, impersonate, `log-out`).
- Flow: screens, plus actions shown as small steps on the arc; errors as short side branches.
- Screen: everything, including states.

**Collapse, combine, hide.**
- Hide menu arcs everywhere. Draw the nav once as a frame.
- Dedupe arcs with the same (name, to).
- At flow level, fold a screen's own actions into a badge ("17 inline edits, autosave"). The tray work in this branch already goes this way.
- At the middle level, draw one arc per screen pair, weighted by the number of controls.
- Merge twins: one "week editor" with two doors.

**Two schema fields cover most of the table:**
- `via` on outcome arcs covers gaps 1 and 4.
- `when` on states, arcs and controls covers gaps 2, 3 and 6.

Add other fields only if round 2 still needs them.

**Server actions, redirects, happy path, errors.**
- Every action gets a success outcome, with `via: redirect | navigate | refresh | optimistic | stay`. `optimistic` also covers the offline queue on the workout day.
- Error arcs name their cause (the userMessage).
- Load-time branches (the invite page's 5 states) become door outcomes, the same as the `check-*` guards.
- Draw the happy path as the solid line, and errors as dashed side branches. The Errors layer is already there.

**Same-screen changes (SPA).**
- A state gets a `when`. Its kind (modal, drawer, tab, `?param`) can go in its title until we know that a field pays off.
- Controls that exist only in a state nest under it, as `athlete-day` already does.
- On the canvas, states are overlays on the screen at Screen zoom, never separate boxes at the wider levels.

**What different users can do.** The one-role Layers toggle is right. It needs:
- a `visible_to`/`when` on controls;
- data scope in words ("linked athletes only");
- impersonation;
- a viewport note (mobile vs desktop).

Fix the role contradictions first (gap 5). A static check could compare `roles` with each action's `runAction({auth})`.

**How a feature works / its intended flow.**
- The 12 flows cover about a quarter of the 50 real ones, and 5 of the 12 are stale. Walk is the right UI.
- What is missing: flows for the big daily jobs (skip a day, reply to a note, assign a program, impersonate), error branches in the walk, and the domain model in one place.

**Other things to figure out.**
- **Drift:** `map validate` passes while roles are wrong and flows are stale. It checks pointers, not truth. Cheap static checks could close part of this: action roles vs `runAction` auth, actions with no outcome, states with no trigger, nodes with no incoming arc.
- **The map as a bug finder:** gaps 1 and 2 above found real bugs. A "map lint" over unreachable nodes and arcs that cross a role lock is a feature.
- **Pictures:** capture at the audience's viewport (phone for athletes), and capture key states, not only screens.
- **Is the map responsible for "UI-only vs server-enforced"?** This needs a product call (gap 8).

## Next round

Same blind test, same template, same commit. Score: open questions in the 12 flows (51 now), wrong claims, and minutes.

Candidate changes, in order of cost:
1. **Content only (gb/.map):** fix the roles, flows, features and pictures. Add success outcomes and `what` to the 48 actions. This measures how much of the gap is plain upkeep.
2. **Schema (proposals in `.map/decisions/`):** outcome `via`, state `kind`/`when`, control `when`/`visible_to`, a domain-model place.
3. **Canvas:** App → Flow → Screen zoom, hide menu arcs, fit the flow view, merge twins. No answered decision sets today's zoom ladder. But D-40 "Module and zone" (answer: module-and-zone, so a zone is an area of the app map) is close. If the Zones level goes away, the zones need a new home, or a decision that supersedes D-40.

## Bloc issues found on the way (not map gaps)

The code reader found these in `atralice/gb`. They are work for the gb repo, not for AppMap. Nothing here is fixed.
- `addExerciseToBlock`, `setBlockType` and `reorderExercise` authorize on the `Session.trainerId` stamp alone. The code's own rule forbids this (`authorization.ts:108`). An unlinked trainer can still edit the ex-athlete's sessions.
- Payment actions ignore `CoachAssignment`, and `trainerId` comes from the client. Any coach in a shared gym can bill any athlete in it.
- Admin linking skips the 3-athlete slot cap.
- Unpublished programs can be assigned.
- `/preview/*` has no role check and calls real server actions.
- `/invite/:token` shows the form to a signed-in person, but `acceptInvite` always refuses them.
- The trainer stats empty state shows the athlete's "Ir a entrenar" link to `/`. That page bounces trainers.
- A trainer has no logout on mobile.
- `updateBlockSeriesCount` is dead code.
