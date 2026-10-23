# Bloc AppMap: round 3 score

Inputs: `docs/research/bloc-round-1/map-view.md` (r1), `scratchpad/out/map-view-r2.md` (r2), `scratchpad/out/map-view-r3.md` (r3), `scratchpad/out/score-r2.md` (counting rules), `docs/research/bloc-round-1/code-view.md` (code view), and the code at `/Users/atralice/Projects/gb/.claude/worktrees/map-round-2`. HEAD is still 95f45f9 (the r2 commit). The round-3 map is the uncommitted `.map/` in that worktree (`git diff --stat 95f45f9 -- .map`: 93 files changed, 58 of them YAML). `git diff --stat 95f45f9 -- src prisma` is empty, and src has not changed since 5f3ab04, so code-view line numbers are still valid. All paths below are relative to the gb repo.

## 1. Scoreboard

| Measure | Round 1 | Round 2 | Round 3 |
|---|---|---|---|
| Flows in `flows/` | 12 | 29 | 29 |
| Flow accounts in the report (flow files + reconstructed) | 31 (12 + 19) | 50 (29 + 21) | 51 (29 + 22) |
| "Could not tell" items, all flows | 86 | 101 | 87 |
| of which in the flow files / in reconstructed flows | 51 + 35 | 95 / 6 | 81 / 6 |
| Items per flow account | 2.8 | 2.0 | 1.7 |
| Items per flow file | 4.3 | 3.3 | 2.8 |
| Same count, the 12 flows that existed in round 1 | 51 | 39 | 39 |
| Wrong claims (the code contradicts the claim) | 3 | 1 | 0 (3 near-misses, not counted) |
| Correct non-obvious claims that I spot-checked | 12 | 25 | 34 |

Counting rule (same as r2): one bullet under "Could not tell" = one item. Inline "Could not tell:" lists in the reconstructed flows count one item per listed question, with or without a "?" (r2 counted R7 the same way). r3 inline items: R1 2, R2 1, R5 2, R7 1 = 6. The R3 question "Does Hoy still show an archived program?" is not under a "Could not tell" label and is answered in the same line, so I did not count it. If you count only sentences that end in "?", r3 has 82 (1.6 per account).

Per shared flow (r1 → r2 → r3): sign-in 5→3→5, onboarding 6→2→5, invite-a-user 3→4→4, manage-a-user 5→2→3, manage-exercises 3→1→1, add-an-exercise 4→4→2, build-a-program 3→4→3, program-a-week 4→4→2, record-a-payment 4→2→3, follow-a-program 3→5→3, see-progress 4→4→2, train-a-day 7→4→6.

What the flat 39 hides:
- The r2 questions on the shared flows are answered in r3: the personal-program rule on Hoy, the copy week and day rule, the save queue, the payment defaults, the invite name and password limits. The reader now uses them as facts.
- New questions took their place, and they are narrower: UI polish (can the email change on the invite page, does the form keep the email), offline timing (does "¡Listo!" open while changes wait), and owner-intent questions ("Is that intended?").
- Some new questions come from new map text. `flows/sign-in.yaml` says the form refuses the email "for some minutes", and that phrase made sign-in Q1. In train-a-day, two node texts describe the same exercise tap, and that made Q5.

My split of the 87 r3 items (approximate):
- About 65 have an answer in the code and need content only.
- 9 need a schema field: arc outcome or condition, viewport, global controls, state presentation, picture metadata.
- 4 are owner-intent questions that only a person can answer: assign-a-program Q1, manage-a-user Q2, edit-a-global-exercise Q1, link Q2.
- 9 are already answered by the map or by the reader in the same line: sign-in Q5, invite-a-user Q4, leave Q4, follow Q2, see-progress Q1, record-a-payment Q1 (`add-payment.yaml` already says " · pagado"), edit-pair-payments Q1, edit-an-athlete-week Q3, R5 undo.

