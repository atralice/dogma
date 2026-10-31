# Bloc AppMap: round 2 score

Inputs: `docs/research/bloc-round-1/map-view.md` (r1), `scratchpad/out/map-view-r2.md` (r2), `docs/research/bloc-round-1/code-view.md` (code view), and the code at `/Users/atralice/Projects/gb/.claude/worktrees/map-round-2` (HEAD 95f45f9). The code-view commit 5f3ab04 is an ancestor of HEAD, and `git diff --stat 5f3ab04 HEAD -- src schema.prisma prisma` is empty, so code-view line numbers are valid. All paths below are relative to the gb repo.

## 1. Scoreboard

| Measure | Round 1 | Round 2 |
|---|---|---|
| Flows in `flows/` | 12 | 29 |
| Flow accounts in the report (flow files + reconstructed) | 31 (12 + 19) | 50 (29 + 21) |
| "Could not tell from the map" items, all flows | 86 | 101 |
| Items per flow account | 2.8 | 2.0 |
| Same count, the 12 flows that existed in round 1 | 51 | 39 |
| Wrong claims (the code contradicts the claim) | 3 | 1 |
| Correct non-obvious claims that I spot-checked | 12 | 25 |

Counting rule: one bullet under "Could not tell" = one item. When the questions are inline (r1 R-flows, r2 3.17, 3.23, R7, R8, R18), one sentence that ends in "?" = one item; a parenthetical that only restates the question before it does not count (I hand-corrected r1 R4 from 4 to 3 and r1 R8 from 5 to 4). The total goes up only because round 2 covers 17 more flows. Per flow, and on the 12 shared flows, the open questions go down by about a quarter. The r2 questions are also deeper: few ask "what happens on success" or "is there a confirm" (the map now answers those). Most ask about data rules (gym choice, week numbering, alert sources, template-to-copy sync).

Per shared flow (r1 → r2): sign-in 5→3, onboarding 6→2, invite-a-user 3→4, manage-a-user 5→2, manage-exercises 3→1, add-an-exercise 4→4, build-a-program 3→4, program-a-week 4→4, record-a-payment 4→2, follow-a-program 3→5, see-progress 4→4, train-a-day 7→4.

Round 1 wrong claims (for the count):
1. Trainer payment delete has no confirm (r1 3.9, R12, §5 item 4). Code: the same `AthleteBillingClient` "Opciones del pago" menu has "Eliminar" then "Confirmar eliminar" for the trainer too (src/components/payments/AthleteBillingClient.tsx:319-334). Cause then: content (r1 map had no confirm state on `trainer-payment`). Fixed in r2.
2. `start-impersonate` is "logged to monitoring/Sentry" (r1 R16). Code: `console.log` only (src/lib/logger.ts:4-7; startImpersonate.ts:56-62). Cause then: content (the `monitoring` module tag). Fixed in r2 ("writes a log line to the server output").
3. "The program of the coach" that cannot be stopped is "probably a trainer-assigned program" (r1 3.10). Code: it is the personal program; an assigned gym program is an ordinary enrollment that the athlete can unfollow (src/lib/programs/actions/unfollowProgram.ts:45-49). Cause then: content (no domain model). Fixed in r2.

Round 2 correct non-obvious claims that I checked in code (25): rate limit 10 per 15 min per email; outbox max 200, and a change that cannot reach the server for 48 h is dropped and counted in the red banner (src/lib/workouts/outbox.ts:186-198); a trainer cannot log out on a phone; a signed-in admin who opens /login lands on the athlete home (src/middleware.ts:28-30); assign does not check publish; admin update/delete exercise accept trainer-owned ids; global edit has no duplicate-name check; renew sets 7 days and skips the slot check; log out while impersonating signs the admin out; an EMOM failure reaches the root error page; substitute is not optimistic and not queued; the skip reason is required only in the form; the set drawer save waits for the server and closes on an offline queue (src/components/workout/WorkoutViewer.tsx:346-357, SetEditDrawer.tsx:98-118, src/lib/workouts/useSetActions.ts:54-79); delete-week deletes logged sets while delete-program-week keeps started copies; the trainer Progreso "Ir a entrenar" link opens / (src/components/stats/PersonalRecordsCard.tsx:29); the admin cannot set the gym fee; admin link skips the 3-slot cap; unlink suspends the last membership and keeps sessions and payments; onboarding ends on the empty /week; the week editor retries 2 times; the Programa header opens the template editor while the calendar has fewer days; the admins list has no search and is reached only by ?role=admin; the exercise menu labels "Mover arriba", "Marcar c/lado", "Descanso propio" (src/components/trainer/ExerciseMenu.tsx:49; src/components/trainer/weekDetail/ExerciseRow.tsx:151,162); a dismiss failure is silent; archive keeps enrollments and then the program days cannot be picked.

