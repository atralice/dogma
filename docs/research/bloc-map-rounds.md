# Bloc: map vs code, rounds 1 to 4

2026-10-23. Bloc (`atralice/gb`), code at `5f3ab04` in every round. The map is on the gb branch `map/round-2-content`; the canvas changes are on the appmap branch `claude/map-readable-layout`.

## The test

Each round, one agent explained Bloc from the map alone: the YAML, the pictures and `docs/SCHEMA.md`, with no code. A second agent then graded that account against the code (`bloc-round-1/code-view.md` plus the code itself). Between rounds, agents fixed the map content, and I changed the canvas.

## Content: what the blind reader got right

| | Round 1 | Round 2 | Round 3 | Round 4 |
|---|---|---|---|---|
| Flow files / flow accounts | 12 / 31 | 29 / 50 | 29 / 51 | 29 / 45 |
| Open questions per flow account | 2.8 | 2.0 | 1.7 | 2.5 |
| ...of which the map could answer | | | 1.45 | 1.47 |
| Owner-intent questions ("is that intended?") | | | 4 | ~18 |
| Wrong claims | 3 | 1 | **0** | **0** |
| Correct non-obvious claims, checked in code | 12 | 25 | 34 | 36 |

Round 4 tested the last content pass. Its raw count went up because the map now states the odd behaviors plainly, and the reader asks "is that intended?" about each one. The part the map can answer is flat (1.45 → 1.47). **Content has reached what schema v5 can say.** What is left is owner decisions and one schema field (below).

From round 2 to round 3, the open questions changed kind. Round 2 asked about the app ("does a new athlete land on Hoy or on the empty week?"). Round 3 asks about polish and intent ("does the form keep the email?", "is that intended?"). The map now answers the app questions.

What made the difference, in order:
1. **A `what` on every action**: the rule it enforces, what the screen does after, and why it fails.
2. **The domain model in `sources/database.yaml`**: gym, coach link, personal program, enrollment, invite, payment. "Personal program" was the concept round 1 could not rebuild.
3. **Door checks for load-time states.** The invite page's 5 states, `/`, `/week` and the day page each got a check node.
4. **Side-effect arcs between roles.** Feedback, skips and notes reach the trainer's Panel; payments reach the athlete's coach page. Round 3 used these 19 arcs to describe the main loop.
5. **Roles that match the server**: payments and the exercise actions are also open to admins.
6. **Flows for the daily jobs**: 12 → 29.

After round 3, one more content pass (61 edits) applied the round-3 grader's fixes. It added an admin invite message node, page-load checks for the 404s of three trainer screens, the real rate-limit rule, and the skip reasons. Round 4 tested it.

## Canvas: what changed

| | Before | After |
|---|---|---|
| Crossings (all arcs) | 793 (198 arcs) | 246 (230 arcs, with the account page) |
| Arcs from one surface to another | most of the long lines | 0 |
| Arcs over a card (as drawn) | 10 | 0 |
| Places on top of each other (cards, names, copies, dots) | not measured | 0 |
| Shape (width / height) | 0.61, a tall strip | 1.22 |

Numbers are from `web/scripts/layout-metrics.ts`. Its arcs are straight lines between ports, so it compares layouts; it does not measure the exact curves.

1. **Copies for far places and shared actions.** An action that two surfaces start (trainer and admin billing) gets a copy of its dot in the second surface. An arc to another surface, or to an error page that many screens share, lands on a small copy next to where it starts. This is the brief's own rule ("the map can draw a node more than one time, so that the layout does not turn around it"). It removed the lines that crossed the whole map.
2. **Surfaces side by side.** With no lines between them, each surface is packed in rows in the order that login leads to them: Sign-in, Athlete, Trainer, Admin. Each role reads as its own app.
3. **The far zoom shows how the roles connect.** It draws one arc for each pair of surfaces, from main door to main door, with the number of ways on it, as reader 3 asked for. Before, it was 4 empty boxes.
4. **One role at a time.** The places and surfaces that the chosen role cannot open are dark, so that role's app stands out.
5. **Phone screens are tall cards (D-71).** A surface has `view: phone | desktop`. Athlete and Sign-in are phone apps, and the map shows it.
6. **A phone and a desktop picture for each screen (D-66).** `picture: { phone, desktop }`. The card shows the intended view; the details show both.
7. **An action that can only fail stays in the tray (D-67).** Its tray row says "can fail: Error". The week editors lost about 20 dots and their long lines.
8. **Fewer crossings in each column.** Sweeps order the cards of a column by the places they join, and keep an order only when the surface crosses less: 338 → 262.
9. **Arcs go around cards.** A line that would cross a card bends over or under it, or bends near one end, whichever crosses nothing.
10. **Zoom keeps the map on the screen.** The far step leaves room for the surface names. A step does not leave half the screen empty.