Round 3 correct non-obvious claims that I checked (34):
1. 10 tries in 15 minutes per email, also with the right password (src/lib/auth/rateLimit.ts:8-24).
2. A signed-in admin who opens /login lands on the athlete home (src/middleware.ts:28-30).
3. A trainer cannot log out on a phone (src/components/ui/AppSidebar.tsx:91,175-188).
4. A new invited athlete lands on the empty /week because the personal program has no week (src/lib/programs/getFollowedPrograms.ts:39-41; src/app/(athlete)/page.tsx:47).
5. Only the used-invite page links to /login. The invalid, revoked and expired pages have no link (src/app/invite/[token]/page.tsx:27-69).
6. The existing-account path refuses an admin-made invite (src/lib/auth/actions/acceptInvite.ts:90-95).
7. Leave a coach:
   - the membership is suspended only on the last link (src/lib/gym/removeCoachAthleteLink.ts:12-52);
   - the personal enrollment stays;
   - a client navigation opens /me/coaches;
   - a failure goes to the root error page (LeaveTrainerButton.tsx:17-46).
8. An unlinked athlete gives three results. The Programa tab shows "Sin entrenamientos", Panel shows the trainer error page, and the week editor gives a 404 (src/app/trainer/athletes/[athleteId]/page.tsx:39-55; getAthleteDashboard.ts:197-201; week/[weekNumber]/page.tsx:47).
9. The pick errors include "Esta semana ya tiene 7 días" (src/lib/programs/actions/materializeProgramSession.ts:137-141).
10. A program-day skip makes a copy with all sets skipped. Hoy refreshes, and the Panel shows "Salteó el día · <reason>" (materializeProgramSession.ts:188-206; ProgramPickerCard.tsx:72-75; src/lib/dashboard/computeDashboard.ts:284-296).
11. A tap marks this set and the open sets before it (src/components/workout/useSetCompletion.ts:253-273).
12. "¡Listo!" does not open for an all-skipped day (src/components/workout/WorkoutViewer.tsx:311-315).
13. "Ahora no" also closes the day (SessionEndModal.tsx:47-69; submitSessionFeedback.ts:21-46).
14. EMOM writes skip the offline queue, and a failure reaches the root error page (EmomTimer.tsx:62-74).
15. The offline queue drops a change when the server refuses it, or when it is more than 48 hours old (src/lib/workouts/outbox.ts:186-198).
16. A day skip is not optimistic, and the picker stays open and reloads (skipSession.ts; DayPickerDrawer.tsx:194-216).
17. A week skip shows as skipped-exercise rows on the Panel for days up to today (computeDashboard.ts:270-336).
18. Substitute:
    - the list has the coach library, the gym library and the global library;
    - an exercise from outside them fails with "Ese ejercicio no está disponible" (searchExercisesForAthlete.ts:25-79; substituteExercise.ts:56-73);
    - the week editor shows "Hizo:" (ExerciseRow.tsx:165-172).
19. The stats keys are `?tab`, `?cuerpo`, `?month`, `?day` and `?range`, and the day detail is a card (src/app/(athlete)/stats/page.tsx:59-346).
20. The create-program errors: name empty or too long, a mesocycle with no week count (createProgram.ts:13-31).
21. The Atletas section shows only when the program has weeks, and the server checks neither weeks nor publish (programs/[programId]/page.tsx:155-225; assignProgramToAthlete.ts:30-102).
22. A week header opens the template editor while the calendar has fewer days than the template (getAthleteOverview.ts:210-213).
23. The save queue (src/hooks/useSaveQueue.ts:11-20,78-90,120-128):
    - it saves 0.8 s after the last change;
    - a failure retries after 2 s and 5 s, then stops;
    - the next change tries again.
