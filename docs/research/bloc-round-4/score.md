# Bloc AppMap: round 4 score

Inputs: the r1, r2 and r3 accounts and scores in `docs/research/bloc-round-{1,2,3}/`, the r4 account `scratchpad/out/map-view-r4.md`, `docs/research/bloc-round-1/code-view.md`, and the code at `/Users/atralice/Projects/gb/.claude/worktrees/map-round-2`. HEAD is still 95f45f9. The r4 map is the uncommitted `.map/` in that worktree: 131 nodes, 29 flows, 68 pictures, which matches what the reader counted. `git diff --stat HEAD -- src prisma` is empty, so the code-view line numbers still hold. All paths below are relative to the gb repo.

## 1. Scoreboard

| Measure | Round 1 | Round 2 | Round 3 | Round 4 |
|---|---|---|---|---|
| Flows in `flows/` | 12 | 29 | 29 | 29 |
| Flow accounts in the report (flow files + reconstructed) | 31 (12 + 19) | 50 (29 + 21) | 51 (29 + 22) | 45 (29 + 16) |
| "Could not tell" items, all flows | 86 | 101 | 87 | 113 |
| of which in flow files / in reconstructed flows | 51 / 35 | 95 / 6 | 81 / 6 | 92 / 21 |
| Items per flow account | 2.8 | 2.0 | 1.7 | 2.5 |
| Items per flow file | 4.3 | 3.3 | 2.8 | 3.2 |
| The 12 flows that existed in round 1 | 51 | 39 | 39 | 42 |
| Wrong claims (the code contradicts the claim) | 3 | 1 | 0 (3 near-misses) | 0 (2 near-misses) |
| Correct non-obvious claims that I spot-checked | 12 | 25 | 34 | 36 |
| Only items that end in "?" | – | – | 82 | 102 |

Counting rule (the same as r2 and r3): one bullet under "Could not tell" is one item. For an inline "Could not tell:" line in a reconstructed flow, each listed question is one item, with or without a "?". A plain statement in that line is not an item. So R9 "a new trainer cannot pre-set a fee" and R11 "there is no delete" do not count. The r4 inline items are: R1 2, R2 2, R3 2, R4 1, R5 2, R6 3, R7 1, R8 2, R9 1, R10 1, R11 1, R13 1, R15 2 (21 in total). R12, R14 and R16 have none. The "?"-only row counts the bullets that contain a "?" (83) and the "?" marks in the inline lines (19).

Per shared flow (r1 → r2 → r3 → r4):
- sign-in 5→3→5→4, onboarding 6→2→5→5, invite-a-user 3→4→4→4, manage-a-user 5→2→3→3
- manage-exercises 3→1→1→1, add-an-exercise 4→4→2→2, build-a-program 3→4→3→4, program-a-week 4→4→2→4
- record-a-payment 4→2→3→3, follow-a-program 3→5→3→4, see-progress 4→4→2→3, train-a-day 7→4→6→5

Round 4 is worse on every ratio. Round 4 also rebuilt fewer flows: 16 reconstructed flows, against 22 in r3. So read the per-account row, not the total. Two things push the count up, and the map did not get worse:

- **Owner-intent questions went from 4 to 18.** The word "intended" appears 12 times, against 4 in r3 (`grep -o -i intended`, the same count on both files). The map now states more gaps as plain facts: the slot bypass "4 / 3", the trainer with no log-out on a phone, the unpublish trap, the mesocycle length that nothing checks, a template change that does not reach the copy. The reader asks "Is that intended?" about each one. Only Toni can answer these questions. Nothing in the gb `.map/` marks them as open, because the gb map has no `decisions/` folder.
- **About 29 items are already answered in the same line, or by the map.** For example: sign-in Q2 (two hops), accept-a-coach-invite Q2–Q3, follow-a-program Q2–Q3, impersonate Q2–Q4, edit-an-athlete-week Q1, Q2 and Q4, R2 "dead Entrenar buttons". In R2, `check-today.yaml` already says that a followed program must not be archived. In r3 this group had 9 items.

My split of the 113 r4 items (approximate):