Screens: `bloc-round-3/s-athlete.png`, `s-athlete-profile.png`, `s-trainer.png`, `s-trainer-athlete.png`, `s-admin.png`, `s-pay.png` (each app at screen zoom, under its own role), `bloc-round-1/whole-before.png`, `bloc-round-3/whole-after.png`, `far.png`, `zones.png`, `screens.png`, `role-trainer.png`.

## Answers to the round-1 questions

- **Zoom levels:**
  - Far: the apps and how they connect.
  - Zones: the areas of one app, with device-shaped cards.
  - Screens: pictures, arcs and trays.
  - Readers 1 to 3 each asked for this independently.
- **Arcs:**
  - Copies for anything far.
  - Trays for anything that stays on the screen.
  - Menu lines only from the selection.
  - One aggregated arc per pair of surfaces when far.
- **Server actions and redirects:** prose in `what` carried us to 0 wrong claims. A field for how an outcome happens (redirect, navigation, refresh, optimistic) is still the most requested schema change, in all three rounds.
- **Same-screen changes:** states, plus the tray. A field for the kind of state (modal, drawer, tab, URL) is still asked for.
- **Roles:** dark for what the chosen role cannot open, roles that match the server, and copies that show where one role's action lands in another's app.
- **How a feature works:** the flows and Walk. 29 flows now, and Walk asks at each fork which way to go.

## Open decisions

- **D-71 "The intended view of a screen".** Proposed: `view` on the surface, and a screen can override it.
- **D-66 "A phone and a desktop picture of one screen".** Proposed: `picture` is a path or `{phone, desktop}`.
- **D-67 "An action that can only fail also goes in the tray".** Proposed: tray-with-errors.

## Bloc issues found on the way (not map gaps)

Not fixed. Each one needs your call:
- **Weak server checks:**
  - Week-editor actions trust the `trainerId` stamp alone.
  - Payment actions ignore `CoachAssignment`.
  - Admin link and renew skip the 3-slot cap.
  - `/preview/*` has no role check.
- **The athlete keeps programs they should lose:**
  - A coach the athlete left still shows on Hoy, because the personal-program enrollment stays active.
  - An unpublished program stays on Hoy.
- **Copy that does not match the code:**
  - The "a change in the template copies here" banner has no code behind it.
  - `/invite/:token` shows a form to a signed-in person that the action always refuses.
- **Wrong links and dead code:**
  - Trainer stats "Ir a entrenar" bounces trainers.
  - `updateBlockSeriesCount` is dead code.
- **Error handling:**
  - A duplicate exercise name, and failed revoke, unlink or delete-payment calls, go to the error page with no reason.
- **Found in the last pass:**
  - A former coach can still edit the personal template after the athlete leaves, and the athlete gets the changes.
  - After an unpublish, followers cannot stop following.
  - An admin invite to an email that has an account shows a form that always fails.
  - A program-day skip with no reason also drops the note.
  - Logout while impersonating signs the admin out with no warning.

## Still open

- **A `via` and `when` field** on outcomes and on states that depend on data. All four readers asked for it, and it would close about 5 open questions per round.
- **About 18 owner-intent questions** (see `bloc-round-4/score.md`). Each is a decision for Toni about Bloc's behavior, not a map gap.
- **The seed uses real-looking personal emails**, and they show in the screenshots.

- A field for how an outcome happens, and for the kind of a state. Each would close about 5 open questions.
- Which user and which data each picture shows.