24. updateSets writes only the planned values (updateSets.ts:12-25).
25. No code copies a template change into an athlete copy. `sourceSessionId` is used only by reads, materialize, cancelEnrollment and deleteProgramWeek (grep of src/lib).
26. "Responder" shows only while the alert is unanswered, and a reply does not dismiss the alert (AlertRow.tsx:62; dismissAlert.ts).
27. The payment form error shows at the top of the page, also while the window is open (AthleteBillingClient.tsx:132).
28. The admin pair-payments "Volver" always opens the trainer page (admin/payments/[trainerId]/[athleteId]/page.tsx:27).
29. An admin cannot set the gym fee: GymBillingForm is used only on the trainer side.
30. An admin link skips the 3-slot cap (linkTrainerAthlete.ts; claimTrainerInvite.ts:42-50).
31. The last-admin guard cannot be reached from the UI (updateUser.ts:63-78).
32. Impersonation:
    - it redirects to the home of the target role;
    - the cookie lasts 7 days;
    - only log lines show the admin (startImpersonate.ts:54-64; logger.ts:4-7).
33. Renew and revoke:
    - a renew keeps the token, sets 7 days and does not check slots (extendInvite.ts:23-56);
    - a failed revoke reaches the admin error page;
    - a revoke of an invite that is not pending does nothing and shows nothing (revokeInvite.ts:21-26; InvitesClient.tsx:110).
34. On Panel and Progreso, "Volver" opens the Programa tab, not Atletas. The reader thought it "reads like an error", but the code does this (dashboard/page.tsx:52; stats/page.tsx:39).

I also checked these r3 claims, which are correct but less surprising: the EMOM confirm and 5–90 minute steps (BlockTypeControl.tsx:31-60); delete-week also deletes logged sets; "Ir a entrenar" bounces to Atletas (PersonalRecordsCard.tsx:29); no fee form with no athletes (getBillingRoster.ts:65); the CSV 401; the queue triggers and its 200 cap; the previews call real actions; admin-error does not report to Sentry.

## 2. Wrong claims in round 3

No r3 claim about app behavior is contradicted by the code. Three near-misses (not counted, as in r2):

1. **Onboarding, Errors:** "Create the invite → `trainer-invites.form-error`, when … any trainer already has an open invite for that email."
   - Code: the check is any pending, unexpired *athlete* invite for that email, from anyone. An admin-made athlete invite blocks it too (src/lib/trainer/actions/createTrainerInvite.ts:35; src/lib/invites/findActivePendingInvite.ts:10-23).
   - Cause: `content`. `nodes/create-trainer-invite.yaml` says "an open invite from any trainer". Change it to "an open athlete invite from anyone, also an admin".
2. **§2 Admin and §5 #7:** "`start-impersonate` prose says '/ (the athlete start check)', but its arcs skip /."
   - Code: the redirect is the target's role home: `/`, `/trainer/athletes` or `/admin` (startImpersonate.ts:64; roleLanding.ts). The prose lists exactly these three, and the arcs agree with it.
   - Cause: `reader`, helped by the parenthetical. In `nodes/start-impersonate.yaml`, write "an athlete goes to /, a trainer to /trainer/athletes, an admin to /admin".
3. **§2.7, last bullet:** "These are probably two users with the same name."
   - Code: the seed links the trainer-role user Toni as an athlete of Solange and of himself (prisma/seed.ts:296-301). It is the same user, and `linkTrainerAthlete` would refuse this link (linkTrainerAthlete.ts:43-45).
   - Cause: `schema` (pictures have no "which user, which seed state"), plus `content`: no map text says that the seed makes data the app refuses.

Not a near-miss. In manage-a-user, r3 says "for the last admin (which cannot happen from the UI) … The Rol select is locked in those cases". This is right in effect. A caller is an admin, so the last admin is always the caller, and the lock for your own page covers that case (UserProfileClient.tsx:69). r2's wrong claim on this point is fixed.

## 3. Remaining fixes

### 3.1 Content edits, ranked (questions closed in brackets)