| Type | r3 (of 87) | r4 (of 113) |
|---|---|---|
| The code has the answer, so the fix is content only | ~65 | ~54 |
| Needs a schema field | 9 | ~12 |
| Owner intent: only a person can answer | 4 | ~18 |
| Already answered by the map or by the reader in the same line | 9 | ~29 |
| **Fixable by the map (content + schema) per flow account** | **1.45** | **1.47** |

So the part of the map that can be fixed is flat between r3 and r4. The reader of r4 got the facts and then asked whether the facts were intended. On the 12 shared flows the count also stayed about flat (39 → 42). The new questions are narrower again: the messages, the counters, and how the screens look.

The r3 near-misses in r4:
- `create-trainer-invite` ("from anyone"): fixed. The reader now says "an open athlete invite for that email from anyone".
- `start-impersonate` (the landing page): fixed. The reader now says "[redirect] to the role home".
- Toni in the pictures: only partly fixed. See section 2, contradiction 10.

Round 4 correct non-obvious claims that I checked (36):
1. Each role gets its own redirect after login. An athlete goes to `/` and then on, so there are two hops (src/lib/auth/roleLanding.ts; src/lib/auth/actions/login.ts:51; src/app/(athlete)/page.tsx:29-47).
2. A signed-in person who opens /login lands on `/`, also an admin (src/middleware.ts:28-30).
3. The trainer invite refusals: the slot cap, a pending athlete invite from anyone, a trainer account, and "Ya entrenás a este atleta" (src/lib/trainer/actions/createTrainerInvite.ts:31-63).
4. At the cap, the button says "Sin slots disponibles" (TrainerInvitesClient.tsx:121).
5. The admin invite refusals: a pending invite with the same email and role, or an existing user (src/lib/admin/actions/createInvite.ts:30-48).
6. Accepting an invite:
   - the name has at most 100 characters, and the password has 8 to 72;
   - a signed-in person is refused with "Ya tenés una sesión iniciada…";
   - a trainer account is refused before the password check (src/lib/auth/actions/acceptInvite.ts:30-34, 49-55, 97-113).
7. An admin can accept a coach invite in the app (src/lib/athlete/actions/acceptPendingTrainerInvite.ts:31).
8. After the athlete leaves, the former coach can still open the template editor of the personal program by its address. `getProgramWeek` checks only the gym (src/lib/programs/getProgramWeek.ts:16-27).
9. Network failures and server refusals take two paths. A network failure goes to the offline queue. A server refusal rolls back the pills and shows the banner (src/lib/workouts/useSetActions.ts:28-46; src/components/workout/useSetCompletion.ts:236-241).
10. "Guardar" in the set drawer also marks the open sets before it as done (src/lib/workouts/actions/logSetCompletingPrevious.ts:25,85).
11. The day-end dialog offers RPE 6 to 10 and a feeling of 1 to 5 (SessionEndModal.tsx:30; submitSessionFeedback.ts:12-13).
12. `?picker=open` opens the day picker. A hold works on a day and on a week (WorkoutViewer.tsx:151; DayPickerDrawer.tsx:266, 307).
13. A substitution:
    - the card shows "en vez de <planned exercise>", and "Volver al prescrito" undoes it;
    - it is not optimistic: an error shows in the banner, and then the page refreshes (ExerciseCard.tsx:106; AthleteExerciseMenu.tsx:32-36; WorkoutViewer.tsx:215-227, 456-468).
14. The stats tabs are Resumen, Cuerpo and Calendario. Resumen is the default (src/app/(athlete)/stats/page.tsx:86, 101-119).
15. The new-program form fields and "Crear y armar semanas", and a client navigation to the program page after create (CreateProgramForm.tsx:45, 73-141).
16. A new week made from the athlete page opens the template editor (AddProgramWeekForm.tsx:142).
17. A personal program page redirects to the athlete page. "Abrir calendario" shows until the first copy (src/app/trainer/programs/[programId]/page.tsx:47-48, 214).
18. "Quitar" deletes only the copies that did not start (cancelEnrollment.ts:66-73; isCopyStarted.ts:9-12).
19. The week start can change only on the last week, and the date snaps to a Monday (trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:63-68; WeekStartDateField.tsx:9).
20. An EMOM block refuses a series count (updateExerciseSeriesCount.ts:46-51).
21. Notes and rest times go through the save queue. Per side, series and add save at once (useWeekDetailActions.ts).
22. The athlete profile has a session length of 60 or 75, and the error "Ese atleta no es tuyo" (AthleteProfileCard.tsx:17; updateAthleteProfile.ts:32).
23. The payment statuses:
    - "Vence pronto" starts 7 days before the due date;
    - then "Pendiente", and after the 5-day grace "Vencido" (cycle.ts:39-42; PaymentStatusBadge.tsx).