Note: code-view.md is wrong on one point that the map got right. It names the exercise menu items "Subir / Bajar"; the code says "Mover arriba" (ExerciseMenu.tsx:49). It also says personal programs never show on Hoy (code-view A1); that is true only while the personal program has no weeks (see section 3, database).

Round 1 correct non-obvious claims checked (12): the hidden personal program edited as template weeks (r1 3.8); slots = linked athletes + pending invites; a new trainer bounces from / to /trainer/athletes; admin passes the athlete guard; the coach reply shows on Progreso (CoachReplyCard); "Copiar link" is client only; the overdue rule "more than 5 days" (src/lib/payments/cycle.ts:42 `GRACE_DAYS = 5`); admin cannot invite the admin role; an admin-made athlete invite links to nobody; "Renovar" only on expired invites; the week editor has two error tiers; the CSV export is a GET route with a 401.

## 2. Wrong claims in round 2

Only one claim is contradicted by the code.

1. **r2 3.16 manage-a-user, Errors:** "The Rol select is locked in the UI for the last two" (that is, for the last admin and for a user with links).
   - Code: `const roleLocked = isSelf || hasLinks;` (src/app/admin/users/[id]/UserProfileClient.tsx:69). The UI locks the select for your own page and for a user with links. The last-admin rule is server-only (src/lib/admin/actions/updateUser.ts:69-78).
   - Cause: `reader`. `nodes/admin-user.yaml` says "The Rol select is locked on your own page and for a user with links", which is correct.

Near-misses (true about the map, incomplete about the app; not counted as wrong):
- **r2 R13 Triage alerts:** "Alert sources (side-effect arcs into the dashboard): skip-session, skip-sets, log-set-completing-previous, submit-session-feedback." The Panel alerts are computed from data over the last 14 days, not from these actions only. A week skip (no reason) gives "Salteado" rows, a program day skipped on Hoy gives "Salteó el día · <reason>", and there are also "Menos" (load below the prescription) and "No entrenó" (a planned day with no training) rows that no action makes (src/lib/dashboard/computeDashboard.ts:245-336). Cause: `content`: `nodes/trainer-athlete-dashboard.yaml` (what) and missing side-effect arcs on `nodes/skip-week.yaml` and `nodes/materialize-program-session.yaml`.
- **r2 R13:** the arc name "Marcar como visto" is the aria-label. The button text is "Visto" (src/components/dashboard/DismissAlertButton.tsx:16,35). Content nit.

## 3. The round-2 open questions, answered from the code

Grouped by the .map file where the answer should go. "(r2 3.x)" names the question in map-view-r2.md. Trivia (arc layout, query names that do not change behavior) is skipped unless it was asked more than once.