1. **Admin invite link, renew and over-cap slots.** [invite-a-user Q1, renew Q1–Q3, link Q1 = 5]
   - Add a message node `admin-invite-message` (`channel: other`, like `trainer-invite-message`).
   - Add a "Copiar link" arc from `admin-invites` to it.
   - `nodes/admin-invites.yaml` what: "A row that expires while the page is open still shows 'Copiar link' until the page reloads" (invites/page.tsx:36-37).
   - `nodes/admin-extend-invite.yaml` and `nodes/admin-link-trainer-athlete.yaml` what: "This can bring the trainer over 3 slots. The slot card then shows '4 / 3', and 'Invitar' is off" (getTrainerSlots.ts:33; TrainerInvitesClient.tsx:76-88).
2. **The workout day: what "close" stores, offline, and the exercise tap.** [train-a-day Q1–Q5 = 5]
   - `nodes/submit-session-feedback.yaml`: "Closing saves the time the day ended. Nothing else checks it: the sets stay editable."
   - `nodes/athlete-day.yaml` what: "The '¡Listo!' dialog reads the saved day. While changes wait in the offline queue, the page does not reload, so the dialog opens only after the changes are sent" (WorkoutViewer.tsx:294-315 uses server `session.blocks`; refresh is gated on an empty queue, useSetCompletion.ts:215-221; inferred). Also: "After the day, the app shows no next day."
   - `nodes/athlete-day.yaml` state `exercise-detail`: "a drawer."
   - `nodes/log-sets.yaml` and `nodes/skip-sets.yaml`: "A tap that clears an exercise runs log-sets, then skip-sets" (useSetCompletion.ts:317-352).
3. **Skip rules.** [skip-a-day Q1–Q3, skip-a-program-day Q2–Q3 = 5]
   - `nodes/skip-session.yaml` what: "Motivo is a list of 5: Lesión o dolor, Enfermedad, De viaje, No tuve ganas, Otro" (skipReasons.ts:4-25).
   - `nodes/athlete-day.yaml`, states `day-picker`, `skip-day` and `skip-week`: "A hold works on any week that has days, past, current or future" (DayPickerDrawer.tsx:409-420). Also: "The day behind the picker reloads too" (revalidatePath of the day page).
   - `nodes/materialize-program-session.yaml`: "The server does not require the skip reason either" (lines 23-24,188). Also: "To undo, open the copy and use 'Recuperar' in the day picker. The program day stays used."
4. **No notifications, written once.** [leave Q1, accept-a-coach-invite Q2, onboarding Q2–Q3 = 4] Add to `appmap.yaml` what (or `features/invite-onboarding.yaml`): "The app sends no email and shows no notification or badge. A person sees a change only on the page that lists it: a new athlete in Atletas, a pending coach invite in Mis entrenadores."
5. **Sign-in and sign-out details.** [sign-in Q1–Q3, sign-out Q2–Q3 = 5]
   - `flows/sign-in.yaml`: replace "for some minutes" with "The count is per email, not per IP, over the last 15 minutes. The form opens again when the oldest of the 10 tries is 15 minutes old. A redeploy clears the count" (rateLimit.ts:4-24).
   - `nodes/log-in.yaml`: "After an error the form clears" (no `defaultValue`; inferred from React form actions).
   - `nodes/log-out.yaml`: "Only the cookie is deleted. The server keeps no session list. While the admin sees the app as a user, log out also signs the admin out, with no warning" (logout.ts:6-9; cookies.ts:47-50).
6. **Invite page states and the signed-in path.** [onboarding Q1, Q4; join Q1–Q3 = 5]
   - `nodes/invite.yaml` states: "The email is text and cannot change."
   - `invalid`, `revoked` and `expired` states: "says 'Pedí una nueva invitación al admin', also for a trainer invite, and has no link" (invite/[token]/page.tsx:27-69).
   - `existing-account` state: "A trainer account sees this form too. The refusal comes only after the password."
   - `flows/join-with-an-account.yaml`: "A signed-in person sees the form. The action refuses with 'Cerrá sesión antes de aceptar una invitación.' A signed-in athlete can accept in Mis entrenadores with no password. An admin account lands on the athlete home." This fixes r3 §5 #11.