24. "Monto inválido" is a browser check. "Sin membresías" shows with no athletes (GymBillingForm.tsx:41; BillingRosterTable.tsx:22).
25. The admin Inicio shows at most 5 pending invites (src/app/admin/page.tsx:22, 62).
26. The admin user-form refusals: your own role, the last admin, a user with links, and a duplicate email (updateUser.ts:56-106).
27. Impersonation:
    - it refuses yourself, and it refuses a second start while it is active;
    - it lands on the role home, and "Salir" goes to /admin (startImpersonate.ts:34-64; stopImpersonate.ts:29).
28. The global exercise refusals: a duplicate name, "in use", and "copied by a trainer". "Crear" is off while the name is empty (createGlobalExercise.ts:49; deleteExercise.ts:33-47; AdminExerciseList.tsx:137).
29. The admin invite row shows " · vencida" and "Renovar" (InvitesClient.tsx:230, 270).
30. Archive then opens /trainer/programs with a client navigation (ArchiveProgramButton.tsx:58).
31. On Hoy, "Entrenar" opens the new day with a client navigation, and "Saltear" refreshes the page (ProgramPickerCard.tsx:74-76).
32. The overdue banner shows only on the day page (src/app/(athlete)/[week]/[day]/page.tsx:97).
33. The impersonation banner is in the root layout, on every page, and it is red (src/app/layout.tsx:49; ImpersonationBanner.tsx:23).
34. The offline queue tries again every 30 s (OutboxSync.tsx:11, 34).
35. The root error page reports to Sentry (src/app/error.tsx:15). The admin and trainer error pages do not.
36. A trainer cannot open the athlete app, and a person who is not a trainer cannot open the trainer app ((athlete)/layout.tsx:14; trainer/layout.tsx:16). Also, a roster row opens the Panel (AthletesTable.tsx:124), only an admin sees "Panel de admin" on Perfil (`user.role === "admin"`, (athlete)/me/page.tsx:59-66), and the trainer side has no delete for an exercise (no such action in src/lib/trainer/actions).

## 2. Wrong claims in round 4

No r4 claim about app behavior is contradicted by the code. There are two near-misses. I did not count them, as in r2 and r3.

1. **§3.4 onboarding, Q3:** "the trainer reached 3 linked athletes … The accept fails, but the person can do nothing: the error page tells them to 'ask the admin'."
   - Code: the accept action fails on the form, with "Este entrenador no tiene lugares disponibles. Pedile una invitación nueva." (`TrainerSlotsFullError`, src/lib/invites/claimTrainerInvite.ts:18-22, thrown by `assertTrainerHasSlot` in the new-user branch at acceptInvite.ts:156, and at line 125 for an existing account). The "ask the admin" text is only on the invalid, revoked and expired pages.
   - Cause: `reader`. The reader listed this error correctly under `invite.form-error` in the same section. `nodes/accept-invite.yaml` lists the failure but does not give the message. If you add the message, this misreading cannot happen.
2. **§3.1 step 3 and §2:** with no followed program, "a further [redirect] to the next open day … or to /week."
   - Code: there is a third case. When the week is done, `/` shows the week-complete screen and does not redirect (src/app/(athlete)/page.tsx:35-45).
   - Cause: `reader`. `nodes/check-today.yaml` says it, and it has an arc to `athlete-today.week-complete`.