### sources/database.yaml (what) and nodes/check-today.yaml, nodes/athlete-today.yaml (what)
- **Does the personal program count as a followed program on Hoy? (r2 3.18 key gap, 3.15, 3.19, 5.2 #13)** Yes, after it has a week. Every link path makes the personal program and its active enrollment: invite accept, in-app accept, admin link (src/lib/gym/ensureCoachAthleteLink.ts:69-81; src/lib/programs/ensurePersonalProgram.ts:11-60). Hoy lists active enrollments whose program is not archived and has at least one template session (src/lib/programs/getFollowedPrograms.ts:18-41). So a new athlete has an empty personal program, nothing is followed, and / sends them to the empty /week (src/app/(athlete)/page.tsx:29-48). When the trainer adds week 1, Hoy shows a card "Programa de <name>" and never redirects again. Linking does not change Hoy until the trainer adds a week.
  - Map today: `athlete-today` says "for an athlete who follows a gym program", and `check-today` says "With no followed program" with no rule. Write the rule in both.
- **Is an assigned program the same as a followed one? (r2 3.3)** Yes. Both make the same `ProgramEnrollment`, `startsOn` = this Monday, `startWeekIndex` = 1 (src/lib/programs/actions/followProgram.ts:65-66; assignProgramToAthlete.ts:70-79). The athlete can unfollow an assigned gym program. This also explains r2 5.2 #12: Programas shows "Dejar de seguir" for any active enrollment (src/lib/programs/listPublishedProgramsForAthlete.ts:58-80), so the pictures come from different users.
- **How do coach days get into the athlete calendar in advance? (r2 5.2 #11, 3.19 Q2/Q4)** In the app, only `materializeProgramSession` makes athlete sessions (grep of `session.create` in src/lib: copyProgramWeek and createProgramWeek make template rows only). The future prescribed days in `athlete-week.png` come from the seed (prisma/seed.ts:543-571 writes athlete sessions directly). "A day of the coach" on Hoy is any calendar day that is not done in the current or latest week: the "Continuar" card comes from `getSuggestedSession`, not from a program (src/lib/workouts/getSuggestedSession.ts:45-151).
- **When a followed program is unpublished, what happens? (r2 R1)** It leaves the Programas list (listPublishedProgramsForAthlete.ts:36-41), but Hoy still shows it and the athlete can still pick days: neither getFollowedPrograms nor materialize checks `publishedAt`. The athlete then cannot unfollow it from Programas (inferred).

### nodes/materialize-program-session.yaml (what, arcs)
- **Which week does a picked day go to? How do template weeks map to dates? (r2 3.19 Q1, 3.9 Q4)** The day goes into the athlete calendar week of today's Monday, in the athlete timezone. When this week has days, the copy gets the next day number. Else it opens a new week with the number after the athlete's highest week (materializeProgramSession.ts:107-141). The template week number is not kept as the calendar week number.
- **Which days are open; is order forced? (r2 3.9 Q2)** The open week is the lowest template week that still has unpicked days. Any unpicked day of that week can be picked, in any order (src/lib/programs/pickPending.ts:21-53).
- **Does "Entrenar" re-open a copied day or duplicate it? (r2 3.9 Q3)** Neither. Picking consumes the day, even when the athlete never logs it. The day then shows as done on the card, and a second pick fails with "Ese día ya lo hiciste" (pickPending.ts:1-6; materializeProgramSession.ts:97-105). The open copy is reached by "Continuar".
- **Does a skipped program day count for "Completaste este programa"? (r2 3.28 Q2)** Yes: a skip makes a copy, and a copy consumes the day (pickPending.ts:36-43).
- **Does the coach see a program-day skip? (r2 3.28 Q1)** Yes: the copy has the skip reason, and the Panel shows "Salteó el día · <reason>" (computeDashboard.ts:284-296). Add `{ to: trainer-athlete-dashboard, kind: side-effect }`.
- **What does "repeat"/"evergreen" do? (r2 R1 Q1)** When every day of a program with repeat on is picked, a new cycle starts at the first week. With repeat off (the default, schema.prisma:324), the card shows "Completaste este programa" (pickPending.ts:41-53).

### nodes/trainer-athlete-dashboard.yaml (what) and nodes/skip-week.yaml, nodes/substitute-exercise.yaml (arcs)
- **Alert kinds and sources (r2 R13, 3.27 Q3).** The Panel computes standing alerts over the last 14 days: a day skipped with a reason, skipped exercises (also from a week skip with no reason), RPE 9 or more, a load below the prescription ("Menos"), a planned day with no training ("No entrenó"), a session note, and a set note (computeDashboard.ts:245-336). So the coach sees a week skip. Add `{ to: trainer-athlete-dashboard, kind: side-effect }` on `skip-week`.
- **Which week does an alert row open? (r2 3.7 Q2)** `/trainer/athletes/<id>/week/<n>`, the week editor of that session's week, with no day parameter (computeDashboard.ts:280).
- **Does replying mark the alert seen? Can a reply be edited? (r2 3.22)** No and no. "Responder" shows only while the alert is "sin-responder" (src/components/dashboard/AlertRow.tsx:62). Seen/restore is a separate `AlertDismissal` row (src/lib/dashboard/actions/dismissAlert.ts:18-55). There are no notifications anywhere in the app.
- **Does the coach see a substitution? (r2 3.5 Q4)** Not as an alert, but the week editor shows "Hizo: <exercise>" on the row (src/components/trainer/weekDetail/ExerciseRow.tsx:165-172). Logged sets stay on the row: the prescribed exercise id never changes (src/lib/workouts/actions/substituteExercise.ts). Add `{ to: trainer-athlete-week, kind: side-effect }` on `substitute-exercise` (athletes substitute only on calendar copies, so no arc to `trainer-program-week` is needed).

### nodes/update-sets.yaml, nodes/trainer-athlete-week.yaml, nodes/trainer-program-week.yaml (what)
- **After the 2 retries fail? Autosave delay? (r2 3.7 Q1, Q4)** The editor waits 800 ms after the last change, then saves. On a failure it retries after 2 s and 5 s, then stops. The label still says "reintentando", the typed value stays on screen, and nothing rolls back. The queue also flushes when the tab hides and when the page closes (src/hooks/useSaveQueue.ts:11,20,77-88,124,139-166; src/components/trainer/weekDetail/SaveStatus.tsx:24-28). There is no conflict check with the athlete.
- **Does a trainer edit change logged values? (r2 3.7 Q3)** No. `updateSets` writes only the prescription fields reps, weightKg and durationSeconds; the athlete's values are separate `actual*` fields (src/lib/trainer/actions/updateSets.ts:12-25,67-72).
- **Does a template edit change an existing copy? (r2 3.19 Q3)** I found no code that writes template changes into a copy: only the delete paths read `isCopyStarted` (grep for `sourceSessionId` and `isCopyStarted` in src/lib). The banner on an unstarted copy says "Todavía no empezó: un cambio en la plantilla se copia acá" (src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:137-139). That text is not backed by code (inferred). Record it in `trainer-athlete-week` what as a known gap, or raise it as a question.

### nodes/create-program.yaml, nodes/create-program-week.yaml, nodes/copy-program-week.yaml (what)
- **Is a new program published? (r2 3.4 Q1)** No. `createProgram` sets no `publishedAt`, and repeat defaults to off (src/lib/programs/actions/createProgram.ts:33-66; schema.prisma:322-324). Publishing is only in "Editar".
- **Which week number does "Crear semana" make? A 5th week in a 4-week mesocycle? (r2 3.4 Q2, Q3)** Always the highest week + 1 (src/app/trainer/programs/[programId]/page.tsx:58-60; on the athlete page, the max of calendar and template weeks, src/lib/trainer/getAthleteOverview.ts:127-134). The server refuses only a week that exists; it does not check the mesocycle length, so a 5th week is possible (src/lib/programs/actions/createProgramWeek.ts:41-48).
- **How does one form choose empty vs copy? (r2 R7)** Radio buttons in one form: copy a week of this program or athlete, copy from another athlete, or "Semana vacía" with 3 to 6 days (src/components/trainer/AddProgramWeekForm.tsx:290-339,432-458).

### nodes/assign-program-to-athlete.yaml (what)
- **Does the server check the program has weeks? (r2 3.3 Q1)** No (assignProgramToAthlete.ts:30-102). An empty assigned program does not show on Hoy until it has a week (getFollowedPrograms.ts:39-41). The start is always this Monday; the trainer cannot pick another (r2 3.3 Q3).

### nodes/follow-program.yaml (what)
- **Follow start date? (r2 3.9 Q1)** This Monday, `startWeekIndex` 1, the same as assign (followProgram.ts:65-66). **Two gyms at once? (r2 3.9 Q5)** Yes: the list covers every gym where the athlete is an active member (listPublishedProgramsForAthlete.ts:22-41), and Hoy shows a card per enrollment.

### nodes/accept-invite.yaml, nodes/accept-pending-trainer-invite.yaml, nodes/check-invite.yaml (what)
- **Does accepting make a membership and a personal program? (r2 3.1 Q2, 3.13 Q2)** Yes, in both accept paths (ensureCoachAthleteLink.ts:16-88). The in-app accept re-renders by server revalidation; there is no confirm step (src/lib/athlete/actions/acceptPendingTrainerInvite.ts:24-79).
- **Can an admin account use the password path? (r2 3.13 Q3, §2.7)** Yes: the account may be athlete or admin; only a trainer account is refused (src/lib/auth/actions/acceptInvite.ts:97-105).
- **What does a signed-in person see? (r2 3.13 Q1, §2.7)** The form, then on submit "Ya tenés una sesión iniciada. Cerrá sesión antes de aceptar una invitación." It does not point to Mis entrenadores (acceptInvite.ts:49-55).
- **Password and name rules? (r2 3.11 Q2)** Name required, at most 100. Password 8 to 72 (acceptInvite.ts:30-34; AcceptInviteClient.tsx:84-117).
- **When is a new trainer's gym made? (r2 3.11 Q3)** Later: the first time a trainer page or action needs it, for example a GET of /trainer/programs (src/lib/gym/ensureOwnerGymForTrainer.ts:14-48; src/lib/programs/listProgramsForTrainer.ts:23).
- **Is anyone told when an invite is used? (r2 3.11 Q4, 3.12 Q3, 3.18 Q2)** No. There is no email and no notification. The athlete only appears in the roster.

### nodes/trainer-invites.yaml, nodes/create-trainer-invite.yaml, nodes/admin-extend-invite.yaml, nodes/admin-revoke-invite.yaml (what)
- **Does an expired invite hold a slot? Revoke frees one? (r2 3.12 Q2, 3.23, §2.7)** Slots = linked athletes + pending invites that have not expired (src/lib/trainer/getTrainerSlots.ts:18-35). Expired and revoked invites free the slot. A trainer cannot renew; only an admin can.
- **Renew: same token? Over the cap? (r2 3.21)** Same token: `extendInvite` changes only `expiresAt` (src/lib/admin/actions/extendInvite.ts:23-56). It does not check the trainer slots, so a renew can push a trainer to 4 open slots; the accept still refuses when the trainer has 3 linked athletes (src/lib/invites/claimTrainerInvite.ts:42-50).
- **Does "Copiar link" call the server? (r2 3.12 Q1)** No, clipboard only (src/app/trainer/invites/TrainerInvitesClient.tsx:53-58).

### nodes/leave-trainer.yaml (what)
- **Membership, programs, slot after leaving? (r2 3.14)** It deletes the coach assignment in the trainer's owner gym and suspends the athlete membership when it was the last one (src/lib/gym/removeCoachAthleteLink.ts:12-52). The personal program enrollment is not cancelled, and the copied days stay. The slot is freed because the pair is no longer linked.

### nodes/admin-user.yaml, nodes/admin-link-trainer-athlete.yaml, nodes/admin-update-user.yaml (what)
- **Is the offer list every unlinked user, with no search? (r2 3.15 Q1)** Yes: every athlete or admin (on a trainer page) or every trainer (on an athlete page) minus the linked ones, with no search (src/app/admin/users/[id]/page.tsx:44-68; RelationsClient.tsx).
- **Billing start of a new membership? (r2 3.15 Q2)** The day the membership row is made (`billingStartsOn` default CURRENT_DATE, schema.prisma:152). The first month is prorated and due that day (src/lib/payments/cycle.ts:4-9).
- **Does an email change end the user's session? (r2 3.16 Q1)** No. Sessions hold only the user id and live 7 days (src/lib/auth/cookies.ts:7-32).
- **An athlete who becomes a trainer? (r2 3.16 Q2)** Only after all links are removed. The calendar data stays, but the athlete pages now send that user to /trainer/athletes, so the user cannot see it (src/app/(athlete)/layout.tsx:14; inferred).

### nodes/start-impersonate.yaml, nodes/stop-impersonate.yaml (what)
- **Can the admin change data while impersonating? Marked? (r2 3.10 Q2)** Yes; every action runs as the target user. Only `impersonate.start` and `impersonate.stop` log lines exist (src/lib/logger.ts:4-7). **Duration? (Q4)** A fresh 7-day cookie (startImpersonate.ts:54; cookies.ts:8). **Confirm? (Q3)** None. **Where is "Salir"? (Q1)** In the root layout banner on every page (src/app/layout.tsx:43-55). That is a schema gap (one arc per node), not content.

### nodes/add-payment.yaml, nodes/trainer-payment.yaml, nodes/admin-pair-payments.yaml, nodes/trainer-payments.yaml (what)
- **Which gym when the trainer is in more than one? (r2 3.8 Q1)** The athlete's oldest active membership in a gym where the trainer is an active owner or coach (src/lib/payments/membershipBilling.ts:25-50, "first gym wins"). **Currency? (Q2)** The gym currency.
- **Amount pre-filled? Months? Warning on a repeat month? (r2 3.20, 3.8 Q3)** The amount defaults to the expected amount of the month, the date to today. The month list shows unpaid months first and marks paid ones " · pagado". There is no other warning; a save for a paid month replaces it (AthleteBillingClient.tsx:345-438; addPayment.ts:27-88).
- **Several fee forms with several gyms? (r2 R8)** Yes, one per gym in the roster; with no athletes there is none (src/components/payments/GymBillingForm.tsx; src/lib/payments/getBillingRoster.ts:65).

### nodes/create-exercise.yaml (what, roles)
- **Required fields, duplicates? (r2 3.2 Q1)** Name required (1 to 200); type defaults to weighted (createExercise.ts:14-20). The name is unique per library (`@@unique([name, ownerId])`, schema.prisma:505), so a duplicate fails on the database and shows the trainer error screen with no reason; the typed form is lost (r2 3.2 Q2, inferred from the error boundary). **Why `admin` in roles? (Q3)** The admin global create calls this action with no owner (src/lib/admin/actions/createGlobalExercise.ts:32-71).

### nodes/athlete-day.yaml, nodes/submit-session-feedback.yaml, nodes/sync-outbox.yaml (what)
- **After feedback, stay or go to Hoy? Can a closed day be edited? (r2 3.29 Q1, Q2)** It stays on the day. "Close" only sets `sessionFinishedAt`, which stops the dialog; the sets stay editable (no set action checks it).
- **An all-skipped day? (r2 3.29 Q3)** It needs no close. A day counts as done when its sets are all done or skipped, or when it has `sessionFinishedAt` (src/lib/programs/enrollmentProgress.ts:14-20; getSuggestedSession.ts:45-46). A skip does not set `sessionFinishedAt`; a recover clears it (src/lib/workouts/actions/skipSession.ts:55-66).
- **Does the offline job run on every athlete page? (r2 R18)** Yes, it is in the athlete layout. The pending and dropped banners show only on the day page (src/app/(athlete)/layout.tsx:16-21; WorkoutViewer.tsx:382-405).

### nodes/athlete-day.yaml day-picker state, nodes/skip-week.yaml (what)
- **Day tap in the picker? Past or future weeks? (r2 3.27 Q1, Q2)** A tap is a client navigation to /<week>/<day> (src/components/workout/DayPickerDrawer.tsx:169-172). A hold works on any week pill that has days, past, current or future; only an empty week is off (DayPickerDrawer.tsx:409-420).

### nodes/athlete-stats.yaml (what)
- **Query names, day detail form, "Ver el día" (r2 3.24).** `?tab=`, `?cuerpo=mes`, `?month=YYYY-MM`, `?day=YYYY-MM-DD`, `?range=week|month` (src/app/(athlete)/stats/page.tsx:59-122,156-346). The day detail is a card on the page with a close link. "Ver el día" is on the coach-reply card and opens the day of that reply (src/components/stats/CoachReplyCard.tsx:33-39).

### flows/sign-in.yaml, flows/sign-out.yaml (what)
- **Return-to after a deep link? (r2 3.25 Q1)** No. The middleware sends to /login with no parameter, and login always goes to the role home (src/middleware.ts:32-34; src/lib/auth/actions/login.ts:51).
- **Admin log out (r2 3.26).** On a wide screen, the admin sidebar has "Cerrar sesión". On a phone the sidebar is hidden, and the admin uses the avatar, then Perfil, then "Cerrar sesión" (src/components/ui/AppSidebar.tsx:91,175-188; src/app/admin/page.tsx:93-99). The trainer phone gap is real: the TabBar has no log out.

## 4. Round-3 fixes, ranked

Content edits that schema v5 can hold. The most useful first (it answers the most questions).

1. **`nodes/check-today.yaml` what** and **`nodes/athlete-today.yaml` what**: "A followed program is any active enrollment whose program has at least one week: a gym program that the athlete follows, a gym program that a trainer assigns, or the personal program. The personal program counts only after the trainer adds its first week. So a new athlete goes to /week, and after the trainer adds a week, / always shows Hoy with a card 'Programa de <name>'." Change "for an athlete who follows a gym program" to "for an athlete who follows a program". (Also add the first sentence to `sources/database.yaml` what, which is not a v5 node field but is where the reader looked first.) Answers r2 3.18, 3.15, 3.19, 3.3, 5.2 #13.
2. **`nodes/materialize-program-session.yaml`** what: "The day goes into the calendar week of today. When this week has days, it gets the next day number; else a new week opens with the next week number of the athlete. The template week number is not kept. Any open day of the lowest open template week can be picked, in any order. A pick, or a skip, uses up the day: it shows as done, and it counts toward 'Completaste este programa'. With repeat on, a new cycle starts." Add arc `{ to: trainer-athlete-dashboard, kind: side-effect }`. Answers r2 3.9 (4 items), 3.19 Q1, 3.28 (2 items).
3. **`nodes/trainer-athlete-dashboard.yaml`** what: "The alerts cover the last 14 days: a day skipped with a reason, skipped exercises (also from a week skip), RPE 9 or more, a load below the plan ('Menos'), a planned day with no training ('No entrenó'), and notes of the day and of a set. A row opens the week editor of that week. A reply does not mark the alert as seen, and it cannot be changed after it is sent." Add `{ to: trainer-athlete-dashboard, kind: side-effect }` on **`nodes/skip-week.yaml`**. Answers r2 R13, 3.27 Q3, 3.7 Q2, 3.22.
4. **`nodes/update-sets.yaml`** what (and the same sentence in `trainer-athlete-week` / `trainer-program-week`): "The save starts 0.8 s after the last change. A failed save tries again after 2 s and 5 s, then it stops; the label still says 'reintentando' and the typed value stays. It changes only the planned values, not what the athlete logged." Answers r2 3.7 (3 items).
5. **`nodes/trainer-athlete-week.yaml`** what: "No code copies a template change into a copy. The banner 'un cambio en la plantilla se copia acá' on a copy that did not start is not true today." Better: record it as an open proposal for Toni (the banner or the code is wrong). Answers r2 3.19 Q3.
6. **`nodes/accept-invite.yaml`** what: add "An admin account can also add a trainer with its password. A trainer invite also makes the gym membership and the personal program. The gym of a new trainer is made later, the first time the trainer app needs it. A signed-in person sees the form, and the action says 'Ya tenés una sesión iniciada…'. Name: required, at most 100. Password: 8 to 72." Same membership sentence in **`nodes/accept-pending-trainer-invite.yaml`**. Answers r2 3.1, 3.11, 3.13 (6 items).
7. **`nodes/create-program.yaml`** what: "A new program is not published, and repeat is off." **`nodes/create-program-week.yaml`** what: "The new week is always the highest week + 1. The server does not check the length of a mesocycle." **`nodes/assign-program-to-athlete.yaml`** what: "The server does not check that the program has weeks; an empty program does not show on Hoy." Answers r2 3.4 Q1-Q3, 3.3 Q1.
8. **`nodes/add-payment.yaml`** what: "The amount starts at the expected amount of the month and the date at today. Paid months show ' · pagado'. With 2 gyms, the oldest membership wins, and the currency is the gym currency." Answers r2 3.8 Q1-Q3, 3.20 (2 items).
9. **`nodes/leave-trainer.yaml`** what: "When it was the last link in that gym, the membership is suspended. The personal program enrollment and the copied days stay. The trainer gets the slot back." Answers r2 3.14 (3 items).
10. **`nodes/trainer-invites.yaml`** what: "A slot is a linked athlete or a pending invite that has not expired. A revoked or expired invite frees its slot. Only an admin can renew." **`nodes/admin-extend-invite.yaml`**: "The token stays the same." Answers r2 3.12 Q2, 3.21, 3.23, §2.7.
11. **`nodes/create-exercise.yaml`** what: "The name is required and unique in one library; a duplicate shows the error screen. The admin global create also uses this action." Answers r2 3.2 Q1, Q3.
12. **`nodes/athlete-day.yaml`** what: "'Close the day' only stops the dialog; the sets stay editable. A day with all sets skipped needs no close. The offline job runs on every athlete page, but its banners show only here." Answers r2 3.29 Q2-Q3, R18.
13. **`nodes/start-impersonate.yaml`** what: "Changes made in this mode are saved as the user; only the log lines show the admin. The cookie lasts 7 days. There is no confirm." Answers r2 3.10 Q2-Q4.
14. **`nodes/admin-link-trainer-athlete.yaml`** what: "The list offers every unlinked person, with no search. The membership bills from today." **`nodes/admin-update-user.yaml`**: "An email change does not end the sessions of that user." Answers r2 3.15, 3.16.
15. **`nodes/athlete-stats.yaml`** what: name the query keys, say the day detail is a card on the page, and that "Ver el día" opens the day of the coach reply. **`nodes/substitute-exercise.yaml`**: add `{ to: trainer-athlete-week, kind: side-effect }` and "The week editor shows 'Hizo: <exercise>'. Logged sets stay." Answers r2 3.24, 3.5 Q3-Q4.
16. **`flows/sign-out.yaml`** what: "An admin uses the sidebar on a wide screen, or Perfil on a phone." **`flows/sign-in.yaml`** what: "There is no return to the first address; login always opens the role home."
17. **`nodes/trainer-athlete-dashboard.yaml`** arc name: "Marcar como visto" → "Visto" (the visible text).

Schema gaps that still block understanding (v5 cannot say these):
- **Global controls.** Nav menus and the impersonation banner live in a layout, on every page. v5 needs one arc per node, so "Salir" sits on `athlete-today` only and the reader asks where it is on trainer and admin pages. Needs a surface-level `nav` or `banner` list.
- **Outcome type on arcs.** "Server redirect", "client navigation", "in place", "optimistic", "download" are prose in `what`. The reader had to invent a notation for them.
- **Condition on multi-target arcs.** "Volver" with 3 targets, "Sem/Día" to two editors, "Agregar" to an action or the picker: v5 has no `when`.
- **State UI type.** Modal, drawer, inline, menu, URL-addressed server render, auto-open: only the state title hints at it.
- **Per-role branches in flows.** sign-in, invite-a-user and impersonate show one role end; the others are in prose.
- **Derived data rules.** Alerts, slots, "followed", "done day" are computed from data, not made by one action. A side-effect arc is the closest v5 field, and it misleads (the reader read the arc list as the full source list).
- **Picture metadata.** Which user and which seed state each picture shows; without it, r2 5.2 #11 and #12 look like contradictions.