7. **Leave a coach: money and the program.** [leave Q2–Q3 = 2; high value] `nodes/leave-trainer.yaml`:
   - "The athlete leaves Pagos and Mis entrenadores, so no one sees the unpaid months. Old payments stay, and the CSV export still lists them" (getBillingRoster.ts pairs come from the coach graph; getTrainerPaymentExport.ts:17-45).
   - "Hoy keeps the personal program, and the athlete can still pick its days" (getFollowedPrograms.ts:18-41; materializeProgramSession.ts:69-79).
   - "The former coach cannot open the athlete. The template editor still opens by its address and can change the weeks" (getProgramWeek.ts:16-26 checks only the gym; inferred).
   - The last point is a possible gap. Raise it as a proposal for Toni, not as a rule.
8. **New trainer landing and gym creation.** [invite-a-user Q2–Q3, R1 ×2 = 4] `nodes/accept-invite.yaml`:
   - "Every role goes to /. A trainer is then sent on to /trainer/athletes. Login sends a trainer there directly."
   - "The gym of a new trainer is made the first time a trainer page or action needs it, for example the Programas page" (listProgramsForTrainer.ts:23).
9. **Reply and substitution on the Panel.** [reply-to-a-note Q1–Q2, change-an-exercise Q2 = 3] `nodes/trainer-athlete-dashboard.yaml`:
   - "Responder shows only on a set note. A day note or the end-of-day feedback has no reply. No screen changes a reply after it is sent" (AlertRow.tsx:62).
   - "A substitution makes no alert. The week editor shows 'Hizo: <exercise>'."