Section 5, "Contradictions or staleness". The bucket is one of: map (the map is wrong or incomplete), code (the code is inconsistent), reader (the reader misread), or none. Tally: map 6 (#1, #2, #3, #5, #9, #10), code 2 (#7, #8), reader 1 (#6), none 2 (#4, #11). The two near-misses above are reader.

| # | Bucket: verdict | Evidence and cause |
|---|---|---|
| 1 | map: incomplete, not wrong | The code shows the state that the flow names. `create-program` pushes to the program page, and that page shows no-weeks (CreateProgramForm.tsx:45). `/` redirects to /week, and that page shows no-workouts (page.tsx:47; week/page.tsx:40-47). An arc cannot say "this state, when there is no data". Cause: `schema` (no `when` on an arc or on a state). |
| 2 | map: incomplete | "Salir" is in the root-layout banner on every page (src/app/layout.tsx:49). The map has one arc, from `athlete-today`. Cause: `schema` (no global controls). |
| 3 | map: the wording is ambiguous | The preview pages have no role gate (src/app/preview/layout.tsx; week-editor/page.tsx has no check). The "refusal" comes from the server actions (`auth: "trainer"`): a non-trainer is refused by role, and a trainer gets "not found" for the fake ids. Cause: `content`, `nodes/preview-week-editor.yaml`. |
| 4 | none: not a contradiction (the reader said so too) | A login uses the role home (roleLanding.ts). A signed-in person who opens /login goes to `/` (middleware.ts:28-30). The code is consistent. |
| 5 | map: correct but incomplete | `createGlobalExercise` calls the trainer `createExercise` (src/lib/admin/actions/createGlobalExercise.ts:13). `updateTrainerExercise` lets an admin pass (src/lib/trainer/actions/updateExercise.ts:41), but no admin screen calls it. The admin UI uses `src/lib/admin/actions/updateExercise.ts`. `roles` gives the server lock, not a path in the UI. Cause: `content` (say "internal reuse; no admin screen reaches update-exercise") and `schema` (no relation for an action that calls an action). |
| 6 | reader: half-misread | The code has a singular text and a plural text (OverduePaymentBanner.tsx:20-21). The reader's "or a variant" was right. Cause: `content` nit. Name the arc "Tenés un pago vencido / pagos vencidos con <coach>". |
| 7 | code: a dead path; the map is right | `GymMemberRole.coach` is read but never written. The payment checks still allow it. This needs a proposal: remove the role or build a path to it. |
| 8 | code: inconsistent; the map is right | The banner text "un cambio en la plantilla se copia acá" has no code behind it. This has been an open item since r2. It needs a decision proposal, not more prose. |
| 9 | map: the prose is right, but the graph says too much | The TabBar has no log-out (AppSidebar.tsx:91, 175-188). But every trainer node has a "Cerrar sesión" menu arc. Cause: `schema` (no viewport tag on an arc). |
| 10 | map: incomplete; the strongest near-miss | `sources/database.yaml` says "The seed links the trainer Toni to himself as an athlete". The seed also links Solange → Toni and Toni → Amani (prisma/seed.ts:298-301). `linkTrainerAthlete` would refuse a trainer as an athlete (linkTrainerAthlete.ts:52). So the "Toni" in Solange's roster and the trainer "Toni" are one user, and both come from the seed. Cause: `content` in `sources/database.yaml`, plus `schema` (pictures have no "which user, which seed state"). |
| 11 | none: not about the map | The seed uses real-looking personal email addresses for two users (prisma/seed.ts:246-261), and the pictures show seed data. Change the seed to fixture addresses, or make the pictures again. |

## 3. What is left

### 3.1 Content fixes, ranked (questions closed in brackets)

1. **Record the owner-intent facts as decision proposals.** [~18] Today the map states each one as a spec, so the reader asks "Is that intended?". The gb map has no `decisions/` folder. Add one proposal per question, and name it in the `what` of the node:
   - the trainer has no log-out on a phone;
   - the account path needs a sign-out, but the in-app path needs nothing;
   - after a leave, the personal program stays and can still be edited;
   - nothing checks the mesocycle length;
   - the "Copia de" banner;
   - a reply works only on a set note and cannot change;
   - a second payment for the same month replaces the first;
   - the admin cannot set the gym fee;
   - the link list has no search;
   - an admin link or renew can bring a trainer over 3 slots;
   - an email change keeps the old sessions;
   - a global edit has no duplicate check, and it accepts trainer ids;
   - a failed revoke opens the full error page;
   - an unpublish traps the followers;
   - only the last week can get a new start date.
2. **Messages and limits for accounts and invites.** [sign-in Q3–Q4, join Q2–Q3, onboarding Q3 = 5]
   - `nodes/log-in.yaml`: "The email is lowercased. The rate-limit text is 'Demasiados intentos. Esperá unos minutos y probá de nuevo.', and the form stays open" (login.ts:31; rateLimit.ts:19).
   - `nodes/accept-invite.yaml`: "A wrong password here uses the same count per email as login" (acceptInvite.ts:112). Also give the trainer-account message and the full-trainer message, which both show on the form.
3. **The program lifecycle for the athlete.** [follow-a-program Q4, R4, R2 ×2 = 4]
   - `nodes/athlete-programs.yaml`: "A published program that a trainer assigned shows here with 'Dejar de seguir'. An unpublished one does not show."
   - `nodes/archive-program.yaml`: "Hoy drops the card at once. There is no unarchive."
4. **Unlink and re-link.** [R13, leave Q2 = 2] `nodes/admin-unlink-trainer-athlete.yaml`: "Same unlink as leave-trainer (unlinkPair): the personal program and its enrollment stay." In `nodes/leave-trainer.yaml`, add: "A re-link in the same gym reuses the old personal program" (ensurePersonalProgram.ts findFirst).
5. **What "done" counts for.** [train-a-day Q2, Q5, skip-a-day Q4 = 3] In `nodes/athlete-day.yaml` or `nodes/submit-session-feedback.yaml`, list the places that read a closed or all-skipped day: Continuar, program progress, the week picker. Add: "A recover removes the skip row from the Panel, because the Panel computes its alerts from data" (computeDashboard.ts; inferred).
6. **The seed facts.** [§2 Toni, §5 #10 = 2] `sources/database.yaml`: "The seed links Toni as an athlete of Solange and of himself. Toni also coaches Amani. It is one user."
7. **Small screen facts.** [about 8]
   - `athlete-stats`: the day card has only a close link, and there is no link to the day (DayDetailCard.tsx:62). Also say where the range toggle is, and what an empty tab shows.
   - `substitute-exercise`: the list has a search (SubstituteExercisePicker.tsx:57).
   - `trainer-athlete-week`: "Descanso propio" sets the block rest (or 90 s) as an autosaved override, with no dialog (ExerciseRow.tsx:153-163).
   - `trainer-invites`: at the cap, the button is off and says "Sin slots disponibles".
   - `trainer-error`: it does not report to Sentry.
   - `flows/invite-a-user.yaml`: add the `admin-invite-message` step.
   - `preview-week-editor`: change the wording (section 2, #3).
   - Arc names: "Visto" (the dismiss arc still uses the aria-label), and the overdue banner arc (section 2, #6).

### 3.2 Schema gaps, ranked (r4 questions closed)

1. **`when` and `via` on arcs, and on data-chosen states.** About 5: onboarding Q1, skip-a-program-day Q1, build-a-program Q1, program-a-week Q1, edit-pair-payments Q2. It also fixes §5 #1. This is the reader's top request for the fourth round in a row (r4 top-10 #1–#3).
2. **State presentation** (modal, drawer, menu, inline, confirm). About 4: change-an-exercise Q1, R6 (dialog or autosave), R8 "Vistos", sign-out Q2.
3. **Global layout controls** (the banner and the nav, once per surface). 2: impersonate Q1, follow-a-program Q1. It also fixes §5 #2, and it removes 178 of 680 arcs (26%).
4. **Per-role branches in flows.** 2: sign-in Q1, the trainer end of invite-a-user.
5. **Picture metadata, and a picture for each state.** 2: skip-a-day Q1, Toni. It also explains §5 #10.
6. **A viewport tag on arcs.** 1, plus §5 #9.
7. **`runs: server | browser | route | loader` on actions.** No question depends on it, but the reader's top-10 #4 asks for it. It is low priority.