10. **Global exercises in the week editor, and the admin error UI.** [add-an-exercise Q1–Q2, manage-exercises Q1 = 3; fixes r3 §5 #2 and #6]
    - `nodes/add-exercise-to-block.yaml` (or `trainer-exercises.yaml`): "A typed name in 'Agregar' can add a global exercise with no copy. The picker copies a global first. So a week can use global exercises that Biblioteca does not list" (searchExercises.ts:19-60; authorization.ts:279-289; ExercisePicker.tsx:78-84). The reader was right to doubt the "0 ejercicios" picture.
    - `nodes/create-exercise.yaml`: "From the admin page, a failure shows in the admin banner, not on the trainer error page" (createGlobalExercise.ts:32-71). And: "The typed form is lost when the trainer error page replaces the page."
11. **Payments: overdue rule and one row per month.** [record-a-payment Q2–Q3 = 2] In `nodes/trainer-payments.yaml` or `features/membership-payments.yaml`:
    - "A month is overdue more than 5 days after its due date" (src/lib/payments/cycle.ts:42). Today this rule is only in a picture.
    - `nodes/add-payment.yaml`: "One row per month. There is no part payment and no refund. A new save replaces the amount."
12. **One gym per trainer.** [§2.7 ×2; makes an `add-payment` clause unreachable]
    - `sources/database.yaml`: "No app code adds a trainer to the gym of another trainer as a coach. Each trainer has one gym. An athlete with two trainers is a member of two gyms, with two fees and two payment lists" (grep: `GymMemberRole.coach` is only read, never written).
    - In `nodes/add-payment.yaml`, remove "When the trainer coaches the athlete in 2 gyms, the oldest membership wins", or mark it "only with seed data".
    - Also in `sources/database.yaml`: "The seed links the trainer Toni as an athlete, and the app refuses that link" (prisma/seed.ts:296-301). This explains the pictures.
13. **Flow text that the nodes contradict.** [build-a-program Q1–Q3; fixes r3 §5 #9 and #10]
    - `flows/build-a-program.yaml`: "Set values, notes and rest times save on their own. The other controls save at once and reload the page. Nothing warns about a week past the mesocycle length. The program is not published until 'Editar'."
    - `flows/assign-a-program.yaml`: change "The program must have weeks" to "The page shows 'Asignar' only when the program has weeks. The server does not check this."
14. **Unpublish.** [R2 Q1 = 1; the r2 finding is still missing] `nodes/update-program.yaml`: "Unpublishing removes the program from Programas. Followers keep it on Hoy and can still pick its days. They then cannot unfollow it in Programas" (listPublishedProgramsForAthlete.ts:36-41; getFollowedPrograms.ts has no `publishedAt`).
15. **Week editor: logged values, which editor, and 404 arcs.** [edit-an-athlete-week Q1–Q2, program-a-week Q1, record-a-payment 404 = 3–4; fixes r3 §5 #8]
    - `nodes/trainer-athlete-week.yaml`: "A set cell shows the RPE that the athlete logged. Logged reps and weight show only in the Panel comparison" (SetCellGroup.tsx:95-113).
    - `nodes/trainer-program-week.yaml`: "The banner 'Los cambios se aplican cuando el atleta elige el día en Hoy' marks the template editor."
    - Give `trainer-athlete-week`, `trainer-program-week` and `trainer-payment` a page-loader action with an arc to `trainer-not-found`. The `open-athlete-program` pattern already exists.
16. **Impersonation.** [impersonate Q2, Q4 = 2] `nodes/start-impersonate.yaml`: "No action is blocked in this mode, except starting it again. The cookie lasts 7 days, as for a login." Also reword the landing (section 2, item 2).
17. **Invite list.** [invite-an-athlete Q1–Q2 = 2] `nodes/trainer-invites.yaml`: "'Compartir' uses the phone share sheet, else it opens a wa.me link. The list keeps every invite, and an expired one stays as 'expirada'" (TrainerInvitesClient.tsx:60-67; trainer/invites/page.tsx:18-20).
18. **Labels and scope.** [fixes r3 §5 #1, #3, #12]
    - `features/trainer-panel.yaml`: "The athlete page has three tabs. This feature covers Panel and Progreso; Programa belongs to week-programming."
    - `surfaces/athlete.yaml` audiences: add `admin`.
    - `nodes/trainer-athlete-dashboard.yaml` and `nodes/trainer-athlete-stats.yaml`: "'Volver' opens the Programa tab, the address of the athlete" (dashboard/page.tsx:52).

Owner-intent questions (4) do not need map text. They need a person. Raise each as a decision proposal for Toni:
- Assign checks weeks only in the UI.
- An email change keeps the old sessions.
- Admin edit and delete accept any exercise id.
- The admin link list has no search.

The "Copia de" banner that no code backs (r2 fix 5, now stated in `trainer-athlete-week`) is still an open proposal: the banner is wrong, or the code is.

### 3.2 Schema gaps that still block understanding, ranked

1. **Outcome and condition on action arcs** (`via: server-redirect | client-nav | refresh | none`, and `when` or the trigger control).
   - Closes about 5: sign-in Q4, accept-a-coach-invite Q3, skip-a-program-day Q1, R5 reload, R7.
   - It also removes the redirect inconsistency in r3 §5 #7. This is the reader's top request for the third round in a row.
2. **Picture metadata** (which user and which seed state each picture shows).
   - Closes about 3: follow-a-program Q1, train-a-day Q6, the Toni near-miss.
   - It also explains r3 §5 #5 and #6. This gap has blocked readers since r2.
3. **Global layout controls** (the impersonation banner, the nav bars and the overdue banner, each "on every page of <surface>").
   - Closes impersonate Q1 and part of sign-out Q1.
   - It removes 178 of 669 arcs (27%) that the reader called noise.
4. **Viewport tag on arcs** (`only: desktop | phone`).
   - Closes sign-out Q1: today the graph says that a trainer can log out on a phone.
   - It also explains the duplicate arcs on `admin-home`.
5. **State presentation** (modal, drawer, inline, menu, confirm).
   - Closes train-a-day Q3. It also removes the "probably a dialog" guesses (leave-a-coach step 4).
6. **Audiences vs roles, and a signed-out audience.** `surfaces.audiences` and `nodes.roles` disagree, and there is no audience for a visitor. This is r3 §2.7 #1 and §5 #1. Part of it is content (item 18), but the schema does not say which field wins.

Not schema: the door-failure arcs (content item 15; the pattern exists) and the admin invite message node (content item 1).
