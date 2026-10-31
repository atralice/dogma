# Bloc: what the code does (code view)

Source: /Users/atralice/Projects/gb at commit 5f3ab041a8cc205b0e224ae48110cf66da8b8b62. All paths are relative to that repo. Line numbers are from that commit. "inferred" marks a conclusion that the code does not state directly. Sources used: src/, schema.prisma (repo root; prisma/ holds only seed.ts), src/middleware.ts, e2e/ and unit tests. Not read: .map/, plans/, .claude/, AppMap sections of AGENTS.md/CLAUDE.md.

## 1. The app in 5 lines

1. Bloc is a Spanish-language (es-AR) Next.js 16 + Prisma/Postgres app where a strength coach (trainer) programs workouts and athletes log them on their phone (src/app/layout.tsx:32-36, 58; package.json).
2. Users: athletes, trainers and admins (global `UserRole`, schema.prisma:21-31). There is no self sign-up: accounts come only from invite links that admins or trainers create (src/lib/auth/actions/acceptInvite.ts; src/lib/admin/actions/createInvite.ts; src/lib/trainer/actions/createTrainerInvite.ts).
3. Trainer loop: invite an athlete (3-slot cap, src/lib/trainer/limits.ts:5), then write weeks in a spreadsheet-like autosaving week editor (per-athlete calendar weeks or program templates), then read the athlete dashboard (alerts, RPE, notes), reply to notes, and record monthly payments by hand.
4. Athlete loop: `/` sends the athlete to the next pending day `/{week}/{day}`. There the athlete taps set pills to complete, skip or edit sets (optimistic, with an offline outbox), runs rest/timed/EMOM timers, and finishes with a feedback modal. The athlete can also follow gym programs and pick program days into the calendar, and sees progress on `/stats`.
5. Admins manage invites, users, roles, trainer–athlete links, the global exercise library and pair billing, and can impersonate any user (src/app/admin/**, src/lib/admin/actions/**, src/lib/auth/actions/startImpersonate.ts).

## 2. Users and what each can do

### 2.1 Role model (two layers)
- **Global role** `UserRole { athlete, trainer, admin }`, one per user, default `athlete` (schema.prisma:21-31). Route guards and `runAction({auth})` check only this role (src/lib/serverActions/runAction.ts:110-117).
- **Gym layer**: `GymMembership.role { owner, coach, staff, athlete }` with status `{ active, invited, suspended }` (schema.prisma:118-163), plus `CoachAssignment` (schema.prisma:168-189). Each trainer gets a solo gym as `owner` the first time it is needed (src/lib/gym/ensureOwnerGymForTrainer.ts:14-48). The rule "trainer coaches athlete" is: both have active memberships in the same gym, AND either the gym has a single owner/coach or a CoachAssignment row exists (src/lib/gym/coachAthleteGraph.ts:12-23, 123-171; wrapper src/lib/gym/trainerCoachesAthlete.ts:9-14).
  - A link is made by `ensureCoachAthleteLink`, which creates the owner gym, the athlete membership, the assignment and a personal program (src/lib/gym/ensureCoachAthleteLink.ts:16-88).
  - A link is removed by `removeCoachAthleteLink`, which deletes the assignment and suspends the membership when it was the last one (src/lib/gym/removeCoachAthleteLink.ts:12-52).
  - The gym layer gates: billing (`assertCanManageGymBilling`: admin, or an active owner/coach of the gym, src/lib/payments/assertCanManageGymBilling.ts:8-27), program ownership (the program's gym must be the trainer's *owner* gym, src/lib/programs/getTrainerGymId.ts:6-13), program follow (an active athlete membership, src/lib/programs/actions/followProgram.ts:44-57), and all "coaches this athlete" checks.
  - `staff` and `invited` are never written by app code (inferred: they exist only in the data model).
- **Authorization pipeline**: every server action except `logout` and `stopImpersonate` runs through `runAction`. It checks auth, then zod validation, then runs the handler, and maps typed errors to `ActionResult` with Spanish `userMessage`s (src/lib/serverActions/runAction.ts:90-138; src/lib/serverActions/actionResult.ts:33-40). Auth is checked before validation (runAction.ts:112-130).

### 2.2 Signed-out visitor
- Can reach only `/login`, `/invite` and `/invite/*` (src/middleware.ts:10-16). Every other path redirects to `/login` (src/middleware.ts:32-34). The middleware matcher lets static assets, `favicon.ico` and `manifest.webmanifest` through (src/middleware.ts:39-49).
- Can: log in (src/lib/auth/actions/login.ts); open an invite link and create an account, or link an existing account to a trainer by entering its password (src/app/invite/[token]/page.tsx; src/lib/auth/actions/acceptInvite.ts).
- Cannot: sign up without an invite, reset a password or verify an email. No such routes or actions exist.
- Enforcement: the edge middleware checks only that the cookie decrypts and has not expired (src/lib/auth/session.edge.ts:66-122). It does not check the DB. Layouts then load the user row (`getUser`, src/lib/auth/getUser.ts:24-45).
  - Edge case (inferred, not tested): a still-valid cookie for a deleted user can loop. The layout sends the user to `/login`, and the middleware sends `/login` back to `/` (src/app/(athlete)/layout.tsx:12; src/middleware.ts:28-30).

### 2.3 Athlete (`role=athlete`)
- Area: the `(athlete)` route group: `/`, `/{week}/{day}`, `/week`, `/stats`, `/me`, `/me/coaches`, `/me/coaches/[trainerId]`, `/me/programas`. Bottom NavDock: Entrenar `/`, Progreso `/stats`, Perfil `/me` (src/components/ui/NavDock.tsx:17-41). The layout also mounts `OutboxSync` (src/app/(athlete)/layout.tsx:16-21).
- Can:
  - log their own coach-written calendar: complete, uncomplete, skip and edit sets; complete or skip a whole exercise; run rest, timed-set and EMOM timers;
  - skip or recover a day (with a reason) or a week;
  - substitute an exercise and revert it;
  - submit session feedback;
  - follow or unfollow published gym programs, and train or skip program days;
  - view stats;
  - see coaches and their own payment status (read-only);
  - accept a pending trainer invite, or leave a trainer;
  - log out.
- Cannot: edit their profile (`/me` has no editable fields, src/app/(athlete)/me/page.tsx:72-106; `updateAthleteProfile` is `auth: "trainer"`); record payments (`AthleteBillingClient canEdit={false}`, src/app/(athlete)/me/coaches/[trainerId]/page.tsx:36-41); change their password or timezone.
- Enforcement:
  - Route guard: the `(athlete)` layout redirects no user to `/login` and only `trainer` to `/trainer/athletes` (src/app/(athlete)/layout.tsx:11-14).
  - Data scoping: every page reads by session `user.id`, and no athlete page takes an athlete id from the URL (src/app/(athlete)/[week]/[day]/page.tsx:57; page.tsx:25; week/page.tsx:61; stats/page.tsx:201-356).
  - Workout actions use the default `auth: "user"` and check that `Session.athleteId === user.id` (src/lib/workouts/authorization.ts:127-223; skipSession.ts:43-45; skipWeek.ts:21-22).
- Mismatches:
  - The bulk set check `ensureAthleteOwnsSets` silently skips unknown ids (authorization.ts:137-148).
  - A skip-day reason is required in the UI (SkipDayDialog.tsx:39) but optional on the server (skipSession.ts:14).
  - RPE is 6–10 in the UI but 1–10 on the server (logSet.ts:23; submitSessionFeedback.ts:12).
  - The lock icon on pending days in the day picker is decorative; navigation still works (DayPickerDrawer.tsx:564-565).
  - `leaveTrainer` checks neither the role nor that the link exists (src/lib/athlete/actions/leaveTrainer.ts:18-21).
  - `followProgram` does not check for an existing enrollment. The UI hides "Seguir", and a repeat call falls to the unique index, then P2002, then "Ya existe un registro igual." (inferred; runAction.ts:49-51).

### 2.4 Trainer (`role=trainer`)
- Area: `/trainer/**` inside `AppShell`. The desktop sidebar and the mobile TabBar have Atletas, Programas, Biblioteca, Pagos and Invitaciones (src/components/trainer/TrainerNav.tsx:8-14). The sidebar collapse state is a cookie, toggled with Cmd/Ctrl+B (src/components/ui/AppShell.tsx:45-62).
- Can:
  - view the roster and each athlete's Panel (dashboard), Programa (week overview) and Progreso (stats);
  - edit the athlete profile;
  - author athlete calendar weeks and program template weeks;
  - create, edit, publish, archive and assign programs;
  - manage their own exercise library;
  - invite athletes (3 slots) and revoke invites;
  - set the gym fee, set per-athlete fee and start date, record and delete payments, and export a CSV;
  - dismiss and restore alerts, and reply to athlete set notes.
- Enforcement:
  - Route guard: the trainer layout redirects no user to `/login` and every non-trainer to `/` (src/app/trainer/layout.tsx:14-16).
  - Actions use `auth: "trainer"`, plus ownership through one of:
    - (a) the coach link: `trainerCoachesAthlete` / `requireTrainerForAthlete` (src/lib/trainer/requireTrainerForAthlete.ts:12-23);
    - (b) the `Session.trainerId` stamp plus the current link (`ensureTrainerOwns*` with `assertStillCoaches`, src/lib/workouts/authorization.ts:108-123, 151-252);
    - (c) the program belongs to the trainer's owner gym.
  - Trainers cannot use the athlete area: it redirects them to `/trainer/athletes` (src/app/(athlete)/layout.tsx:14).
- Server weaker than its own rule:
  - `addExerciseToBlock`, `setBlockType`, `reorderExercise` and the dead `updateBlockSeriesCount` check only `session.trainerId === user.id`, not the current link (src/lib/trainer/actions/addExerciseToBlock.ts:55; setBlockType.ts:55; reorderExercise.ts:59-63; updateBlockSeriesCount.ts:47). This goes against the comment at authorization.ts:108-113 ("the stamp alone must never authorize a write"). After an unlink, the former trainer can still call these on the ex-athlete's sessions, although the UI hides the page (getAthleteWeek.ts:101-104).
  - Payment actions (`addPayment`, `deletePayment`, `setGymBilling`, `setMembershipBilling`) use the default `auth: "user"`. They are gated by `assertCanManageGymBilling`, which ignores CoachAssignment. Any active coach of a shared gym can bill any athlete of that gym, and any coach (not only the owner) can change the gym fee. `trainerId` comes from the client (src/lib/payments/actions/addPayment.ts:34-44; src/lib/payments/membershipBilling.ts:29-75; setGymBilling.ts:27). Athletes are refused, with "No tenés permiso para hacer esto."
  - `assignProgramToAthlete` never checks `publishedAt`, so unpublished programs can be assigned (src/lib/programs/actions/assignProgramToAthlete.ts:24-48).
  - `createExercise` and `updateTrainerExercise` use the default `auth: "user"` and check the role (trainer or admin) and the owner in the handler (src/lib/trainer/actions/createExercise.ts:37-56; src/lib/trainer/actions/updateExercise.ts:41-45).
- Inconsistent "not your athlete" handling: the Programa tab shows an empty "Sin entrenamientos" 200 page (src/app/trainer/athletes/[athleteId]/page.tsx:39-55). Panel and Progreso throw `AuthorizationError`, which shows the error screen (src/lib/dashboard/getAthleteDashboard.ts:197-201; src/lib/trainer/getAthleteStatsForTrainer.ts:16-21). The week editor returns a 404 (week/[weekNumber]/page.tsx:47).
- Side effect on read: `getTrainerGymId` creates a solo gym the first time a page needs it, including a GET of `/trainer/programs` (src/lib/programs/listProgramsForTrainer.ts:23; ensureOwnerGymForTrainer.ts:31-47).
- UI gaps: there is no logout on mobile. Logout lives only in the desktop sidebar (`hidden … md:flex`, src/components/ui/AppSidebar.tsx:91, 175-188), and the TabBar has only nav links. There is no `/trainer` index page, so `/trainer` returns a 404 (inferred: src/app/trainer/page.tsx does not exist).

### 2.5 Admin (`role=admin`)
- Area: `/admin/**` inside `AppShell` with AdminNav: Inicio, Trainers, Atletas, Invitaciones, Ejercicios (src/components/admin/AdminNav.tsx:8-14).
- Can:
  - create, renew, revoke and copy invites for the roles athlete and trainer (admin cannot be invited, src/lib/validation/userRole.ts:6-9);
  - browse users, and edit a user's name, email and role;
  - link and unlink trainer–athlete pairs;
  - edit any pair's billing and payments;
  - create, edit and delete global exercises;
  - impersonate any other user;
  - view `/admin/design`.
- Enforcement: the admin layout redirects no user to `/login` and every non-admin to `/` (src/app/admin/layout.tsx:15-17). Every `src/lib/admin/actions/*` action uses `auth: "admin"`, so the server checks too.
- Shared screens and role switching:
  - Admins pass the athlete layout, because it bounces only trainers (src/app/(athlete)/layout.tsx:14). An admin can therefore use `/`, `/week`, `/stats` and `/me/*` as an athlete, with their own data only.
  - The admin sidebar profile row links to `/me` (src/app/admin/layout.tsx:25), and the mobile admin home has an avatar link to `/me` (src/app/admin/page.tsx:93-99).
  - `/me` shows the admin a "Panel de admin" link back to `/admin` (src/app/(athlete)/me/page.tsx:59-67).
  - Admins can be coached: through `linkTrainerAthlete` (src/lib/admin/actions/linkTrainerAthlete.ts:43-54), through `acceptInvite` for an existing account (acceptInvite.ts:97-105), and through `acceptPendingTrainerInvite` (acceptPendingTrainerInvite.ts:31-36).
  - Admins cannot open `/trainer/*`: they are redirected to `/`, which is the athlete area (src/app/trainer/layout.tsx:16).
  - An admin who opens `/login` while signed in goes to `/` (the athlete home), not to `/admin` (src/middleware.ts:29).
- Impersonation: the cookie becomes `{userId: target, impersonatorId: admin}` (src/lib/auth/actions/startImpersonate.ts:54). Every guard then sees the target's role (src/lib/auth/getUser.ts:24-45). The target can be another admin; only self and nested impersonation are blocked (startImpersonate.ts:31-43).
  - The red banner "Viendo como …" with "Salir" shows on every page (src/app/layout.tsx:43-55; src/components/auth/ImpersonationBanner.tsx).
  - `stopImpersonate` checks only that `impersonatorId` is present (src/lib/auth/actions/stopImpersonate.ts:13-30).
  - Logging out while impersonating ends the admin session too (inferred from logout.ts:7 and cookies.ts:47-50).
  - The only audit trail is `console.log` (src/lib/logger.ts:4-7).
- Server weaker than the UI:
  - Admin linking ignores the 3-slot trainer cap that trainer invites enforce (linkTrainerAthlete.ts has no slot check; claimTrainerInvite.ts:42-50 has one).
  - Admin `updateExercise` and `deleteExercise` accept any exercise id, not only global ones (src/lib/admin/actions/updateExercise.ts:39-54; deleteExercise.ts:19-53).
  - The "last admin" guard in `updateUser` cannot be reached from the UI. Changing your own role is blocked first, and demoting another admin always leaves the caller as an admin (src/lib/admin/actions/updateUser.ts:63-78) (inferred).
  - The seed links a trainer-role user as an athlete (prisma/seed.ts:296-301), which `linkTrainerAthlete` refuses.

### 2.6 Any signed-in role
- `/preview/*` has no role check (src/app/preview/layout.tsx:5-16), and nothing links to it.
- Logout works for every role: `/me` for athletes and admins, the sidebar for trainers and admins on desktop.
- `/invite/[token]` is open to signed-in users (src/middleware.ts:5-9) and shows the form, but `acceptInvite` refuses any signed-in caller (acceptInvite.ts:49-55). See the invite flows.

## 3. Flows

Flow ids: A = athlete, T = trainer. Other flows are named. Each step gives the screen or action with file:line, the server call, and whether the app navigates or the same screen changes.

### 3.1 Signed-out visitor

#### Flow: Log in
- Who: signed-out visitor (any role's account).
- Entry: `/login`. You reach it through a middleware redirect from any protected path (src/middleware.ts:32-34), the "Inicia sesión" link on a used invite (src/app/invite/[token]/page.tsx:52-54), or after logout (src/lib/auth/actions/logout.ts:8).
- Steps:
  1. The login screen shows "Bienvenido" and LoginForm (src/app/login/page.tsx:6-22). The form has Email and Password fields, both HTML `required` (src/app/login/LoginForm.tsx:46-54, 72-80).
  2. Submit "Ingresar" (button text changes to "Ingresando..." with a spinner while pending; LoginForm.tsx:91-100). This calls the server action `login(formData)` through `useActionState` (LoginForm.tsx:13-22).
  3. On the server, `runAction({ auth: "public" })` validates email format and that the password is not empty (src/lib/auth/actions/login.ts:14-17). Next it records a rate-limit attempt for the lowercased email (login.ts:28), looks up the user, checks the bcrypt password (login.ts:30-47), clears the limiter (login.ts:48) and writes a 7-day httpOnly cookie (login.ts:50; cookies.ts:7-32).
  4. Redirect: `redirect(roleLandingPath(role))` sends athletes to `/`, trainers to `/trainer/athletes` and admins to `/admin` (login.ts:51; roleLanding.ts:4-14). For athletes `/` then redirects again to the suggested workout day (src/app/(athlete)/page.tsx:33,47; flow A1).
- Happy path end: the role's landing screen.
- Errors and edges:
  - Bad email format: field error "Email inválido" under Email (login.ts:15; LoginForm.tsx:55-62, testid `login-email-error`).
  - Empty password (only if HTML `required` is bypassed): "Ingresá tu contraseña" under Password (login.ts:16; LoginForm.tsx:81-88; e2e/auth.spec.ts:26-35).
  - Unknown email, account without passwordHash, or wrong password: the same banner "Email o contraseña incorrectos" (login.ts:35-47; LoginForm.tsx:30-37, testid `login-error`; e2e/auth.spec.ts:17-24). The generic copy is there to prevent user enumeration (login.ts:34).
  - More than 10 attempts in 15 minutes for one email: banner "Demasiados intentos. Esperá unos minutos y probá de nuevo." This applies even with the correct password (src/lib/auth/rateLimit.ts:8-24; login.test.ts:165). The limiter is in memory, keyed by email, and resets on redeploy (rateLimit.ts:4-7).
  - Already signed in and opens `/login`: middleware redirects to `/` (middleware.ts:28-30; e2e/auth.spec.ts:46-61). A trainer is then redirected again to `/trainer/athletes` by the athlete layout (src/app/(athlete)/layout.tsx:14). An admin stays on the athlete home `/`, not on `/admin` (inferred from middleware.ts:29 + athlete layout).
- Notes: field labels are English ("Email", "Password") while the rest of the UI is Spanish (LoginForm.tsx:44,70). Validation runs before the rate limit is recorded (runAction.ts:119-130 runs before the handler), so malformed emails do not count.

#### Flow: Accept invite, new account
- Who: signed-out visitor holding a link `/invite/<token>`. The admin made it (role athlete or trainer) or a trainer made it (role athlete with `trainerInviteFromId`).
- Entry: `/invite/[token]`, a public path (middleware.ts:10-16). The link is shared by hand: the admin "Copiar link" button (src/app/admin/invites/InvitesClient.tsx:97-106) or the trainer copy/WhatsApp share (src/app/trainer/invites/TrainerInvitesClient.tsx:54-61; src/lib/invites/inviteShare.ts:2-9). No email is sent.
- Steps:
  1. The server page loads the invite by token (src/app/invite/[token]/page.tsx:15-25). For a pending, unexpired invite it checks whether a user already has that email (page.tsx:73-77). With no such user it renders `AcceptInviteClient` in mode "new" under the title "Aceptar invitación" (page.tsx:80-93).
  2. The card shows "<trainer> te invitó como atleta" for a trainer invite, or "Invitado como" + email + raw role (for example `athlete`) for an admin invite (AcceptInviteClient.tsx:61-74). The form has Nombre (required, max 100) and Contraseña (required, min 8, max 72) (AcceptInviteClient.tsx:84-117).
  3. Submit "Aceptar invitación" (shows "Creando cuenta..." while pending; AcceptInviteClient.tsx:44-50, 119-127). This calls the server action `acceptInvite(formData)` (AcceptInviteClient.tsx:30-37).
  4. On the server (`auth: "public"`): it refuses when a session exists (acceptInvite.ts:49-55) and re-checks token, status and expiry (acceptInvite.ts:57-77). For a new email (acceptInvite.ts:132-166), one transaction claims the invite pending->accepted (src/lib/invites/claimTrainerInvite.ts:29-40) and creates the user with `role = invite.role` (acceptInvite.ts:147-154). For a trainer invite it also checks the trainer's slot count (`TRAINER_MAX_SLOTS = 3` linked athletes; claimTrainerInvite.ts:42-50, src/lib/trainer/limits.ts:5) and links the pair (acceptInvite.ts:155-162).
  5. After the transaction it writes the session cookie and calls `redirect("/")` for every role (acceptInvite.ts:178-181).
- Happy path end: athletes land on `/` and then go on to the suggested day or the week view (e2e/admin.spec.ts:45-47). A new trainer (admin-issued trainer invite) lands on `/`, and the athlete layout redirects again to `/trainer/athletes` (src/app/(athlete)/layout.tsx:14) (inferred chain).
- Errors and edges (the page shows these before the form; the action repeats the checks):
  - Unknown token: page "Invitación inválida", "Este link no es válido. Pedí una nueva invitación al admin." (page.tsx:27-35). Action: "Este link de invitación no es válido" (acceptInvite.ts:58-62).
  - Revoked: page "Invitación revocada", "Esta invitación fue revocada. Pedí una nueva al admin." (page.tsx:37-45). Action: "Esta invitación fue revocada" (acceptInvite.ts:63-67).
  - Already accepted: page "Invitación ya usada" with a link to `/login` (page.tsx:47-59). Action: "Esta invitación ya fue usada. Probá iniciar sesión." (acceptInvite.ts:68-72).
  - Expired: page "Invitación expirada", "Este link expiró. Pedí una nueva invitación al admin." (page.tsx:61-69). Action: "Esta invitación venció" (acceptInvite.ts:73-77).
  - Missing name (HTML bypass): field error "Ingresá tu nombre" (acceptInvite.ts:134-138; AcceptInviteClient.tsx:88-95).
  - Password under 8 / over 72: field errors "La contraseña debe tener al menos 8 caracteres" / "...como máximo 72 caracteres" (acceptInvite.ts:31-34; AcceptInviteClient.tsx:109-116).
  - Name over 100: "El nombre es demasiado largo" (acceptInvite.ts:30).
  - Trainer slots full: banner "Este entrenador no tiene lugares disponibles. Pedile una invitación nueva." (claimTrainerInvite.ts:18-26). The transaction rolls back, so no user is created and the invite stays pending (acceptInvite.ts:142-164).
  - Race (revoked or claimed while the form is open): banner "Esta invitación ya fue usada. Probá iniciar sesión." (acceptInvite.ts:167-173).
  - Signed-in visitor: see the next flow's notes.
- Notes:
  - The copy says "Pedí una nueva invitación al admin" even for trainer-issued invites (page.tsx:31,41,65).
  - The new-user branch has no rate limit (only the existing-user branch calls assertNotRateLimited, acceptInvite.ts:112).
  - The redirect is `/` regardless of role, while login uses `roleLandingPath` (acceptInvite.ts:181 vs login.ts:51).
  - The page's existing-user lookup uses `invite.email` as stored (page.tsx:73-76). The action lowercases it (acceptInvite.ts:79). Both admin and trainer invite creation store lowercased email (admin: `emailLower`, src/lib/admin/actions/createInvite.ts:16), so in practice they match (inferred for trainer invites).

#### Flow: Accept invite, existing account (link to a trainer)
- Who: signed-out visitor whose email already has an account and who holds a trainer-issued invite.
- Entry: `/invite/[token]` as above.
- Steps:
  1. The page finds an existing user for the invite email and renders mode "existing" (page.tsx:73-77). The card shows "Confirmá tu cuenta" plus the help line "Ya tenés una cuenta. Ingresá tu contraseña para sumar este entrenador." The form shows only Contraseña (AcceptInviteClient.tsx:67-81, 84-97).
  2. Submit "Confirmar y vincular" ("Confirmando..." while pending; AcceptInviteClient.tsx:44-50). This calls the server action `acceptInvite`.
  3. On the server, the existing-user branch (acceptInvite.ts:85-131) checks, in order: the invite has `trainerInviteFromId`; the account is athlete or admin; the account has a passwordHash; the rate limit; the password. Then a transaction claims the invite, checks the trainer's slot count and links the pair (claimTrainerInvite.ts:58-65).
  4. It writes the session cookie for the existing user, then `redirect("/")` (acceptInvite.ts:180-181).
- Happy path end: `/` (athlete home) with the new trainer linked.
- Errors and edges:
  - Admin-issued invite (no trainerInviteFromId) whose email now has an account: "Ya existe una cuenta con este email. Iniciá sesión." (acceptInvite.ts:90-95). The page still renders the "existing" form with "sumar este entrenador" copy, so the user only learns this on submit (page.tsx:73-77; AcceptInviteClient.tsx:76-80).
  - Account is a trainer: "Esa cuenta es de entrenador y no puede ser entrenada." (acceptInvite.ts:97-105). The page does not pre-check this.
  - Account without password: "Esta cuenta no tiene contraseña. Contactá a un admin." (acceptInvite.ts:106-111).
  - Wrong password: "Contraseña incorrecta" (acceptInvite.ts:117-121). This is not generic, unlike login.
  - Rate limit (10 per 15 minutes per email, shared with login): "Demasiados intentos..." (acceptInvite.ts:112; rateLimit.ts:13-24).
  - Slots full: "Este entrenador no tiene lugares disponibles..." (claimTrainerInvite.ts:18-26; acceptInvite.test.ts:474).
  - Password shorter than 8 is rejected by the schema before the password check, even when the real password is shorter (acceptInvite.ts:31-34) (inferred edge).
- Notes, logged-in visitor on /invite/[token]: middleware keeps `/invite/*` open for signed-in users, with the comment "the accept flow supports linking an invite to an existing logged-in account" (middleware.ts:5-9). The page does no session check and renders the same form (page.tsx:12-93). But the action refuses any signed-in caller with "Ya tenés una sesión iniciada. Cerrá sesión antes de aceptar una invitación." (acceptInvite.ts:49-55; acceptInvite.test.ts:181). This is inconsistent: the middleware comment describes behavior that the action blocks. The working logged-in path is elsewhere: `/me/coaches` lists pending trainer invites for the session email (src/lib/athlete/getPendingTrainerInvites.ts:21-40) and accepts them by id without a password through `acceptPendingTrainerInvite` (src/lib/athlete/actions/acceptPendingTrainerInvite.ts:24-78; UI in src/app/(athlete)/me/coaches/PendingInviteCard.tsx, flow A16).

### 3.2 Any signed-in role

#### Flow: Log out
- Who: any signed-in role.
- Entry: "Cerrar sesión" in the sidebar of the trainer and admin areas (src/components/ui/AppSidebar.tsx:175-188), or the "Cerrar sesión" button on `/me` for athletes and admins (src/app/(athlete)/me/page.tsx:98-105).
- Steps:
  1. A form posts to the server action `logout` (AppSidebar.tsx:175; me/page.tsx:98). It is not wrapped in runAction and does no auth check (src/lib/auth/actions/logout.ts:6-9).
  2. It deletes the `session` cookie (cookies.ts:47-50) and calls `redirect("/login")` (logout.ts:8).
- Happy path end: `/login`.
- Errors and edges: none surfaced; it always succeeds.
- Notes: while impersonating, logout deletes the whole cookie, including `impersonatorId`. The admin is fully signed out and not returned to `/admin` (inferred from logout.ts:7 + cookies.ts:47-50). Sessions are stateless: there is no server-side session row to revoke (cookies.ts; schema.prisma has no Session-auth model).

### 3.3 Athlete (and admin using the athlete area)

#### A1. Home "Hoy" landing and redirect
- Who: athlete, admin (signed in, not trainer).
- Entry: `/`. Reached after login (`roleLandingPath` athlete → `/`, src/lib/auth/roleLanding.ts:11-12), after invite acceptance (`redirect("/")`, acceptInvite.ts:181), from the NavDock "Entrenar" tab (NavDock.tsx:19-26), and from the not-found link "Ir a mi entrenamiento" (src/app/(athlete)/not-found.tsx:5).
- Steps:
  1. Server page `HomePage` loads `getSuggestedSession(user.id)` and `getFollowedPrograms(user.id)` (src/app/(athlete)/page.tsx:22-27). Server read only. `getSuggestedSession` → `suggestDestination` finds today's week in the athlete's timezone, or else the latest week. It returns the first unresolved day, or `week-complete` with counts, or `no-workout` (src/lib/workouts/getSuggestedSession.ts:51-151).
  2. Branch, **no followed programs** (page.tsx:29-48):
     - `kind: "day"` → `redirect("/{week}/{day}")` (page.tsx:32-34; suggestedHref.ts:5-6).
     - `kind: "week-complete"` → renders `WeekCompleteScreen` on the same URL `/`, with "No te quedan entrenamientos", a body built by `weekCompleteBody`, a "Ver la semana" link → `/week?week=N`, and, only when published programs exist, "Ver programas" → `/me/programas` (page.tsx:35-46; src/components/athlete/WeekCompleteScreen.tsx:7-66).
     - `kind: "no-workout"` → `redirect("/week")` (page.tsx:47; suggestedHref.ts:9-10).
  3. Branch, **one or more followed programs** (page.tsx:50-79): renders the "Hoy" page on `/` with:
     - if `kind: "day"`, a "Seguí donde dejaste" card with a "Continuar" link → `/{w}/{d}` (page.tsx:52-68);
     - if `week-complete`, a one-line note (page.tsx:69-76);
     - always `ProgramPicker` (flow A10).
- Happy path end: the workout day `/{w}/{d}`, or the Hoy page with the program picker.
- Errors and edges:
  - The session vanishes mid-request → `getSessionUser` redirects to `/login` (src/lib/auth/getSessionUser.ts:13-14).
  - Personal (coach) program enrollments count in `getFollowedPrograms` only when the program has template sessions (athleteId null). Personal programs have none, so they drop out (src/lib/programs/getFollowedPrograms.ts:39-41) (inferred: personal programs hold athlete-bound sessions, not templates; ensurePersonalProgram.ts:28-37).
- Notes:
  - With followed programs, Home never auto-redirects, even when a coach day is pending. It shows a "Continuar" card instead (page.tsx:29-31 comment).
  - The e2e test accepts `/N/N`, `/week` or `/` as the landing (e2e/navigation.spec.ts:4-8).

#### A2. Workout day: view and navigate blocks
- Who: athlete, admin.
- Entry: `/{week}/{day}`. Reached by the Home redirect, the day picker (A7), the `/week` day rows (`day-row-N` links, src/components/athlete/AthleteWeekList.tsx:40-43), the program picker "Entrenar" (A10), or a direct URL.
- Steps:
  1. Server page parses params strictly. A non-integer or a value below 1 → `notFound()` (src/app/(athlete)/[week]/[day]/page.tsx:47-48; src/lib/validation/routeParams.ts:7-11). `?block` is parsed leniently, and a bad value becomes 0 (page.tsx:50; routeParams.ts:14-22).
  2. `getSession(user.id, week, day)`. If null → `notFound()` → the athlete not-found screen "Página no encontrada" with the tab bar (page.tsx:57-60; src/app/(athlete)/not-found.tsx; e2e/navigation.spec.ts:138-147).
  3. The page streams these without blocking paint: `OverdueBanner` (A15), the exercise history promise (for the drawers), and the picker payload promise (page.tsx:55, 62-82).
  4. Client `WorkoutViewer` renders `WorkoutHeader` with "Semana N · {Monday date}", "Día N" plus a day status badge, and block tabs A/B/… with status dots (src/components/workout/WorkoutViewer.tsx:362-374; src/components/workout/WorkoutHeader.tsx:39-115). Blocks with no exercises are hidden. Blocks sort by role (warmup → main → cooldown), then by order (WorkoutViewer.tsx:262-268).
  5. Tap a block tab or swipe horizontally on the content (`useBlockSwipe`) → `navigateToBlock`: local state plus `window.history.replaceState` `?block=N`, with **no server round trip** (WorkoutViewer.tsx:319-334; src/lib/ui/replaceSearchParam.ts:7-11). Same screen; the URL query changes. A slide animation runs on swipe (WorkoutViewer.tsx:411-420). Tested in e2e/workout.spec.ts:33-48 and e2e/workout-mobile.spec.ts:80-172.
  6. A one-time gesture hint "Tap: completar · Doble tap: editar · Mantener: saltar" shows on the first visit, using the localStorage key `gb:gesture-hint-seen` (src/components/workout/GestureHint.tsx:5-31).
  7. Tap the exercise name → `ExerciseDetailDrawer` (same URL, drawer). It shows the name, tags, a YouTube embed (or an external link when the URL is not YouTube), the coach comment "Comentario del Entrenador", coach set notes, and history (src/components/workout/ExerciseDetailDrawer.tsx:40-130; WorkoutViewer.tsx:486-505). History streams in, with an empty-history fallback while pending (WorkoutViewer.tsx:487-498).
- Happy path end: same screen.
- Errors and edges:
  - `/999/9` → not-found screen (e2e/navigation.spec.ts:141-147).
  - `?block=` beyond the range → `activeBlock` is undefined, so the content area is empty (WorkoutViewer.tsx:269, 421) (inferred).
- Notes:
  - Block navigation deliberately avoids `router.replace` (WorkoutViewer.tsx:317-318 comment).
  - Every overlay is a static import, so the view works offline (WorkoutViewer.tsx:55-59).

#### A3. Complete, uncomplete and skip sets (tap gestures, optimistic, outbox-backed)
- Who: athlete, admin.
- Entry: the set pills on `/{w}/{d}` (`SetPill` inside `ExerciseCard`, src/components/workout/ExerciseCard.tsx:169-217).
- Steps:
  1. **Tap a pending pill** → optimistic: this set and every earlier pending, non-skipped set of the exercise are marked complete (`completeMany`) (src/components/workout/useSetCompletion.ts:253-273). Server: `logSets({ setIds, completed: true })` through `useSetActions.completeSetAndPrevious` (src/lib/workouts/useSetActions.ts:121-145; src/lib/workouts/actions/logSets.ts:20-68). Missing actuals are copied from the resolved prescription (logSets.ts:45-63; src/lib/workouts/setLogging.ts:53-76). No revalidate. Same screen. A rest timer starts (A6).
  2. **Tap a completed pill** → optimistic uncomplete → `logSet({ setId, completed: false })` (useSetCompletion.ts:245-252; useSetActions.ts:107-115; src/lib/workouts/actions/logSet.ts:27-96).
  3. **Tap a skipped pill** → optimistic complete → `logSet({ completed: true })`. This un-skips the set (useSetCompletion.ts:228-243; logSet.ts:84-92).
  4. **Long-press a pill** → toggle skip → `skipSet({ setId, skipped })` (useSetCompletion.ts:286-315; src/lib/workouts/actions/skipSet.ts:15-35). Skipping uncompletes the set. Tested in e2e/workout.spec.ts:197-211 and e2e/workout-mobile.spec.ts:44-55.
  5. **Exercise toggle button, tap** → if nothing is done, complete all: `logSets(all, true)`. Else reset all: `logSets(all, false)` then `skipSets(all, false)` (useSetCompletion.ts:317-352; useSetActions.ts:161-186; ExerciseCard.tsx:64-67, 117-150). Tested in e2e/workout.spec.ts:346-368.
  6. **Exercise toggle button, long-press** → skip all with `skipSets(all, true)`, or unskip all when everything is skipped (useSetCompletion.ts:354-393; useSetActions.ts:188-208; src/lib/workouts/actions/skipSets.ts:15-35).
  7. All writes run in series through the app-wide `withSetMutationGate` (src/lib/workouts/setMutationGate.ts:15-23; src/hooks/useMutationRunner.ts:20-29). While a write is in flight, the card's pill taps are ignored and the card dims and shows a spinner (ExerciseCard.tsx:79, 132-140, 201-216).
  8. After a server-confirmed write that moves an exercise into or out of "done", `onExerciseFinishedChange` → `router.refresh()`, but only when the outbox is empty (WorkoutViewer.tsx:255-256; useSetCompletion.ts:215-221). This refreshes the header badges, day status and session-end prompt.
- Happy path end: same screen with the pills updated. When the whole day is resolved, the session-end modal opens (A5).
- Errors and edges:
  - The server returns `ok:false` (validation or auth) → `unwrap` throws → the optimistic state rolls back and the top banner shows "No se pudo guardar. Probá de nuevo." (`workout-action-error`) (useSetActions.ts:36-48; useSetCompletion.ts:238-241, 248-251, 268-272, 304-312; WorkoutViewer.tsx:376-380; src/components/workout/workoutSessionContext.tsx:12).
  - The invoke rejects because the network is down → offline outbox (A4). No rollback.
  - A set owned by another athlete → `AuthorizationError` → rollback and banner (authorization.ts:127-148).
  - A bulk call with unknown set ids → silently ignored (authorization.ts:137-148).
- Notes:
  - Set writes do not call `revalidatePath`. The client is optimistic (logSetCompletingPrevious.ts:17-21 comment).
  - `ExerciseCard` keys include the completed count, so server refreshes remount the cards (src/components/workout/BlockContent.tsx:86-97).
  - Double-tap is disambiguated with about a 250 ms delay (e2e/workout.spec.ts:83-84).

#### A4. Offline outbox (set writes while offline)
- Who: athlete, admin.
- Entry: any set write from A3, A6 (the set-timer finish) or A8 (the edit-drawer save) whose server-action invocation **rejects**.
- Steps:
  1. `invokeOrEnqueue` catches the rejection → `enqueueOutbox(entry)` into localStorage `bloc.setOutbox.v1`. The optimistic UI is kept (useSetActions.ts:36-48; src/lib/workouts/outbox.ts:60, 125-140). The queue holds at most 200 entries; when full, the oldest is dropped and counted (outbox.ts:62, 135-138).
  2. `WorkoutViewer` shows "Cambios sin sincronizar (N) — se guardarán automáticamente al reconectar." (`outbox-pending`) (WorkoutViewer.tsx:382-392).
  3. `OutboxSync` (mounted in the athlete layout) drains the queue on mount, on `online`, on tab `visibilitychange` → visible, and every 30 s while the queue is not empty (src/components/workout/OutboxSync.tsx:19-56). `drainOutbox` replays first-in, first-out through the mutation gate (outbox.ts:171-205).
  4. When at least one entry leaves the queue → `router.refresh()` (OutboxSync.tsx:26-28).
  5. On reload while offline, the pills fold the queued end state over the server state (`pendingSetOverlay`) (outbox.ts:212-248; useSetCompletion.ts:125-140, 201-209).
- Happy path end: the queue empties, the notice hides, and the server has the writes (e2e/workout.spec.ts:370-412).
- Errors and edges:
  - A replay that resolves `ok:false` is dropped and counted. The red banner reads "Un cambio guardado sin conexión fue rechazado por el servidor. Revisá tus series." (or the plural "N cambios …") (`outbox-dropped`) (outbox.ts:196-198; WorkoutViewer.tsx:394-405).
  - A replay that rejects again stops the drain and keeps the entry. An entry older than 48 h is dropped on its next rejection (outbox.ts:61, 186-194).
  - localStorage quota or private mode → the write is swallowed and only the optimistic UI remains (outbox.ts:99-107).
- Notes:
  - The dropped count is per page load only (outbox.ts:83).
  - Replayed completions get the server time as `completedAt`, so the session duration can read long (outbox.ts:15-16).
  - Not covered by the outbox: EMOM complete (A6b), skip day or week (A7), substitute (A9), session feedback (A5), program actions.

#### A5. Session end: feedback modal
- Who: athlete, admin.
- Entry: automatic on `/{w}/{d}` when every set of the day is completed or skipped, the day is not all-skipped, `sessionFinishedAt` is null, and the modal has not been dismissed in this mount (WorkoutViewer.tsx:311-315, 434-446).
- Steps:
  1. `SessionEndModal` (same URL, modal) shows "¡Listo!", "Terminaste la rutina en {duration}" (the time between the first and last logged set), and a muscle map of the session groups. Inputs: "¿Cómo estuvo?" 1-5, "RPE de la sesión" 6-10, and "Nota para tu entrenador" (max 500) (src/components/workout/SessionEndModal.tsx:72-182).
  2. "Guardar" → `submitSessionFeedback({ sessionId, sessionEnjoyment, sessionRpe, sessionNote })`. "Ahora no", a backdrop click or close → the same action with nulls (SessionEndModal.tsx:47-69, 190-211). The server checks ownership, sets `sessionFinishedAt=now` plus the feedback, and calls `revalidatePath("/")` and `revalidatePath("/[week]/[day]","page")` (src/lib/workouts/actions/submitSessionFeedback.ts:21-46).
  3. On success → `onDone` → the modal closes (local state). The page re-renders from revalidation, and the modal stays closed because `sessionFinishedAt` is now set.
- Happy path end: the same workout screen without the modal.
- Errors and edges:
  - Failure → inline "No se pudo guardar. Probá de nuevo." (`session-end-error`). The modal stays open for a retry (SessionEndModal.tsx:62-67, 184-188).
  - Muscle-map chunk fails offline → `SilentBoundary` hides the map only (SessionEndModal.tsx:108-113).
- Notes:
  - Even "Ahora no" is a server write (it marks the day finished).
  - The coach sees this feedback; `getAthleteProgress.latestReply` feeds the athlete's CoachReplyCard (A13).

#### A6. Timers: rest, timed set, EMOM
- Who: athlete, admin.
- Entry: `/{w}/{d}`.
- Steps:
  - (a) **Rest timer**: starts after any completion that leaves sets remaining in that exercise. It uses the coach-prescribed rest (exercise rest overrides block rest), or else the athlete's stored preference (60/90/120, default 90, localStorage) (WorkoutViewer.tsx:185-206; src/components/workout/SessionTimers.tsx:67-76; src/lib/workouts/restSeconds.ts:2-5, 17-33). No rest when the coach set 0 or nothing remains. A floating `TimerClock` has duration chips, pause, resume and stop; a changed chip is saved to localStorage (src/components/workout/RestTimer.tsx:23-80; SessionTimers.tsx:125-128). Client only, no server. Tested in e2e/workout.spec.ts:55-68.
  - (b) **Timed set timer**: on a pending timed set, the "Iniciar timer" play button → full-screen `ExerciseTimer`, or `PerSideExerciseTimer` for per-side sets (with a "Segundo lado" step) (ExerciseCard.tsx:218-231; SessionTimers.tsx:78-88, 130-150; src/components/workout/ExerciseTimer.tsx:23-60). On finish or "Completar" → `logSetResilient({ setId, completed: true })` (gated plus outbox) → rest timer → `router.refresh()` (SessionTimers.tsx:94-112; useSetActions.ts:82-88). Close or stop → no write.
  - (c) **EMOM block**: `EmomTimer` card with Iniciar, Completar and Desmarcar. The floating clock shows the minute, the current exercise and the time remaining, and vibrates each minute (src/components/workout/EmomTimer.tsx:25-206; BlockContent.tsx:29-65). Completar → `logSets({ setIds: all block sets, completed: true })`; Desmarcar → `logSets(..., false)`; then `router.refresh()` (EmomTimer.tsx:62-74).
- Happy path end: same screen.
- Errors and edges:
  - Timed-set save failure → banner "No se pudo guardar. Probá de nuevo." plus refresh (SessionTimers.tsx:100-107).
  - EMOM: `unwrap` throws inside `startTransition` with no catch. A failure, or offline (the EMOM path does not use the outbox or the gate), reaches the route error boundary: root `src/app/error.tsx` → `ErrorScreen` "Algo salió mal" (EmomTimer.tsx:62-74; src/app/error.tsx:7-19; src/components/ui/ErrorScreen.tsx:36) (inferred: the `(athlete)` group has no `error.tsx`).
- Notes:
  - EMOM writes bypass `withSetMutationGate` and the outbox, unlike every other set write. This is inconsistent with the offline rationale in WorkoutViewer.tsx:55-59.

#### A7. Day picker: change day or week, skip or recover a day, skip or recover a week
- Who: athlete, admin.
- Entry: tap the header "Día N ⌄" (calls `router.refresh()` then opens the drawer) (WorkoutViewer.tsx:369-372; WorkoutHeader.tsx:44-71), or `?picker=open` (WorkoutViewer.tsx:150-152; e2e/navigation.spec.ts:81-86).
- Steps:
  1. `DayPickerDrawer` (same URL, drawer; suspends on the streamed picker payload) shows a week-pill strip (status icons: completed, skipped, mixed, future/locked, empty/disabled, in progress; the current week is ringed) and the days of the selected week, with Completado, Salteado, Parcial, Pendiente and a "Sugerido" badge, plus "Entrenado el {date}" (src/components/workout/DayPickerDrawer.tsx:95-129, 220-311, 400-573; src/app/(athlete)/[week]/[day]/page.tsx:100-142).
  2. Tap a week pill → `selectedWeek` local state (the label changes "Programacion de Semana N"). Same drawer (DayPickerDrawer.tsx:265, 279; e2e/workout-mobile.spec.ts:58-78).
  3. Tap a day card → `router.push("/{selectedWeek}/{day}")` and the drawer closes. A URL change (DayPickerDrawer.tsx:169-172; e2e/navigation.spec.ts:25-47).
  4. **Long-press a non-skipped day** → `SkipDayDialog` "¿Saltar Día N?" with a required reason (Lesión o dolor / Enfermedad / De viaje / No tuve ganas / Otro) and an optional note (max 500) (src/components/workout/SkipDayDialog.tsx:23-77; src/lib/workouts/skipReasons.ts:4-25). Confirm → `skipSession({ sessionId, skipped: true, reason, note })`. The server skips the not-completed sets, stores the reason and note, and calls `revalidatePath("/[week]/[day]","page")` (skipSession.ts:18-91). Same drawer, refreshed by revalidation. Tested in e2e/workout.spec.ts:213-268.
  5. **Long-press a skipped day** → ConfirmDialog "¿Recuperar Día N?" → `skipSession({ skipped: false })`. Skipped sets return to pending, and the reason, note and `sessionFinishedAt` are cleared (DayPickerDrawer.tsx:320-330; skipSession.ts:49-67; e2e/workout.spec.ts:270-289).
  6. **Long-press a week pill** → ConfirmDialog "¿Saltar Semana N?" (or "¿Recuperar Semana N?" when the week is all skipped) → `skipWeek({ weekNumber, skipped })`. Skip marks all non-completed sets of the athlete's sessions in that week number. Un-skip clears `sessionFinishedAt` and the skip reasons. Then `revalidatePath` (DayPickerDrawer.tsx:201-218, 332-353; skipWeek.ts:14-81; e2e/workout.spec.ts:292-317).
- Happy path end: a new day URL, or the same drawer with updated statuses.
- Errors and edges:
  - An action `ok:false` → inline `FormError` in the drawer (`skip-error`) with the server message, for example "No tenés permiso para hacer esto." (DayPickerDrawer.tsx:194, 213, 239-243).
  - A thrown action → "No se pudo guardar. Probá de nuevo." (DayPickerDrawer.tsx:195-197, 214-216).
  - A week pill with status "empty" is disabled (DayPickerDrawer.tsx:409-420).
  - `skipSession` on a non-existent id → `findUniqueOrThrow` → Prisma error → `internal` → "Algo salió mal. Probá de nuevo." (skipSession.ts:25; runAction.ts:52-56; actionResult.ts:39).
  - `skipWeek` with nothing to skip → a no-op success (skipWeek.ts:46-48).
- Notes:
  - The Lock icon on pending days is decorative; navigation still works (DayPickerDrawer.tsx:564-565).
  - The server does not require a skip reason (UI-only rule).
  - Skip day and skip week are not offline-resilient.

#### A8. Edit a set (double-tap drawer)
- Who: athlete, admin.
- Entry: double-tap a set pill (ExerciseCard.tsx:202-213; e2e/workout.spec.ts:93-195).
- Steps:
  1. `SetEditDrawer` (same URL, drawer) shows "{exercise} - Serie i de n", the prescription, "Última vez" (from history), the coach set note "Comentario del entrenador", steppers (duration for timed, reps, and weight for weighted, with ±2.5/±5 quick adjust), RPE 6-10, and a note (max 280) (src/components/workout/SetEditDrawer.tsx:56-262).
  2. "Guardar" → `completeSetWithValues` → `logSetCompletingPrevious({ setId, previousSetIds, actual* })`. This is one transaction: it completes this set with the values and every earlier incomplete set with prescription defaults (gated plus outbox) (useSetActions.ts:54-79; src/lib/workouts/actions/logSetCompletingPrevious.ts:33-112). Then the rest timer and `router.refresh()`, and the drawer closes (WorkoutViewer.tsx:336-357; SetEditDrawer.tsx:97-118).
  3. "Cancelar" → closes without saving (SetEditDrawer.tsx:124-132).
- Happy path end: same screen with the new values on the pill (e2e/workout.spec.ts:166-194).
- Errors and edges:
  - Failure (`ok:false`) → the drawer stays open with "No se pudo guardar. Probá de nuevo." (`set-edit-error`) (SetEditDrawer.tsx:111-114, 122).
  - Offline → queued (A4) and the drawer closes as a success.
  - An empty input on blur restores the last committed value (e2e/workout.spec.ts:145-164).
  - Primary set not found → `AuthorizationError("Set not found")` (logSetCompletingPrevious.ts:58-61).
- Notes: saving always marks the set **completed**. The drawer cannot edit values without completing (logSetCompletingPrevious.ts:77).

#### A9. Substitute an exercise and revert to the prescription
- Who: athlete, admin.
- Entry: the "…" menu on an exercise card (`athlete-exercise-menu`) → "Hice otro ejercicio…" (src/components/workout/AthleteExerciseMenu.tsx:19-39; e2e/substitute-exercise.spec.ts:9-47).
- Steps:
  1. `SubstituteExercisePicker` modal (same URL) "¿Qué hiciste en su lugar?". On open it runs `searchExercisesForAthlete({ sessionBlockExerciseId, query: "" })`, then runs it again on each keystroke (max 80 chars). Results come from the session trainer's library, the gym library and global exercises, excluding the prescribed exercise, max 40, with the trainer's own exercises first (src/components/workout/SubstituteExercisePicker.tsx:28-47; src/lib/workouts/searchExercisesForAthlete.ts:25-79).
  2. Pick one → `substituteExercise({ sessionBlockExerciseId, substitutedExerciseId })` → `revalidatePath("/")`. The client then calls `router.refresh()` (WorkoutViewer.tsx:448-471; src/lib/workouts/actions/substituteExercise.ts:20-84). The card shows the substitute name and "en vez de {prescribed}" (ExerciseCard.tsx:33-36, 99-108).
  3. Revert: menu → "Volver al prescrito" (only when substituted) → `substituteExercise({ substitutedExerciseId: null })` → refresh (AthleteExerciseMenu.tsx:34-38; WorkoutViewer.tsx:213-229).
- Happy path end: same screen with the card updated.
- Errors and edges:
  - A substitute not in the allowed library → "Ese ejercicio no está disponible" in the top banner (substituteExercise.ts:56-73; WorkoutViewer.tsx:461-463).
  - Picking the prescribed exercise clears the substitution (substituteExercise.ts:47-54). The search excludes it, so this happens only through a direct call.
  - Thrown → "No se pudo guardar. Probá de nuevo." (WorkoutViewer.tsx:466-468).
  - Search failure: `unwrap` throws inside a transition with no catch → error boundary (inferred) (SubstituteExercisePicker.tsx:31-38).
  - No results → "No encontramos ejercicios." (SubstituteExercisePicker.tsx:87-91).
- Notes:
  - `substituteExercise` revalidates `/` and not the day route. The client compensates with `router.refresh()`.
  - The prescribed `exerciseId` is never changed (schema.prisma SessionBlockExercise comment).

#### A10. Program picker on Hoy: train or skip a program day (materialize)
- Who: athlete, admin, with one or more active followed programs.
- Entry: `/` when `getFollowedPrograms` is not empty (src/app/(athlete)/page.tsx:50-79; src/components/athlete/ProgramPicker.tsx:8-25).
- Steps:
  1. Each `ProgramPickerCard` shows the program name, a week label (`programWeekLabel`), and the days of the derived pending week (done days are checked) (src/components/athlete/ProgramPickerCard.tsx:81-140; src/lib/programs/pickPending.ts:21-40).
  2. "Entrenar" → `materializeProgramSession({ enrollmentId, templateSessionId })`. The server recomputes the cursor, copies the template session tree onto the athlete calendar in the **current Monday's week** (it appends the next day index, or creates the next week number when no session exists this week), and picks the trainer id (the program creator if still owner or coach, else the gym owner, else the template trainer). Then `revalidatePath("/")`, `"/week"`, `"/[week]/[day]"` (src/lib/programs/actions/materializeProgramSession.ts:33-215). Client → `router.push("/{weekNumber}/{dayIndex}")` (ProgramPickerCard.tsx:58-79).
  3. "Saltear" → `SkipDayDialog` (reason required) → `materializeProgramSession({ …, skip: true, skipReason, skipNote })`. This creates the copy with all sets skipped plus the reason (materializeProgramSession.ts:188-206). Client → `router.refresh()`, and the dialog closes (ProgramPickerCard.tsx:72-75, 142-148).
  4. When the program is finished: the card shows "Completaste este programa" with a "Ver programas" link → `/me/programas` (ProgramPickerCard.tsx:42-54).
- Happy path end: the new workout day `/{w}/{d}` (train), or Hoy refreshed (skip).
- Errors and edges, each an inline `FormError` (`program-picker-error`) (ProgramPickerCard.tsx:68-71, 141):
  - "No seguís este programa": the enrollment is not active or not the caller's (materializeProgramSession.ts:70-74).
  - "Este programa ya no está disponible": archived (materializeProgramSession.ts:75-79).
  - "Ese día ya lo hiciste": not pending (materializeProgramSession.ts:101-105).
  - "Esta semana ya tiene 7 días" (materializeProgramSession.ts:137-141).
  - "Ya existe una semana con ese número o esa fecha de inicio. Elegí otro lunes." from `assertWeekSlotFree` (src/lib/trainer/assertWeekSlotFree.ts:11-52).
- Notes:
  - Picking consumes the template whether or not it is ever logged (pickPending.ts:1-6).
  - A program day is placed on the calendar of **today's** week, whatever its template week (materializeProgramSession.ts:107-136).

#### A11. Browse, follow and unfollow gym programs
- Who: athlete, admin (the link shows for these roles only, me/page.tsx:44-54).
- Entry: `/me/programas`. Reached from `/me` "Programas", from the WeekComplete screen "Ver programas", from the `/week` empty state "Ver programas", and from the finished-program card.
- Steps:
  1. Server page lists the published, non-archived, non-personal programs of every gym where the user is an active athlete member, with the week count, "se repite", the gym name (when there are several gyms), and progress when followed (src/app/(athlete)/me/programas/page.tsx:15-80; listPublishedProgramsForAthlete.ts:18-82).
  2. "Seguir" → `followProgram({ programId })` → creates a `ProgramEnrollment` (startsOn = this Monday) → `revalidatePath("/")`, `"/me/programas"` → client `router.refresh()` (src/app/(athlete)/me/programas/FollowButton.tsx:21-33; src/lib/programs/actions/followProgram.ts:21-76). Same screen; the button becomes "Dejar de seguir".
  3. "Dejar de seguir" → `unfollowProgram({ enrollmentId })` → status `cancelled` (idempotent). Sessions picked earlier stay → revalidate → `router.refresh()` (FollowButton.tsx:24-25; unfollowProgram.ts:21-62).
- Happy path end: the same list with the button flipped. Home now shows the program picker (A1 step 3).
- Errors and edges, each an inline `FormError` under the button (FollowButton.tsx:27-30, 46):
  - "Programa no encontrado" (followProgram.ts:38-42).
  - "No sos atleta de este gimnasio" (followProgram.ts:53-57).
  - Double follow → "Ya existe un registro igual." (inferred, P2002).
  - "Inscripción no encontrada" (unfollowProgram.ts:40-44).
  - "No podés dejar el programa de tu entrenador" for a personal program (unfollowProgram.ts:45-49). It is unreachable from the UI because personal programs are not listed.
  - Empty list → "Tu gimnasio todavía no publicó programas." (programas/page.tsx:26-31).

#### A12. Weekly overview `/week`
- Who: athlete, admin.
- Entry: `/week` or `/week?week=N`. Reached from `/me` "Ver semana" (me/page.tsx:55-58), the WeekComplete "Ver la semana", the Home redirect for `no-workout`, and the NavDock (Entrenar is active on `/week*`).
- Steps:
  1. No `?week` → `getLatestWeekNumber(user.id)`. When there is none → the empty state "Aún no tenés entrenamientos" with "Ver mis entrenadores" → `/me/coaches` and, when published programs exist, "Ver programas" (src/app/(athlete)/week/page.tsx:24-58).
  2. Otherwise `getAthleteWeek(user.id, N)` → `AthleteWeekList`: for each day, a link row `/{N}/{day}` with completed/total counts and set chips per exercise (week/page.tsx:61-81; AthleteWeekList.tsx:15-182). `WeekNav` arrows → `/week?week=N±1` (week/page.tsx:72-77; e2e/navigation.spec.ts:61-68). The back link goes to `/`.
- Happy path end: a day row → the workout `/{N}/{d}`.
- Errors and edges:
  - `?week=abc` or `?week=0` → `notFound()` (week/page.tsx:25; routeParams.ts:7-11).
  - A week with no sessions → `notFound()` (week/page.tsx:63-65; getAthleteWeek.ts:136).
- Notes: read-only. `getAthleteWeek` lives in `src/lib/trainer/` and is shared with the trainer view.

#### A13. Progress / stats `/stats`
- Who: athlete, admin.
- Entry: the NavDock "Progreso" (NavDock.tsx:28-34).
- Steps: a server-rendered page; all state is in the URL query, and links use `scroll={false}` (src/app/(athlete)/stats/page.tsx:43-192):
  1. Tabs Resumen, Cuerpo and Calendario → `?tab=` links (stats/page.tsx:94-122). When `tab` is absent, the default is derived: `day` or `month` → calendario; `cuerpo` → cuerpo; else resumen (stats/page.tsx:59-65).
  2. Resumen: `ProgressHeroCard` (weekly completion, streak, tiles), `CoachReplyCard` (latest coach reply, linking to `/stats?day=…`), `WeeklyLoadCard`, `PersonalRecordsCard` (stats/page.tsx:124-142; src/components/stats/CoachReplyCard.tsx:33-39).
  3. Cuerpo: `BodyMapCard` "Qué trabajaste" with the Semana/Mes toggle → `?cuerpo=mes` (stats/page.tsx:229-267).
  4. Calendario: `MonthCalendar` with prev and next month links (`?month=YYYY-MM`). A day click toggles `?day=YYYY-MM-DD` and opens `DayDetailCard` with a close link. Also `AdherenceCard` with the "Esta semana"/"Último mes" toggle → `?range=week|month`, and `InsightsCard` (stats/page.tsx:156-189, 269-346; e2e/stats.spec.ts:16-124).
- Happy path end: the same page with different query params (a server round trip each time).
- Errors and edges:
  - Unknown enum params fall back to defaults (routeParams.ts:25-31).
  - A malformed `day` is ignored (stats/page.tsx:68).
  - `getDayDetail` null → no detail card (stats/page.tsx:307).
- Notes: no client state and no server actions on this page.

#### A14. My coaches, coach detail and leave a trainer
- Who: athlete, admin.
- Entry: `/me` "Mis entrenadores" → `/me/coaches` (me/page.tsx:33-43), the overdue banner, and the `/week` empty state.
- Steps:
  1. `/me/coaches` (server): "Invitaciones pendientes" (A16) and "Vinculados", the coaches from `getAthleteBillingRoster`. Each row shows the name, email, "Próximo pago: {date} · {amount}" or "Sin pagos pendientes", and a payment status badge, and links to `/me/coaches/{trainerId}` (src/app/(athlete)/me/coaches/page.tsx:20-103; src/lib/payments/getBillingRoster.ts:204-248). Empty → "No tenés entrenadores. Pedile a tu entrenador que te envíe una invitación" (coaches/page.tsx:64-70). The back link goes to `/me`.
  2. `/me/coaches/{trainerId}` (server): the trainer header, a "Dejar de seguir" button, and `AthleteBillingClient` with `canEdit={false}`, a read-only view of the periods and payments (src/app/(athlete)/me/coaches/[trainerId]/page.tsx:17-44).
  3. "Dejar de seguir" → ConfirmDialog "¿Dejar de seguir a este entrenador?" / "Esta acción no afecta tu historial." → `leaveTrainer({ trainerId })` → `unlinkPair`: deletes the CoachAssignment in the trainer's owner gym; when it was the last assignment there, suspends the athlete membership → `revalidatePath("/","layout")` → client `router.replace("/me/coaches")` (src/app/(athlete)/me/coaches/[trainerId]/LeaveTrainerButton.tsx:17-46; src/lib/athlete/actions/leaveTrainer.ts:12-24; src/lib/gym/unlinkPair.ts:9-16; src/lib/gym/removeCoachAthleteLink.ts:12-52).
- Happy path end: `/me/coaches` without that trainer.
- Errors and edges:
  - The detail page `notFound()` when the trainer does not exist or the athlete has no active athlete membership in a gym where the trainer is an active owner or coach (`getMembershipBilling` null) (coaches/[trainerId]/page.tsx:24; src/lib/payments/membershipBilling.ts:33-63).
  - Leave failure: `unwrap` throws inside the transition with no catch → error boundary "Algo salió mal" (inferred) (LeaveTrainerButton.tsx:18-21).
- Notes:
  - `leaveTrainer` checks neither role nor link existence.
  - The unlink targets only the trainer's **owner** gym (removeCoachAthleteLink.ts:17-28). A trainer who coaches as a non-owner `coach` in another gym is not unlinked there (inferred).
  - The personal program enrollment is not cancelled on leave (no such code in unlinkPair or removeCoachAthleteLink).

#### A15. Overdue payment banner
- Who: athlete, admin.
- Entry: shown at the top of `/{w}/{d}` only (src/app/(athlete)/[week]/[day]/page.tsx:72-74, 86-98).
- Steps:
  1. `getAthleteBillingRoster` rows with `status === "overdue"` → `OverduePaymentBanner` "Tenés un pago vencido con {name}" (or "Tenés pagos vencidos con …"), a link → `/me/coaches` (src/components/athlete/OverduePaymentBanner.tsx:12-32).
- Happy path end: `/me/coaches`.
- Errors and edges: no overdue rows → nothing renders.
- Notes: the banner is not shown on `/`, `/week`, `/stats` or `/me`. It is informational only; the athlete cannot pay in the app.

#### A16. Accept a pending trainer invite while signed in
- Who: athlete, admin (the server refuses trainers).
- Entry: `/me/coaches` "Invitaciones pendientes" lists the pending, unexpired trainer-issued invites whose email equals the session email (src/lib/athlete/getPendingTrainerInvites.ts:21-57; coaches/page.tsx:34-54).
- Steps:
  1. "Aceptar y vincular" → `acceptPendingTrainerInvite({ inviteId })`. The server checks the role, the invite exists and is trainer-issued, the email matches, the status is pending and the invite has not expired. Then, in one transaction, `claimTrainerInviteTx`: claim → slot check (max 3, src/lib/trainer/limits.ts) → `ensureCoachAthleteLink` (creates or activates the gym membership, upserts the CoachAssignment, ensures the personal program) → `revalidatePath("/me/coaches")` and `revalidatePath("/","layout")` (src/app/(athlete)/me/coaches/PendingInviteCard.tsx:25-34; acceptPendingTrainerInvite.ts:24-79; src/lib/invites/claimTrainerInvite.ts:28-65; src/lib/gym/ensureCoachAthleteLink.ts:16-88).
  2. Same screen re-rendered by revalidation. The invite moves into "Vinculados". There is no client `router.refresh`; the screen relies on the server action's revalidatePath (inferred).
- Happy path end: `/me/coaches` with the new coach.
- Errors and edges, each inline in red under the card (`pending-invite-error`) (PendingInviteCard.tsx:28-31, 52-60):
  - "Solo atletas pueden aceptar invitaciones de entrenador." (acceptPendingTrainerInvite.ts:31-36).
  - "Esta invitación no es válida" (acceptPendingTrainerInvite.ts:42-46).
  - "Esta invitación no es para tu cuenta" (acceptPendingTrainerInvite.ts:47-51).
  - "Esta invitación ya no está pendiente" (acceptPendingTrainerInvite.ts:52-56; claimTrainerInvite.ts:9-16).
  - "Esta invitación venció" (acceptPendingTrainerInvite.ts:57-61).
  - "Este entrenador no tiene lugares disponibles. Pedile una invitación nueva." (claimTrainerInvite.ts:18-26).
- Notes: this is the signed-in path. The public `/invite/[token]` `acceptInvite` refuses signed-in users ("Ya tenés una sesión iniciada…", acceptInvite.ts:49-55), so a signed-in athlete must use this card (see 3.1 for `/invite`).

#### A17. Profile and log out
- Who: athlete, admin.
- Entry: the NavDock "Perfil" → `/me` (e2e/navigation.spec.ts:119-125).
- Steps:
  1. `/me` (server) shows the initials, the name, the email, the role badge, and links: Mis entrenadores, Programas, Ver semana, and (admin) Panel de admin (src/app/(athlete)/me/page.tsx:23-96).
  2. "Cerrar sesión" is a `<form action={logout}>` → `logout()` deletes the `session` cookie → `redirect("/login")` (me/page.tsx:98-105; src/lib/auth/actions/logout.ts:6-9).
- Happy path end: `/login`.
- Errors and edges: none in code (logout does not use `runAction`).
- Notes: no profile editing, no password change, no timezone setting in the athlete UI (no matching action in the inventory).

### 3.4 Trainer

#### T1. Land on the roster and search athletes
- Who: trainer
- Entry: after login, `roleLandingPath("trainer")` = `/trainer/athletes` (`src/lib/auth/roleLanding.ts:6-7`). Also: the "Atletas" nav item (`src/components/trainer/TrainerNav.tsx:9`), or any visit to `/` (`src/app/(athlete)/layout.tsx:14`; e2e `e2e/trainer-nav.spec.ts:4-10`).
- Steps:
  1. `/trainer/athletes` server page (`src/app/trainer/athletes/page.tsx:15-39`). It reads `getTrainerAthletes(user.id)` (roster from the gym graph, `src/lib/trainer/getTrainerAthletes.ts:20-26`) and builds `buildRosterDigest`. There is no mutation.
  2. `RosterDigestCard` ("Resumen de la semana"): tiles Al día / Con plan / Atención, plus links to an athlete's `/dashboard` (`src/components/trainer/RosterDigestCard.tsx:10-49`). It is hidden when the roster is empty (`:11`).
  3. Search: a plain GET form to `/trainer/athletes?search=` (`src/components/trainer/AthletesTable.tsx:84-95`). This is a URL change and full server re-render. The filter is a case-insensitive name contains (`src/app/trainer/athletes/page.tsx:23-27`).
  4. A row click is a Link to `/trainer/athletes/<id>/dashboard` (`AthletesTable.tsx:123-129` desktop, `:155-158` mobile). This is a URL change.
- Happy path end: the athlete Panel (T3).
- Errors and edges:
  - Empty roster shows "No tenés atletas asignados" (`AthletesTable.tsx:74-80`), and the digest is hidden.
  - A search with no match renders an empty table/list. There is no "no results" text (inferred from `AthletesTable.tsx:117-181`).
  - Status column: "Al día", "Inactivo", or a reason label (`AthletesTable.tsx:35-66`).
- Notes: search runs in memory after the full roster loads (`page.tsx:21-27`).

#### T2. Athlete "Programa" tab (week overview)
- Who: trainer who coaches the athlete
- Entry: the `athlete-tab-programa` Link in `AthleteTabs` (`src/components/trainer/AthleteTabs.tsx:6-10,23-29`), the back link from the dashboard/stats/week editor, or a program enrollment "Abrir calendario" link (`src/app/trainer/programs/[programId]/page.tsx:210-215`).
- Steps:
  1. `/trainer/athletes/[athleteId]` (`src/app/trainer/athletes/[athleteId]/page.tsx:22-109`). It runs `getAthleteOverview` (window `?from&to`), `getAthleteProfile` and `getAthletePersonalProgram` in parallel (`:30-37`). All three check the coach link (`src/lib/trainer/getAthleteOverview.ts:85-88`, `src/lib/athleteProfile/getAthleteProfile.ts:31-33`, `src/lib/programs/getAthletePersonalProgram.ts:29-30`).
  2. Branch A: no overview, not linked. `getTrainerAthleteHeader` returns null and the page shows the title "Sin entrenamientos" with "Este atleta no tiene entrenamientos programados." (`page.tsx:39-55`). This is a 200 page, not a 404 or 403.
  3. Branch B: linked, zero weeks. The page shows AthleteTabs, the profile card and the "first week" card with `AddProgramWeekForm variant="first"` (`page.tsx:57-82`). See T6.
  4. Branch C: weeks exist. The page shows the "Nueva semana" button in the header (`page.tsx:91-102`), the profile card and `WeekOverviewTable` (`page.tsx:104-106`).
  5. `WeekOverviewTable` desktop: pagination Links `← Sem a–b` / `Sem c–d →` change `?from=&to=` (URL change, `src/components/trainer/WeekOverviewTable.tsx:96-137`). The default window is the latest 4 weeks (`src/lib/trainer/getAthleteOverview.ts:135-137`).
  6. A click on a week column header runs `router.push(week.editorHref)` (`WeekOverviewTable.tsx:162-164,197`). `editorHref` goes to the *program template* editor `/trainer/programs/<personalProgramId>/week/N` when the athlete's calendar has fewer days than the template for that week. Otherwise it goes to the athlete calendar editor `/trainer/athletes/<id>/week/N` (`src/lib/trainer/getAthleteOverview.ts:210-213`).
  7. Week state badges: "Por entrenar" / "En curso · x/y" / "x/y hecho" (`WeekOverviewTable.tsx:37-54`).
  8. Mobile: a list of Links to `editorHref` (`WeekOverviewTable.tsx:369,394`).
  9. Edit the athlete profile (T4) inline from the card.
- Happy path end: the week editor (T5 or T7).
- Errors and edges:
  - Not linked gives the "Sin entrenamientos" empty state (above).
  - Linked with no personal program and zero weeks: only tabs and profile are shown, with no create card (`page.tsx:66-80`).
  - Overview null because of an out-of-range `?from/to` window gives branch A/B rather than an error (inferred, `getAthleteOverview.ts:161`).
- Notes:
  - The not-linked behavior differs per tab. Programa shows an empty state; Panel and Progreso throw `AuthorizationError` (`src/lib/dashboard/getAthleteDashboard.ts:197-201`, `src/lib/trainer/getAthleteStatsForTrainer.ts:16-21`), which renders `src/app/trainer/error.tsx`: "No pudimos cargar esta página" with "Ir a mis atletas". The week editor calls `notFound()` (`src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:47`).
  - The roster link lands on Panel, not Programa (e2e `e2e/trainer-nav.spec.ts:51-52`).

#### T3. Athlete "Panel" tab (coach dashboard): alerts, calendar, body map, day comparison
- Who: trainer who coaches the athlete
- Entry: a roster row (`AthletesTable.tsx:124`), a digest link, or the `athlete-tab-panel` tab.
- Steps:
  1. `/trainer/athletes/[athleteId]/dashboard?ver=&month=&day=` (`src/app/trainer/athletes/[athleteId]/dashboard/page.tsx:24-119`), `force-dynamic` (`:15`). It runs `getAthleteDashboard`, which requires trainer plus link (`src/lib/dashboard/getAthleteDashboard.ts:197-201`).
  2. Stat tiles (`page.tsx:60-68`).
  3. `AttentionCard` with `canDismiss` (`page.tsx:70-75`). Each `AlertRow` (`src/components/dashboard/AlertRow.tsx:32-167`) has:
     - kinds: Día salteado / Salteado / RPE alto / Menos / No entrenó / Nota de sesión / Nota (`AlertRow.tsx:18-30`);
     - a row Link to `/trainer/athletes/<id>/week/<n>` (`src/lib/dashboard/computeDashboard.ts:280`).
  4. "Visto": `DismissAlertButton` (`src/components/dashboard/DismissAlertButton.tsx:17-43`).
     - Server action `dismissAlert` (`src/lib/dashboard/actions/dismissAlert.ts:18-55`): auth trainer plus `trainerCoachesAthlete`, upsert `AlertDismissal`, `revalidatePath(.../dashboard)`.
     - After it: `router.refresh()` on ok (`DismissAlertButton.tsx:29`). The same screen changes: the row moves into the `<details data-testid="alerts-vistos">` section (`src/components/dashboard/AttentionCard.tsx:74-90`).
  5. "Restaurar" inside Vistos: `restoreAlert` (`src/lib/dashboard/actions/restoreAlert.ts:18-47`) deletes the dismissal, then `router.refresh()`.
  6. "Responder" (only when `alert.state === "sin-responder"` and `replySetId`, `AlertRow.tsx:62`):
     - Opens an inline textarea form (client state, `AlertRow.tsx:91-100,126-164`). "Enviar" or Ctrl/Cmd+Enter submits; Escape closes.
     - Server action `updateSetCoachNotes(setId, text)` (`src/lib/trainer/actions/updateSetCoachNotes.ts:19-40`): auth trainer plus `ensureTrainerOwnsSets` (stamp plus current link, `src/lib/workouts/authorization.ts:151-169`). It writes `Set.coachNotes`, and `revalidatePath("/trainer/athletes")`.
     - After it: the form closes and `router.refresh()` runs (`AlertRow.tsx:73-74`). The row then shows "Respondido".
  7. `OverlayPicker`: Links for Volumen / RPE reportado / Prescrito vs hecho set `?ver=` (`src/lib/dashboard/overlay.ts:10-14`, `src/components/dashboard/OverlayPicker.tsx:22-28`). URL change.
  8. `MonthCalendar`:
     - a day cell Link toggles `?day=` (`dashboard/page.tsx:87-89`);
     - month arrows set `?month=` and clear the day (`:90-92`);
     - all are URL changes.
  9. `BodyMapCard` and `DayComparisonCard` render in their own Suspense boundaries (`page.tsx:96-115`). The comparison only renders with a selected day. Its "Abrir sesión" Link goes to `/trainer/athletes/<id>/week/<n>` (`src/lib/dashboard/getAthleteDashboard.ts:319`, `src/components/dashboard/DayComparisonCard.tsx:161`).
- Happy path end: the same URL with the alert marked "Visto" or answered; or the week editor via a row/"Abrir sesión".
- Errors and edges:
  - Not linked: `AuthorizationError` is thrown in the page, and the trainer error boundary shows "No pudimos cargar esta página" plus "Ir a mis atletas" (`src/app/trainer/error.tsx:7-18`).
  - A dismiss/restore failure is silent: the button re-enables and there is no message (`DismissAlertButton.tsx:28-29`).
  - A reply failure shows an inline `FormError` with `firstActionError` (`AlertRow.tsx:69-71,162`).
  - Empty reply: the button is disabled (`AlertRow.tsx:153`).
  - An unknown `?ver` falls back to "volumen" (`overlay.ts:18-20`).
- Notes:
  - The e2e covers dismiss and reply (`e2e/trainer-dashboard.spec.ts:73-97`).
  - `updateSetCoachNotes` revalidates only `/trainer/athletes` (exact path); the dashboard relies on `router.refresh()`.

#### T4. Edit the athlete profile (session length, injuries, notes)
- Who: trainer who coaches the athlete
- Entry: the `AthleteProfileCard` "Editar"-style button on the Programa tab (`src/app/trainer/athletes/[athleteId]/page.tsx:65,105`).
- Steps:
  1. Open the modal (client state, `src/components/trainer/AthleteProfileCard.tsx:35-41`). Fields: 60/75-minute pills, injury lines, notes.
  2. Submit: server action `updateAthleteProfile` (`src/lib/athleteProfile/actions/updateAthleteProfile.ts:21-60`).
     - Auth trainer plus `trainerCoachesAthlete`, otherwise "Ese atleta no es tuyo".
     - Upserts `AthleteProfile` keyed on (trainer's owner gym, athlete).
     - `revalidatePath` of the athlete page and the week layout.
  3. After it: the modal closes and `router.refresh()` runs (`AthleteProfileCard.tsx:57-58`). The profile hint then appears on the week editor (`src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:98-105`).
- Happy path end: the same page with the updated card.
- Errors and edges: inline `FormError` in the modal (`AthleteProfileCard.tsx:53-55`). The schema limits notes and injuries to 2000 characters and sessionMinutes to 60, 75 or null (`updateAthleteProfile.ts:14-19`).
- Notes: the profile is per (owner gym, athlete). A coach in a shared gym writes to their own solo gym's row (inferred from `getTrainerGymId`).

#### T5. Athlete calendar week editor (`/trainer/athletes/[id]/week/[n]`)
- Who: trainer who coaches the athlete
- Entry: a week header in the overview (when the calendar covers the template), an alert row, "Abrir sesión", an enrollment week link (`src/app/trainer/programs/[programId]/page.tsx:194-206`), or `WeekNav` prev/next.
- Steps:
  1. Server page (`src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:35-109`):
     - `parseIntParam` gives a 404 on a bad number (`src/lib/validation/routeParams.ts:7-11`);
     - `getAthleteWeek` (`src/lib/trainer/getAthleteWeek.ts:93-136`) returns null when not trainer, not linked, or no sessions, which gives `notFound()` (`page.tsx:47`).
     - The page shows a "Copia de <program>" banner with a link to the template week when the week came from a program (`page.tsx:111-142`).
  2. `WeekNav` prev/next Links (URL change, `page.tsx:74-79`).
  3. "Editar fecha de inicio de semana" (pencil, only on the last week, `page.tsx:63-69`). See T8.
  4. "…" menu, "Eliminar semana" then "Confirmar eliminar": see T9.
  5. The editor body is `WeekDetailTable` (T7).
- Happy path end: the same URL with edits saved.
- Errors and edges: not linked, bad week or empty week all give `notFound()`, which renders `src/app/trainer/not-found.tsx` ("Ir a mis atletas").
- Notes: `getAthleteWeek` also lets the athlete themselves read (`user.id === athleteId`, `getAthleteWeek.ts:101`). The athlete `/week` page uses that path (`src/app/(athlete)/week/page.tsx`). The trainer layout blocks athletes from this trainer route.

#### T6. Add a week to a program (empty / copy own week / copy another athlete's week)
- Who: trainer
- Entry:
  - on the athlete page: the "first week" card or the "Nueva semana" button (`src/app/trainer/athletes/[athleteId]/page.tsx:71-78,92-100`). This targets the athlete's personal program.
  - on a program page: the first-week card or "Nueva semana" (`src/app/trainer/programs/[programId]/page.tsx:104-129`).
- Steps:
  1. `AddProgramWeekForm` (`src/components/trainer/AddProgramWeekForm.tsx:44-430`). The "first" variant is an inline card (`:341-371`); the "next" variant is a button that opens a Modal (`:373-429`). Opening the modal calls `loadOwnCalendarWeeks()`.
  2. Server read `getAthleteWeekSummaries({athleteId})` (`src/lib/trainer/actions/getAthleteWeekSummaries.ts:20-66`): auth trainer plus `requireTrainerForAthlete`.
  3. Choose a mode with radios (client state, `:290-339`):
     - "Copiar una semana de <athlete>" / "Copiar una semana de este programa" (`own`). The source is a template week or the athlete's calendar week.
     - "Copiar de otro atleta" (`fromAthlete`). This loads `listTrainerAthletes()` (`src/lib/trainer/actions/listTrainerAthletes.ts:16-25`), then `getAthleteWeekSummaries` for the chosen athlete (`AddProgramWeekForm.tsx:124-139`).
     - "Semana vacía" with a 3/4/5/6-day picker (`:432-458`).
  4. Submit:
     - empty: `createProgramWeek({programId, weekNumber, dayCount})` (`src/lib/programs/actions/createProgramWeek.ts:20-98`). Auth trainer; the program must be in the trainer's owner gym and not archived. It creates N template `Session` rows (athleteId null), each with block "A" of type reps, then revalidates.
     - copy: `copyProgramWeek({programId, targetWeek, sourceWeek, sourceAthleteId?})` (`src/lib/programs/actions/copyProgramWeek.ts:38-133`). It checks program ownership; with a `sourceAthleteId` it also checks `trainerCoachesAthlete`, otherwise "Ese atleta no es tuyo". It clones the session tree.
  5. After it: `router.push(/trainer/programs/<programId>/week/<n>)` (`AddProgramWeekForm.tsx:141-143`). This is a redirect to the program template editor (T7), even when started from the athlete page (e2e `e2e/trainer-create-week.spec.ts:71-73`).
- Happy path end: `/trainer/programs/<id>/week/<n>`. Its back link returns to the athlete page for personal programs (`src/app/trainer/programs/[programId]/week/[weekNumber]/page.tsx:39-42`).
- Errors and edges (inline `FormError` in the card or modal, `AddProgramWeekForm.tsx:360,405`):
  - "Esa semana ya existe" (conflict, `createProgramWeek.ts:45-49,81-90`; `copyProgramWeek.ts:75-79`)
  - "Programa no encontrado" (`createProgramWeek.ts:35-39`)
  - "No se encontró la semana fuente." (`copyProgramWeek.ts:88-92`)
  - "Ese atleta no es tuyo" (`copyProgramWeek.ts:59-69`)
  - "Elegí otra semana para copiar" (refine: same source and target week, `copyProgramWeek.ts:30-36`)
  - client-side "Elegí una semana para copiar" / "Elegí un atleta" (`AddProgramWeekForm.tsx:184-201`)
  - "No tenés atletas para copiar." when the roster is empty (`:246-249`)
  - A failure in the loader reads (`unwrap` in `loadOwnCalendarWeeks` / `loadAthletes` / `selectAthlete`, `:107,127,137`) throws inside a transition and reaches the trainer error boundary (inferred).
- Notes:
  - On the athlete page `nextWeekNumber = overview.latestWeekNumber + 1`, the max of calendar and template weeks (`page.tsx:96`, `getAthleteOverview.ts:127-134`).
  - The new week is a template: the athlete gets it only when they pick a day on Hoy (copy: "Los cambios se aplican cuando el atleta elige el día en Hoy.", `src/app/trainer/programs/[programId]/week/[weekNumber]/page.tsx:36-37`; `AddProgramWeekForm.tsx:283-288`).
  - The "first" variant still offers "Copiar de otro atleta".

#### T7. Week editor body (shared by athlete calendar weeks and program template weeks)
- Who: trainer
- Entry: T5 (`/trainer/athletes/[id]/week/[n]`) or `/trainer/programs/[programId]/week/[n]` (`src/app/trainer/programs/[programId]/week/[weekNumber]/page.tsx:24-93`; `getProgramWeek` requires the program in the trainer's owner gym, `src/lib/programs/getProgramWeek.ts:16-34`).
- Steps (all on one URL; `WeekDetailTable`, `src/components/trainer/weekDetail/WeekDetailTable.tsx:42-169`):
  1. Debounced edits go through the save queue `useSaveQueue` (800 ms debounce, retries after 2 s and 5 s, at most one flush in flight, flush on tab hidden and on unmount; `src/hooks/useSaveQueue.ts:11,20,48-134,139-166`). Each is an optimistic local edit (local Maps, `WeekDetailTable.tsx:49-60`):
     - set reps / weight / duration: `updateSets(updates)` (`useWeekDetailActions.ts:71-97`; action `src/lib/trainer/actions/updateSets.ts`, `ensureTrainerOwnsSets`). Edited in a set cell or in the `TrainerSetDrawer` bottom drawer (`WeekDetailTable.tsx:151-164`, `src/components/trainer/TrainerSetDrawer.tsx`).
     - day notes: `updateDayNotes(dayId, notes)` (`useWeekDetailActions.ts:99-112`; `ensureTrainerOwnsSession`).
     - block comment: `updateBlockComment` (`:114-129`; `ensureTrainerOwnsSessionBlock`). Uses a NoteChip inline edit (`src/components/trainer/NoteChip.tsx:20-60`).
     - exercise comment: `updateExerciseComment` (`:131-144`).
     - block rest / exercise rest: `updateBlockRest` / `updateExerciseRest` (`:187-203`). Uses the RestControl preset popover (`src/components/trainer/RestControl.tsx:27-56`).
  2. Immediate actions run in `startTransition(unwrap(...))`. There is no optimistic update; the server's `revalidatePath` / `revalidateEditorForSession` (`src/lib/trainer/revalidateEditorForSession.ts:3-20`) re-renders the page:
     - per-side toggle: `updateExercisePerSide` (`useWeekDetailActions.ts:146-153`; chip `ExerciseRow.tsx:92-93` or menu `:145-152`)
     - series +/-: `updateExerciseSeriesCount` (`:155-165`; `SeriesControls.tsx:19-44`). EMOM blocks are refused: "Los bloques EMOM tienen una sola serie por ejercicio." (`updateExerciseSeriesCount.ts:46-53`)
     - add exercise inline: type "name 3x8 40 c/lado", which runs `searchExercises` typeahead hits (`src/components/trainer/weekDetail/InlineExerciseAdd.tsx:34-71`; `src/lib/trainer/searchExercises.ts:19-60`, own + gym + globals), then `addExerciseToBlock(blockId, exerciseId, prescription)` (`useWeekDetailActions.ts:174-185`). With no hit it opens the picker.
     - add/replace via the picker modal: `ExercisePicker` (`src/components/trainer/ExercisePicker.tsx:32-219`). Search; "create" asks for the type, runs `createExercise({ownerId: trainerId})` and selects; picking a global runs `copyGlobalExercise` (copy into own library, `src/lib/trainer/actions/copyGlobalExercise.ts:13-70`). The selection then runs `addExerciseToBlock` or `replaceExercise` (`WeekDetailTable.tsx:80-91`; `replaceExercise.ts:19-42`).
     - exercise menu (`src/components/trainer/ExerciseMenu.tsx:40-61`): Subir / Bajar runs `reorderExercise`; "Reemplazar ejercicio" opens the picker; "Eliminar" then "Confirmar eliminar" runs `removeExerciseFromBlock`.
     - blocks: the dashed add buttons `add-warmup-block` ("EC" chip) / `add-main-block` / `add-cooldown-block` run `createBlockOnDay({dayId, role})`. The warmup and cooldown buttons are shown only when that block does not exist yet (`DayDetail.tsx:214-292`; action `createBlockOnDay.ts:26-75`). A duplicate warmup/cooldown gives "Este día ya tiene entrada en calor" / "...vuelta a la calma".
     - delete block: a ConfirmDialog, then `deleteBlock` (`BlockRows.tsx:76,100-110`; `deleteBlock.ts:24-60`). Main blocks are re-lettered.
     - block type: a Menu with reps / emom (`BlockTypeControl.tsx:20-135`). Converting to EMOM when any exercise has more than one set opens a ConfirmDialog (`emom-convert-confirm-ok`, `:31-38,122`). The EMOM duration -/+ moves in 5-minute steps within 5–90 (`:52-60`). All of these call `setBlockType`.
     - collapse/expand a day: client state (`DayDetail.tsx:70,120`).
  3. `SaveStatus` sticky indicator: "Guardando..." / "✓ Guardado" / "Guardado HH:MM" / "⚠ Error al guardar — reintentando" (`src/components/trainer/weekDetail/SaveStatus.tsx:11-58`).
- Happy path end: the same URL, data saved, status "Guardado HH:MM".
- Errors and edges:
  - Queued saves: on rejection, the status shows the red error banner and retries twice. After 3 consecutive failures it stops, but the label still says "reintentando" (`useSaveQueue.ts:77-88`; `SaveStatus.tsx:24-28`). There is no rollback: the local value stays displayed.
  - Immediate actions: `unwrap` throws on any `ActionError` inside `startTransition`, so the trainer error boundary (`src/app/trainer/error.tsx`) replaces the page (inferred: React 19 rethrows transition errors to the nearest boundary). The Spanish `userMessage` is not shown.
  - Authorization failures (`AuthorizationError` with no userMessage) give code "forbidden".
- Notes:
  - Inline add attaches a *global* exercise directly (`ensureTrainerCanUseExercise` allows globals, `src/lib/workouts/authorization.ts:279-289`). The picker first copies a global into the trainer's library (`ExercisePicker.tsx:78-84`). These two paths are inconsistent.
  - Inline add with no hit opens the picker without passing the typed text (inferred, `InlineExerciseAdd.tsx:58-61`; `onAddExercise` only sets `{open, mode:"add", blockId}`, `useWeekDetailActions.ts:167-172`).
  - Program-week edits do not propagate into started copies ("Ya empezó: un cambio en la plantilla no pisa esta semana.", `src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:137-139`).
  - e2e coverage: EMOM conversion (`e2e/emom-authoring.spec.ts:42-71`).

#### T8. Edit an athlete week's start date
- Who: trainer who coaches the athlete
- Entry: the pencil "Editar fecha de inicio de semana", shown only when `!nextWeekExists` (`src/app/trainer/athletes/[athleteId]/week/[weekNumber]/page.tsx:63-69`).
- Steps:
  1. A Modal with a date field. Hint "Se ajusta al lunes …"; the date snaps to Monday on the client (`src/components/trainer/EditWeekStartButton.tsx:48-113`).
  2. "Guardar": `updateWeekStartDate({athleteId, weekNumber, weekStartDate})` (`src/lib/trainer/actions/updateWeekStartDate.ts:19-63`).
     - auth trainer plus link, otherwise "No sos el entrenador de este atleta";
     - only the latest week by this trainer is allowed, otherwise "Solo se puede editar la última semana.";
     - it snaps to Monday and updates every session of that week stamped with this trainer.
  3. After it: the modal closes (`EditWeekStartButton.tsx:72`) and `revalidatePath` refreshes the title date.
- Happy path end: the same URL with the new date.
- Errors and edges: `unwrap` throws, so any error reaches the error boundary (inferred), not an inline message. The save button is disabled while the date is invalid (`:106`).
- Notes: e2e checks that an unchanged save is idempotent (`e2e/trainer-nav.spec.ts:29-98`).

#### T9. Delete a week (athlete calendar or program template)
- Who: trainer
- Entry: the "…" (Más opciones) menu on either week editor (`src/components/trainer/DeleteWeekButton.tsx:38-55`; `src/app/trainer/programs/[programId]/week/[weekNumber]/DeleteProgramWeekButton.tsx:37-54`).
- Steps:
  1. "Eliminar semana", then "Confirmar eliminar" (`Menu.ConfirmItem`, a two-step in-place confirm).
  2. Athlete week: `deleteWeek({athleteId, weekNumber})` (`src/lib/trainer/actions/deleteWeek.ts:17-44`). It needs the link, then deletes every session of that week where `trainerId === me`. The cascade removes blocks, exercises and sets, including logged ones.
  3. Program week: `deleteProgramWeek({programId, weekNumber})` (`src/lib/programs/actions/deleteProgramWeek.ts:18-90`). It checks program ownership, deletes *unstarted* clones first, then the templates. Started clones survive as orphans.
  4. After it: `router.push` to the next week, else the previous week, else the athlete page / program page (`DeleteWeekButton.tsx:29-34` with `router.refresh()`; `DeleteProgramWeekButton.tsx:29-33`). For a personal program, `/trainer/programs/<id>` then redirects to `/trainer/athletes/<athleteUserId>` (`src/app/trainer/programs/[programId]/page.tsx:47-49`).
- Happy path end: the adjacent week, or the parent page.
- Errors and edges: `unwrap` throws, so errors reach the error boundary (inferred).
- Notes:
  - The two deletes behave differently. The athlete-week delete removes started and logged history without warning. The program-week delete keeps started copies.
  - `deleteWeek` silently skips sessions stamped with another trainer while still reporting success (`deleteWeek.ts:31-39`).

#### T10. Create a program
- Who: trainer
- Entry: "Programas" nav, then "Nuevo" / "Crear programa" (`src/app/trainer/programs/page.tsx:24-26,42-44`), then `/trainer/programs/new` (`src/app/trainer/programs/new/page.tsx:10-20`).
- Steps:
  1. `CreateProgramForm` (`src/app/trainer/programs/new/CreateProgramForm.tsx:19-145`). Fields: name; structure "Mesociclo" (fixed_length, presets 4/6/8/12 or a number 1–52) or "Continuo" (free); notes.
  2. Submit: `createProgram` (`src/lib/programs/actions/createProgram.ts:33-66`). Auth trainer; uses the trainer's owner gym (created when missing); revalidates `/trainer/programs`.
  3. After it: `router.push(/trainer/programs/<programId>)` (`CreateProgramForm.tsx:45`). This is a redirect.
- Happy path end: the program detail with the "first week" card (T6).
- Errors and edges: inline `FormError` (`:132`): "Ingresá un nombre", "El nombre es demasiado largo", "Indicá la cantidad de semanas" (`createProgram.ts:13-31`). A non-numeric length becomes null, which gives that last error (`CreateProgramForm.tsx:36-39`).
- Notes: `methodologyPackId` is accepted by the schema but not in the form (`createProgram.ts:21`).

#### T11. Program detail: edit, publish/repeat, archive
- Who: trainer whose owner gym owns the program
- Entry: a program row Link (`src/app/trainer/programs/page.tsx:50-54`), or the redirect after create.
- Steps:
  1. `/trainer/programs/[programId]` (`src/app/trainer/programs/[programId]/page.tsx:38-228`). It runs `getProgramForTrainer` (owner gym, not archived, `src/lib/programs/getProgramForTrainer.ts:41-74`). Null gives `notFound()` (`page.tsx:46`). A personal program redirects to `/trainer/athletes/<athleteUserId>` (`:47-49`).
  2. The page lists template weeks; each Link goes to the week editor (`:130-151`).
  3. "Editar": `EditProgramDialog` modal (`EditProgramDialog.tsx:22-155`). Fields: name, notes, "Publicado para los atletas del gym", "Se repite al terminar (evergreen)". It runs `updateProgram` (`src/lib/programs/actions/updateProgram.ts:24-66`). Publishing sets `publishedAt` once and keeps the old timestamp on re-publish (`:34-45`). After it: the modal closes and `router.refresh()` runs (`EditProgramDialog.tsx:63-64`).
  4. "Archivar": a ConfirmDialog "¿Archivar <name>?" with copy "Deja de verse en la lista. Los atletas que ya lo tienen siguen con su copia." (`ArchiveProgramButton.tsx:35-61`). It runs `archiveProgram` (`src/lib/programs/actions/archiveProgram.ts:16-44`). After it: `router.push("/trainer/programs")` (`ArchiveProgramButton.tsx:58`). This is a redirect.
- Happy path end: an updated detail page, or the programs list.
- Errors and edges:
  - "Programa no encontrado" (`updateProgram.ts:56-60`; `archiveProgram.ts:34-38`). For edit it shows in the modal (`EditProgramDialog.tsx:130`); for archive it replaces the confirm description (`ArchiveProgramButton.tsx:38-41`).
  - "Ingresá un nombre" / "El nombre es demasiado largo".
  - A missing or archived program shows the trainer 404.
- Notes:
  - Archived programs drop from the list (`listProgramsForTrainer.ts:26`). Enrollments stay active; no code cancels them (inferred).
  - "Publicado" controls whether gym athletes see it on `/me/programas` (flow A11).

#### T12. Assign a program to an athlete, and remove an enrollment
- Who: trainer
- Entry: the program detail "Atletas" section, only when the template has weeks (`src/app/trainer/programs/[programId]/page.tsx:155-225`).
- Steps:
  1. "Asignar a un atleta" opens a Modal with a Select of roster athletes not already active-enrolled (`page.tsx:51-56`; `EnrollAthleteForm.tsx:23-131`).
  2. Submit: `assignProgramToAthlete({programId, athleteUserId})` (`src/lib/programs/actions/assignProgramToAthlete.ts:30-102`).
     - the program must be in the owner gym, not archived, not personal;
     - `trainerCoachesAthlete`, otherwise "No entrenás a este atleta";
     - it creates a `ProgramEnrollment` with `startsOn` = the Monday of the athlete's current week and no session copies;
     - it revalidates `/trainer/programs/<id>`, `/trainer/programs`, the athlete page and `/`.
  3. After it: the modal closes (`EnrollAthleteForm.tsx:51`) and the revalidated page shows the new enrollment row.
  4. Enrollment rows show the status (Activa / Completada / Cancelada) and progress, with Links to each copied week or "Abrir calendario" (`page.tsx:169-221`).
  5. "Quitar" (active only): `cancelEnrollment({enrollmentId})` (`src/lib/programs/actions/cancelEnrollment.ts:18-82`). It deletes *unstarted* copies and sets the status to cancelled, then revalidates. There is no confirm dialog (`CancelEnrollmentButton.tsx:10-28`).
- Happy path end: the program detail showing the enrollment.
- Errors and edges:
  - "Este atleta ya está inscripto en este programa" (P2002 on the partial unique index for active enrollments, `assignProgramToAthlete.ts:89-97`; `schema.prisma:341-343`)
  - "Programa no encontrado"
  - "No entrenás a este atleta"
  - an inline `FormError` in the modal (`EnrollAthleteForm.tsx:106`)
  - no candidates: "No hay atletas disponibles: ya están todos asignados o no tenés vinculados." (`:30-37`)
  - "Quitar" failure: `unwrap` throws to the error boundary (inferred)
  - "Inscripción no encontrada" (`cancelEnrollment.ts:40-44`)
- Notes: an unpublished program can be assigned (see the role paragraph).

#### T13. Exercise library (list, filter, create, edit, bulk type)
- Who: trainer
- Entry: the "Biblioteca" nav (`src/components/trainer/TrainerNav.tsx:11`), then `/trainer/exercises?search=&type=&muscle=` (`src/app/trainer/exercises/page.tsx:14-30`).
- Steps:
  1. The server reads `getTrainerExercises`: own library only, no globals (`src/lib/trainer/getTrainerExercises.ts:31-37`).
  2. Search input: 250 ms debounce, then `router.push(/trainer/exercises?search=…)` (`src/components/trainer/ExerciseLibrary.tsx:129-146`). Type filter Menu and muscle filter Modal also update the URL (`:120-137,456-543`). All are URL changes.
  3. "Nuevo" opens the editor Modal in create mode (`:201-206,411-453`). `ExerciseEditForm` (`src/components/trainer/ExerciseEditForm.tsx:26-218`): name, type, instruction steps, video URL (YouTube preview), tags, muscle groups. "Crear" runs `createExercise({ownerId: trainerId, …})` (`ExerciseEditForm.tsx:58-69`).
  4. A row click (or the pencil) opens the editor Modal in edit mode. "Guardar" runs `updateTrainerExercise(id, data)` (`ExerciseEditForm.tsx:70-80`; action `src/lib/trainer/actions/updateExercise.ts:33-56`).
  5. After create or edit: `router.refresh()` and the modal closes (`ExerciseEditForm.tsx:82-83`; `ExerciseLibrary.tsx:182-185`).
  6. Bulk: checkbox select puts the page in "select mode" (a row click toggles the selection, `ExerciseLibrary.tsx:144-147`). `BulkActionBar` type buttons run `bulkUpdateExerciseType(ids, type)` (`src/lib/trainer/actions/bulkUpdateExerciseType.ts:17-40`; ownership via `ownerId: user.id`, with a count check). Then the selection clears and `router.refresh()` runs (`ExerciseLibrary.tsx:156-163`). "Cancelar" clears the selection (`BulkActionBar.tsx:27-31`).
- Happy path end: the same URL with the updated list.
- Errors and edges:
  - Save is disabled with an empty name (`ExerciseEditForm.tsx:209`).
  - Any server error (an invalid video URL from `VideoUrlSchema`, a not-owned exercise) throws via `unwrap`, which reaches the error boundary (inferred). There are no inline messages.
  - Bulk on a not-owned id throws `AuthorizationError`, also to the boundary.
- Notes:
  - There is no delete for trainer exercises (no importer of a trainer delete action).
  - "Del catálogo" labels copies of globals (`ExerciseLibrary.tsx:356-360`).
  - Globals reach the library only through the editor picker copy (T7). The library itself never lists globals.

#### T14. Invite an athlete (slots, copy/share link, revoke)
- Who: trainer
- Entry: the "Invitaciones" nav (`src/components/trainer/TrainerNav.tsx:13`), then `/trainer/invites` (`src/app/trainer/invites/page.tsx:14-49`, `force-dynamic`).
- Steps:
  1. The server reads invites `where trainerInviteFromId = me`, plus `getTrainerSlots` (linked + pending non-expired, max 3; `src/lib/trainer/getTrainerSlots.ts:18-35`).
  2. "Slots usados x / 3" card (`src/app/trainer/invites/TrainerInvitesClient.tsx:80-94`).
  3. Email + "Invitar": `createTrainerInvite({email})` (`src/lib/trainer/actions/createTrainerInvite.ts:20-87`):
     - auth trainer;
     - slots check;
     - no active pending invite for the email with role athlete (from any inviter, `src/lib/invites/findActivePendingInvite.ts:10-23`);
     - the email must not belong to a trainer account (athlete or admin is allowed);
     - the trainer must not already coach that user;
     - it creates a 7-day token (`src/lib/invites/constants.ts:1-2`) and `revalidatePath("/trainer/invites")`.
  4. After it: the email clears and the revalidated list shows the new "pending" row (`TrainerInvitesClient.tsx:44-50`). The slot counter goes up (e2e `e2e/trainer-invites.spec.ts:25-29`).
  5. Row actions (pending and not expired at load):
     - "Copiar link": clipboard `origin/invite/<token>`, label "Copiado!" for 1.5 s (`:53-58,146-155`);
     - "Compartir": `navigator.share`, or WhatsApp `wa.me/?text=` fallback with the text "Te invito a entrenar conmigo en Bloc. Aceptá la invitación acá: <url>" (`:60-67`; `src/lib/invites/inviteShare.ts:2-9`);
     - "Revocar": `revokeTrainerInvite({inviteId})` (`src/lib/trainer/actions/revokeTrainerInvite.ts:14-44`). Only the issuer may revoke; it is a conditional pending→revoked write; it revalidates.
  6. The invitee accepts on `/invite/<token>` (see 3.1). That calls `assertTrainerHasSlot` plus `ensureCoachAthleteLink`, which also creates the personal program (`src/lib/gym/ensureCoachAthleteLink.ts:69-81`).
- Happy path end: the same URL; the athlete appears on the roster after acceptance.
- Errors and edges (inline `FormError` `trainer-invite-error`, `TrainerInvitesClient.tsx:113`):
  - "Llegaste a tu límite (3 atletas/invitaciones activas). Liberá un lugar antes de invitar más."
  - "Ya existe una invitación pendiente para este email"
  - "Ese email pertenece a una cuenta de entrenador y no puede ser entrenada"
  - "Ya entrenás a este atleta"
  - an invalid email fails zod (`emailLower`)
  - at the cap, the button is disabled with the label "Sin slots disponibles" (`:76,118-121`)
  - expired invites show status "expirada" with no actions (`:130-131,144`)
  - a revoke failure uses `unwrap`, which reaches the boundary (inferred)
- Notes:
  - Status labels show raw: pending / accepted / revoked / expirada.
  - The duplicate check is global: another trainer's pending invite for the same email blocks this trainer.

#### T15. Payments roster, gym fee, CSV export
- Who: trainer (any active owner/coach of the gym)
- Entry: the "Pagos" nav (`src/components/trainer/TrainerNav.tsx:12`), then `/trainer/payments` (`src/app/trainer/payments/page.tsx:16-58`, `force-dynamic`).
- Steps:
  1. The server reads `getTrainerBillingRoster(user.id, today)`: rows ordered overdue → pending → soon → paid, gyms, and collected this month (`src/lib/payments/getBillingRoster.ts:136-188`). It also builds the `BillingDigestCard`.
  2. Gym fee form "Cuota mensual" + "Moneda" (ARS/USD), one per gym (`src/components/payments/GymBillingForm.tsx:24-111`; currencies `src/lib/payments/currencies.ts:2`).
     - "Guardar" runs `setGymBilling({gymId, monthlyFeeCents, currency})` (`src/lib/payments/actions/setGymBilling.ts:20-40`, gated by `assertCanManageGymBilling`).
     - It revalidates `/trainer/payments`, `/trainer/payments/[athleteId]` and `/me/coaches`.
     - After it: "Guardado" shows inline (`GymBillingForm.tsx:58,103-105`) and the roster re-renders.
  3. `BillingRosterTable` rows Link to `/trainer/payments/<athleteId>` (`src/components/payments/BillingRosterTable.tsx:52-65`).
  4. "Exportar CSV" is a plain `<a href="/trainer/payments/export">` (`page.tsx:28-35`). Route handler GET (`src/app/trainer/payments/export/route.ts:8-22`):
     - no user or not trainer gives `401 "Unauthorized"` plain text;
     - otherwise it builds the CSV from `getTrainerPaymentExport`, which covers every payment in gyms where the trainer is active owner/coach (`src/lib/payments/getTrainerPaymentExport.ts:17-45`);
     - the response is `Content-Disposition: attachment; filename="pagos-YYYY-MM-DD.csv"`.
     - The browser downloads and the page stays.
- Happy path end: the same page; a CSV file downloaded.
- Errors and edges:
  - "Monto inválido" on the client (`GymBillingForm.tsx:40-42`)
  - "Moneda inválida" (zod)
  - not owner/coach: "No tenés permiso para hacer esto." (the `AuthorizationError` has no userMessage, `assertCanManageGymBilling.ts:23-25`)
  - Empty roster: "Sin membresías — Cuando vincules atletas van a aparecer acá con su estado de pago." (`BillingRosterTable.tsx:19-26`). With no athletes there is also no gym fee form, because `gyms` is derived from the roster pairs (`getBillingRoster.ts:65`).
- Notes:
  - The export includes payments of athletes in the gym not assigned to this coach (multi-coach gyms) (inferred from the query shape).
  - The export is the only route.ts in the trainer area. It is not protected by the layout; it is protected by its own role check plus the middleware session check.

#### T16. Per-athlete billing: override fee/start, record a payment, delete a payment
- Who: trainer (owner/coach in the athlete's gym)
- Entry: a roster row in T15, then `/trainer/payments/[athleteId]` (`src/app/trainer/payments/[athleteId]/page.tsx:16-40`).
- Steps:
  1. The server runs `getUserHeader` + `getAthleteBilling(user.id, athleteId, today)` (`src/lib/payments/getAthleteBilling.ts:53-59`). Null gives `notFound()` (`page.tsx:23`).
  2. `AthleteBillingClient` with `canEdit` (`src/components/payments/AthleteBillingClient.tsx:37-442`). It shows two cards: "Membresía · <gym>" (fee, personalizada / tarifa del gym, "Desde <date>") and "Próximo pago" (status badge, amount, due date, "N meses pendientes · total").
  3. "Editar" swaps the card into an inline form (client state `editing`, `:137-219`): "Tarifa personalizada" and "Inicio". "Guardar" runs `setMembershipBilling({trainerId, athleteId, monthlyFeeCents, billingStartsOn})` (`src/lib/payments/actions/setMembershipBilling.ts:23-55`). After it: back to view mode (`:126`), with revalidation via `revalidatePairPaymentPaths` (`src/lib/payments/revalidatePairPaymentPaths.ts:10-19`).
  4. "Agregar pago" opens a Modal (`:345-438`): Mes (unpaid months first, " · pagado" suffix), Monto (defaults to the period's expected amount), Fecha de pago (default today), Notas. "Guardar pago" runs `addPayment({trainerId, athleteId, monthKey, amountCents, paidOn, notes})`. This is an upsert per (gym, athlete, period), so it also corrects an existing month (`src/lib/payments/actions/addPayment.ts:27-88`). After it: the modal closes and the revalidated ledger shows the payment.
  5. Row "Opciones del pago" menu: "Eliminar", then "Confirmar eliminar" runs `deletePayment({paymentId})` (`:319-334`; `src/lib/payments/actions/deletePayment.ts:15-45`, idempotent).
- Happy path end: the same URL with the updated ledger and status (e2e `e2e/trainer-payments.spec.ts:28-123`).
- Errors and edges:
  - Client-side: "Elegí un mes", "Elegí una fecha", "Monto inválido" (`src/lib/payments/parsePaymentForm.ts:23-40`; `AthleteBillingClient.tsx:104-114`).
  - Server: "El atleta no es miembro de tu gimnasio" (`addPayment.ts:38-43`; `setMembershipBilling.ts:34-39`), "No se puede registrar un pago anterior al inicio de la membresía" (`addPayment.ts:46-51`), and permission "No tenés permiso para hacer esto.".
  - Errors show in a single `FormError` at the *top of the page* (`AthleteBillingClient.tsx:132`). For the add-payment modal, this is outside the open modal, so the message sits behind or under the modal (inferred from layout).
  - A delete failure uses `unwrap`, which reaches the error boundary (inferred, `:95-100`).
  - Not billed by this trainer: `notFound()`, the trainer 404.
- Notes: the same component is reused read-only for the athlete (`canEdit` false) and by admin (`/admin/payments/[trainerId]/[athleteId]`), per the `revalidatePairPaymentPaths` targets.

#### T17. Athlete "Progreso" tab (coach view of stats)
- Who: trainer who coaches the athlete
- Entry: the `athlete-tab-progreso` tab (`AthleteTabs.tsx:9`).
- Steps:
  1. `/trainer/athletes/[athleteId]/stats?range=week|month` (`src/app/trainer/athletes/[athleteId]/stats/page.tsx:18-63`). It runs `getAthleteStatsForTrainer`, which requires trainer plus link and throws otherwise (`src/lib/trainer/getAthleteStatsForTrainer.ts:11-21`).
  2. Cards: WeeklyCompletion, Adherence (with "Esta semana" / "Último mes" Links that set `?range=`, a URL change, `page.tsx:53-58`), PersonalRecords.
- Happy path end: the same page with a different range (e2e `e2e/trainer-nav.spec.ts:101-123`).
- Errors and edges: not linked throws `AuthorizationError`, which renders the error boundary. An invalid range falls back to week (`page.tsx:24-28`).
- Notes: the title falls back to the email, then the id (`page.tsx:35`).

#### T18. Log out (trainer)
- Who: trainer (also admin, same shell)
- Entry: the sidebar "Cerrar sesión" (desktop only) (`src/components/ui/AppSidebar.tsx:175-188`).
- Steps: the form action `logout` deletes the cookie and calls `redirect("/login")` (`src/lib/auth/actions/logout.ts:6-9`).
- Happy path end: `/login`.
- Errors and edges: none.
- Notes: there is no logout in the mobile TabBar (inferred).

### 3.5 Admin

#### Flow: Admin home (dashboard)
- Who: admin.
- Entry: `/admin`, the login landing; nav item "Inicio" (src/components/admin/AdminNav.tsx:8-14).
- Steps:
  1. The server page loads user counts per role and the pending, unexpired invites (src/app/admin/page.tsx:33-49). It computes how many expire today in the admin's timezone (page.tsx:57-61).
  2. Four stat tiles link to `/admin/athletes`, `/admin/trainers`, `/admin/users?role=admin` and `/admin/invites`, with the caption "N vence(n) hoy" (page.tsx:103-129; src/components/admin/StatLink.tsx:14-33).
  3. Header actions: "Nuevo ejercicio global" -> `/admin/exercises` and "Crear invitación" -> `/admin/invites` (desktop, page.tsx:77-92). On mobile: an avatar -> `/me` plus the same two buttons (page.tsx:93-99, 132-140).
  4. The "Invitaciones pendientes" card shows up to 5 rows with "Vence hoy/mañana/en N días · invitó <name>" (page.tsx:142-201; src/lib/admin/inviteExpiry.ts:23-35). "Ver todas" appears when there are more than 5 (page.tsx:148-157).
- Happy path end: the admin navigates on with links (no mutations here).
- Errors and edges: an empty invite list shows "No hay invitaciones pendientes." with a "Crear invitación" button (page.tsx:160-170).
- Notes: "Nuevo ejercicio global" only links to the list page; the admin still has to press "+ Nuevo" there (src/components/admin/AdminExerciseList.tsx:103-114).

#### Flow: Admin creates an invite
- Who: admin.
- Entry: `/admin/invites` (nav "Invitaciones", AdminNav.tsx:12; home buttons).
- Steps:
  1. The server page loads all invites, newest first, with the token. It computes `isExpiredAtLoad` (src/app/admin/invites/page.tsx:11-46).
  2. In the "Crear invitación" form, enter Email and pick Rol: Atleta or Trainer. Admin cannot be invited (InvitesClient.tsx:127-171; src/lib/validation/userRole.ts:6-9).
  3. Submit calls the server action `createInvite({ email, role })` inside a transition (InvitesClient.tsx:84-95). The server (auth admin) lowercases the email, rejects a duplicate active pending invite for the same email and role, and rejects an email that already has a user (createInvite.ts:27-46). It then creates a 32-byte base64url token that expires in 7 days (createInvite.ts:48-60; src/lib/invites/constants.ts:1-2), and calls `revalidatePath("/admin/invites")` (createInvite.ts:62).
  4. Same screen: the email input clears (InvitesClient.tsx:93) and the list refreshes from the revalidated server render with the new row `data-status="pending"` (e2e/admin.spec.ts:17-22).
  5. "Copiar link" writes `<origin>/invite/<token>` to the clipboard. The label shows "Copiado!" for 1.5 s (InvitesClient.tsx:97-106, 238-247). This is client-only, with no server call.
- Happy path end: still on `/admin/invites`. The admin sends the link by hand (no email).
- Errors and edges (inline banner `invite-create-error`, InvitesClient.tsx:161):
  - Duplicate pending: "Ya existe una invitación pendiente para este email y rol" (createInvite.ts:30-36).
  - Existing user: "Ya existe un usuario con este email" (createInvite.ts:38-46).
  - Invalid email or role: runAction validation copy (from `emailLower` in src/lib/validation/primitives.ts; not inspected in detail).
- Notes: the admin invite does not set `gymId` or `trainerInviteFromId` (createInvite.ts:51-58), so an admin-invited athlete is created with no trainer link. A link must be added later by the admin (relations flow) or a trainer invite. The duplicate check is per email+role, so the same email can hold an athlete invite and a trainer invite at the same time (findActivePendingInvite.ts:10-22) (inferred edge).

#### Flow: Admin filters, renews and revokes invites
- Who: admin.
- Entry: `/admin/invites`.
- Steps:
  1. Search by email, status chips (Todas/Pendientes/Aceptadas/Revocadas) and role chips (Todos/Atleta/Trainer) filter the list in client state only (InvitesClient.tsx:62-82, 173-206; src/lib/validation/inviteStatus.ts:4-12; userRole.ts:32-35).
  2. Pending and not expired: buttons "Copiar link" and "Revocar" (InvitesClient.tsx:236-258).
  3. Pending and expired ("· vencida"): buttons "Renovar" and "Revocar" (InvitesClient.tsx:213-231, 259-282).
  4. "Revocar" calls the server action `revokeInvite({ inviteId })`, a conditional update pending->revoked, then `revalidatePath("/admin/invites")` (src/lib/admin/actions/revokeInvite.ts:20-29). The row re-renders as revoked with no buttons. There is no confirmation dialog (InvitesClient.tsx:108-112).
  5. "Renovar" calls the server action `extendInvite({ inviteId })`. It requires a pending, already expired invite, sets the expiry to now + 7 days, then revalidates (src/lib/admin/actions/extendInvite.ts:23-56). The row shows "Copiar link" again.
- Happy path end: same screen, updated row.
- Errors and edges:
  - Renew: "Invitación no encontrada" / "Solo se pueden renovar invitaciones pendientes" / "La invitación todavía no expiró" in the banner (extendInvite.ts:29-46; InvitesClient.tsx:114-123).
  - Revoke of an already accepted or revoked invite is a silent no-op (revokeInvite.ts:21-26). A failed revoke result is passed to `unwrap()`, which throws inside the transition (InvitesClient.tsx:110), so it is not caught by the banner. Inferred: it goes to the admin error boundary "ErrorScreen" (src/app/admin/error.tsx:6-13).
- Notes: the admin list shows all invites, including trainer-issued ones ("Por <inviter>", InvitesClient.tsx:215-235). So the admin can revoke or renew a trainer's invites. Renewal does not re-check the trainer's slots (extendInvite.ts) (inferred edge). Expiry is computed at page load (`isExpiredAtLoad`), so a row that expires while the page is open still shows "Copiar link" until reload (invites/page.tsx:36-37; InvitesClient.tsx:43-44).

#### Flow: Admin browses trainers, athletes and admins
- Who: admin.
- Entry: nav "Trainers" -> `/admin/trainers`, "Atletas" -> `/admin/athletes` (AdminNav.tsx:10-11), and the home stat tiles. Admins: `/admin/users?role=admin` (admin/page.tsx:114-118).
- Steps:
  1. `/admin/trainers` and `/admin/athletes` render the shared AdminUserDirectoryPage with `getAdminUsers({ role, search })` (src/app/admin/trainers/page.tsx:12-15; athletes/page.tsx:12-15; src/components/admin/AdminUserDirectoryPage.tsx:26-48; src/lib/admin/getAdminUsers.ts:20-65).
  2. Search is a plain GET form (`?search=`), so the URL changes and the server re-renders (src/components/admin/AdminUserList.tsx:27-39). Name or email is matched case-insensitively (getAdminUsers.ts:29-34).
  3. Each row links to `/admin/users/<id>` and shows the relation count, for example "3 atletas" (AdminUserList.tsx:43-58). The count is the number of CoachAssignment rows (getAdminUsers.ts:45-63).
  4. `/admin/users`: `?role=athlete` redirects to `/admin/athletes`; any other value or none (except `admin`) redirects to `/admin/trainers`. `?role=admin` lists admins (src/app/admin/users/page.tsx:23-61).
- Happy path end: the user detail page.
- Errors and edges: empty lists show "No hay atletas." / "No hay trainers." / "No hay admins." (AdminUserDirectoryPage.tsx:12,20; users/page.tsx:43).
- Notes: the relation count uses CoachAssignment rows, while the detail page uses the gym-graph rule (listAthletesCoachedBy). In a solo gym with no assignment row the two can differ (getAdminUsers.ts:45-63 vs src/app/admin/users/[id]/page.tsx:45) (inferred).

#### Flow: Admin edits a user (name, email, role)
- Who: admin.
- Entry: `/admin/users/[id]` from a directory row.
- Steps:
  1. The server page loads the user and calls `notFound()` if the user is missing (src/app/admin/users/[id]/page.tsx:28-38). It computes linked and available counterparts (page.tsx:40-68), the back link by role (page.tsx:70-75), and `isSelf` (page.tsx:104).
  2. UserProfileClient shows the Nombre, Email and Rol (select) fields. The select is disabled when `isSelf` ("No podés cambiar tu propio rol.") or when the user has links ("Quitá los vínculos trainer–atleta antes de cambiar el rol.") (src/app/admin/users/[id]/UserProfileClient.tsx:69-137).
  3. "Guardar" calls the server action `updateUser({ userId, name, email, role })` (UserProfileClient.tsx:49-66). The server (auth admin) runs these guards when the role changes: not the admin's own role; not demoting the last admin; the user has no coached athletes; the user has no coaches. It always checks that the email is unique. Then it updates the user and revalidates `/admin/users/<id>`, `/admin/trainers`, `/admin/athletes`, `/admin/users` and `/admin` (src/lib/admin/actions/updateUser.ts:29-120).
  4. Same screen: inline "Guardado." (`user-profile-saved`) and a refreshed server render (UserProfileClient.tsx:140-147; e2e/admin.spec.ts:74-95).
- Happy path end: same page, saved.
- Errors and edges (banner `user-profile-error`):
  - "Usuario no encontrado" (updateUser.ts:54-58).
  - "No podés cambiar tu propio rol" (updateUser.ts:63-67). The UI also locks this.
  - "No se puede degradar al último admin" (updateUser.ts:69-78). Server only. Inferred unreachable: self role change is blocked first (updateUser.ts:63-67), and the admin count includes the caller, so demoting another admin never leaves zero.
  - "Quitá los vínculos con atletas antes de cambiar el rol del trainer" / "...con trainers antes de cambiar el rol del atleta" (updateUser.ts:86-97). The UI also locks this through `hasLinks`.
  - "Ya existe un usuario con ese email" (updateUser.ts:100-108).
  - Name over 120: "El nombre es demasiado largo" (updateUser.ts:19-24).
  - Bad id in the URL: the not-found screen inside the admin chrome, "Página no encontrada" with "Ir al panel" (src/app/admin/not-found.tsx:3-5; e2e/admin.spec.ts:166-176).
- Notes: changing the email does not end that user's sessions (sessions hold the userId only, cookies.ts:15-21). There is no password reset or set-password tool for the admin. An account without a password ("Contactá a un admin", acceptInvite.ts:108) has no admin fix in the UI (inferred: no action sets passwordHash outside acceptInvite).

#### Flow: Admin impersonates a user ("Ver como este usuario")
- Who: admin (not already impersonating).
- Entry: `/admin/users/[id]`, button "Ver como este usuario". It is hidden for the admin's own record (UserProfileClient.tsx:160-183).
- Steps:
  1. Click calls the server action `startImpersonate({ userId })` (UserProfileClient.tsx:167-179). The label shows "Entrando…" while pending.
  2. On the server (auth admin), it refuses if the cookie already has `impersonatorId`, refuses self, and loads the target (startImpersonate.ts:31-52). It writes a new cookie `{ userId: target, impersonatorId: admin }` with a fresh 7 days (startImpersonate.ts:54; cookies.ts:10-32) and logs `impersonate.start` to stdout (startImpersonate.ts:56-62; src/lib/logger.ts:4-7).
  3. Redirect to the target's landing: `/`, `/trainer/athletes` or `/admin` (startImpersonate.ts:64; roleLanding.ts). The client swallows the NEXT_REDIRECT throw (UserProfileClient.tsx:175-177).
  4. On every page the root layout renders the red banner "Viendo como <name> (<email>)" with "Salir" (src/app/layout.tsx:43-55; ImpersonationBanner.tsx:19-44).
  5. The admin uses the app as the target. Every guard sees the target's role (getUser.ts:24-45).
  6. "Salir" calls the server action `stopImpersonate()`. It is not wrapped in runAction. It checks only that the cookie has `impersonatorId`, rewrites the cookie to the real admin id, logs `impersonate.stop`, and calls `redirect("/admin")` (src/lib/auth/actions/stopImpersonate.ts:13-30). It skips the admin role check on purpose, because the effective user is the target (stopImpersonate.ts:8-12).
- Happy path end: back on `/admin` as the admin.
- Errors and edges:
  - "Ya estás impersonando. Salí primero." (startImpersonate.ts:32-36). This is reachable only if an admin target opens `/admin/users/...` while impersonating, because the impersonated user must be an admin to reach that page (inferred).
  - "No podés impersonarte a vos mismo." (startImpersonate.ts:38-43). The UI hides the button for self.
  - "Usuario no encontrado" (startImpersonate.ts:48-53).
  - All three show in the profile banner `user-profile-error` (UserProfileClient.tsx:172-174).
  - `stopImpersonate` with no impersonation throws an AuthorizationError ("No hay una sesión de impersonación activa", stopImpersonate.ts:15-17) and does not return an ActionResult. The banner only renders while impersonating, so this is unreachable from the UI (layout.tsx:45).
- Notes:
  - There is no audit row in the DB, only `console.log` lines (logger.ts:4-7).
  - The impersonation cookie lasts 7 days with no shorter timeout (cookies.ts:8).
  - An admin can impersonate another admin and then has full admin power as that admin (startImpersonate.ts:44-53 has no role restriction).
  - Log out while impersonating ends both sessions (see the Log out flow).

#### Flow: Admin links or unlinks a trainer and an athlete
- Who: admin.
- Entry: `/admin/users/[id]` for a trainer (shows "Atletas vinculados" / "Vincular atleta") or for an athlete or admin (shows "Trainers vinculados" / "Vincular trainer") (src/app/admin/users/[id]/RelationsClient.tsx:29-31, 57-138).
- Steps:
  1. The server page computes `linked` from the gym graph (`listAthletesCoachedBy` / `listCoachesForAthlete`). `available` is every athlete or admin (for a trainer page) or every trainer (for an athlete page) minus the linked ones (src/app/admin/users/[id]/page.tsx:44-68).
  2. "Vincular" on an available row calls the server action `linkTrainerAthlete({ trainerId, athleteId })` (RelationsClient.tsx:39-48, 124-134). The server (auth admin) validates the trainer role and the athlete-or-admin role, then runs `ensureCoachAthleteLink` in a transaction. That creates the owner gym if missing, an active athlete membership, the CoachAssignment and a personal program, and stamps gymIds. It then revalidates both user pages and both directories (src/lib/admin/actions/linkTrainerAthlete.ts:25-64; ensureCoachAthleteLink.ts:16-88).
  3. Same screen: the row moves to "vinculados" after the revalidated render (e2e/admin.spec.ts:122-126).
  4. "Pagos" on a linked row is a link to `/admin/payments/<trainerId>/<athleteId>` (RelationsClient.tsx:76-87). See the payments flow.
  5. "Quitar" calls the server action `unlinkTrainerAthlete`, which runs `unlinkPair` -> `removeCoachAthleteLink`. That deletes the assignment and suspends the athlete membership if it was the last one. It then revalidates (src/lib/admin/actions/unlinkTrainerAthlete.ts:22-29; src/lib/gym/unlinkPair.ts:9-16; removeCoachAthleteLink.ts:12-52). There is no confirmation. The row moves back to "available" (e2e/admin.spec.ts:135-142).
- Happy path end: same page with updated lists.
- Errors and edges:
  - Link: "El usuario elegido no tiene rol de entrenador" / "El usuario elegido no puede ser entrenado" in the `link-error` banner (linkTrainerAthlete.ts:37-54; RelationsClient.tsx:106).
  - Unlink failures go through `unwrap()` (thrown, not shown inline; RelationsClient.tsx:50-55). Inferred: they reach the admin error boundary.
  - Unlink of a missing pair is idempotent (linkTrainerAthlete.test.ts:117).
- Notes:
  - Admin linking does not check `TRAINER_MAX_SLOTS` (3). Trainer invites do (claimTrainerInvite.ts:42-50), so an admin can give a trainer more than 3 athletes (linkTrainerAthlete.ts has no slot check).
  - Unlinking keeps sessions, payments and the suspended membership with its billing fields (removeCoachAthleteLink.ts:4-11).
  - The seed links trainer-role user "Toni" as an athlete of the seeded trainer and of himself through `ensureCoachAthleteLink` directly (prisma/seed.ts:296-301). linkTrainerAthlete refuses this ("trainers stay non-coachable", linkTrainerAthlete.ts:43-45), so the seed builds data the app would refuse.

#### Flow: Admin views and edits a pair's payments
- Who: admin.
- Entry: `/admin/payments/[trainerId]/[athleteId]` from the "Pagos" button on a linked row (RelationsClient.tsx:76-87). It has no nav item of its own.
- Steps:
  1. The server page loads both user headers and `getAthleteBilling(trainerId, athleteId)` and calls `notFound()` if any is missing (src/app/admin/payments/[trainerId]/[athleteId]/page.tsx:15-23). It renders `AthleteBillingClient` with `canEdit` (page.tsx:34-39). The back link always goes to the trainer's user page (page.tsx:27).
  2. Summary card "Membresía · <gym>" with fee and start date. Edit is inline: the "edit-billing" button toggles a form (src/components/payments/AthleteBillingClient.tsx:135-216, `editing` state at :54). Saving calls the server action `setMembershipBilling` (AthleteBillingClient.tsx:102-128; src/lib/payments/actions/setMembershipBilling.ts:23-55). The card returns to read mode, and `revalidatePairPaymentPaths` refreshes the trainer, athlete and admin pages (src/lib/payments/revalidatePairPaymentPaths.ts:10-19).
  3. "Agregar pago" opens a Modal (AthleteBillingClient.tsx:264, 346-438, `adding` state at :55). Pick month, amount, paid-on date and notes. "Guardar pago" calls the server action `addPayment`, an upsert for one row per gym/athlete/month (AthleteBillingClient.tsx:70-93; src/lib/payments/actions/addPayment.ts:27-88). The modal closes and the table refreshes.
  4. The row menu has "Eliminar", then "Confirmar eliminar" (Menu.ConfirmItem). It calls the server action `deletePayment` (AthleteBillingClient.tsx:95-100, 319-334; src/lib/payments/actions/deletePayment.ts:15-45). The table refreshes.
- Happy path end: same page, updated ledger (e2e/admin.spec.ts:128-133 checks only that `billing-summary` renders).
- Errors and edges (banner `payments-error`, AthleteBillingClient.tsx:132):
  - Client-side: "Monto inválido", "Elegí una fecha" (AthleteBillingClient.tsx:104-114); parsePaymentForm errors (AthleteBillingClient.tsx:72-76).
  - Server: "El atleta no es miembro de tu gimnasio" (addPayment.ts:37-43; setMembershipBilling.ts:30-39). This copy speaks to a trainer ("tu gimnasio") even when the admin sees it.
  - "No se puede registrar un pago anterior al inicio de la membresía" (addPayment.ts:46-51).
  - A pair that is not linked or not billable: notFound, which shows "Página no encontrada" in the admin chrome (page.tsx:23; admin/not-found.tsx).
  - Delete failures go through `unwrap()` and throw (AthleteBillingClient.tsx:97-99).
- Notes: payments are manual records. No processor is involved: a row means "paid for that month" (schema.prisma:411-416, comment above `model Payment`). Gym-level fee and currency (`setGymBilling`) are not editable from the admin pages. GymBillingForm is used only on the trainer side (importer list: src/components/payments/GymBillingForm.tsx).

#### Flow: Admin manages the global exercise library
- Who: admin.
- Entry: `/admin/exercises`, from nav "Ejercicios" (AdminNav.tsx:13) or the home "Nuevo ejercicio global" button.
- Steps:
  1. The server page reads `?search=&type=&muscle=` and lists exercises with `ownerId` null through `getGlobalExercises` (src/app/admin/exercises/page.tsx:46-57; src/lib/admin/getGlobalExercises.ts:23-45). Search is a GET form. Type and muscle filters are links, so each filter change is a URL change and a server re-render (exercises/page.tsx:66-129).
  2. "+ Nuevo" shows an inline create form (`creating` state). Fields: name, type, instructions, tags, video URL, muscle groups (src/components/admin/AdminExerciseList.tsx:103-154; AdminExerciseFormFields.tsx:42+). "Crear" is disabled while the name is empty (AdminExerciseList.tsx:137).
  3. "Crear" calls the server action `createGlobalExercise` (auth admin). It rejects a duplicate global name, then calls the canonical `createExercise` action with no ownerId. That action allows only admins to create globals (src/lib/admin/actions/createGlobalExercise.ts:32-71; src/lib/trainer/actions/createExercise.ts:36-76). On success the form closes and `router.refresh()` runs (AdminExerciseList.tsx:86-98).
  4. "Editar" on a row switches it to an inline edit form (`editingId` state). "Guardar" calls the admin `updateExercise(id, data)` from `src/lib/admin/actions/updateExercise.ts` (auth admin), then the row closes and `router.refresh()` runs (AdminExerciseList.tsx:36-70; updateExercise.ts:30-59). The trainer action `src/lib/trainer/actions/updateExercise.ts` is not used here; AdminExerciseList imports only the admin one (AdminExerciseList.tsx:6). The trainer one is imported as `updateTrainerExercise` by src/components/trainer/ExerciseEditForm.tsx:6.
  5. "Eliminar" switches the row to "Confirmar" / "No" (`confirmDeleteId` state). "Confirmar" calls the server action `deleteExercise(id)`, which refuses when the exercise is used in sessions or has trainer copies. On success `router.refresh()` runs (AdminExerciseList.tsx:72-84, 220-249; src/lib/admin/actions/deleteExercise.ts:13-58).
- Happy path end: same page, list refreshed (e2e/admin.spec.ts:148-164).
- Errors and edges (banner `exercise-error`, AdminExerciseList.tsx:117):
  - Create: "El nombre es obligatorio" (createGlobalExercise.ts:19); "Ya existe un ejercicio global con ese nombre" (createGlobalExercise.ts:47-51); invalid video URL (VideoUrlSchema, not inspected).
  - Edit: "Ejercicio no encontrado" (updateExercise.ts:43-47).
  - Delete: "No se puede eliminar: el ejercicio está en uso en entrenamientos" / "...hay copias de este ejercicio en bibliotecas de trainers" / "Ejercicio no encontrado" (deleteExercise.ts:31-49).
  - An empty list shows "No hay ejercicios" (AdminExerciseList.tsx:156-159).
- Notes:
  - Admin `updateExercise` and `deleteExercise` do not check `ownerId: null`. They accept any exercise id, including a trainer-owned exercise, if called directly. The UI lists only globals (updateExercise.ts:39-54; deleteExercise.ts:19-53).
  - Edit has no duplicate-name check; create has one (updateExercise.ts vs createGlobalExercise.ts:43-51).
  - Both `createGlobalExercise` and `createExercise` call `revalidatePath("/admin/exercises")`, and the client also calls `router.refresh()`, so the refresh happens twice (harmless).

### 3.6 Developer tools (no inbound links)

#### Flow: Admin opens the design-system page
- Who: admin.
- Entry: `/admin/design`. No nav item or link points to it (grep finds no `"/admin/design"` href), so it is reached by typed URL only.
- Steps:
  1. A server page shows token swatches, shapes, type, and the UI components ActionBar, Badge, Button, Card and others (src/app/admin/design/page.tsx:1-60+).
  2. `InteractiveDemos` holds only local state: a weight stepper, a confirm, a modal and a drawer, with a "last action" readout (src/app/admin/design/InteractiveDemos.tsx:1-21). No server calls.
- Happy path end: same page.
- Errors and edges: none.
- Notes: a developer reference page inside the admin area.

#### Flow: Component previews (/preview)
- Who: any signed-in role (no role check, src/app/preview/layout.tsx:5-16).
- Entry: `/preview`, by typed URL only (no inbound links).
- Steps:
  1. `/preview` lists 4 previews (src/app/preview/page.tsx:5-27).
  2. `/preview/session-end-modal`: variant buttons open SessionEndModal with `submitAction` stubbed to `ok()`, so nothing is saved (src/app/preview/session-end-modal/SessionEndModalPreview.tsx:11-45).
  3. `/preview/timer`: ExerciseTimer variants with an in-page events log. Nothing is saved (src/app/preview/timer/page.tsx:8-18).
  4. `/preview/week-editor`: mounts the real trainer `WeekDetailTable` with mock data and a fake trainer id (src/app/preview/week-editor/page.tsx:8-28). Edits fire the real trainer server actions with fake ids, which fail on purpose ("autosaves que fallan a propósito", page.tsx:17-21). For a non-trainer viewer they return `forbidden`; for a trainer, they fail on lookups (inferred from runAction.ts:116).
  5. `/preview/dashboard?ver=&day=&cuerpo=`: coach dashboard and athlete progress cards on mock data. Overlay, day and range are URL params, so each change is a navigation (src/app/preview/dashboard/page.tsx:21-62). It renders the real `AttentionCard` -> `AlertRow`, which imports the real `updateSetCoachNotes` and `DismissAlertButton` actions (src/components/dashboard/AlertRow.tsx:13-15, 68, 116). Inferred: replying or dismissing there calls the real server with mock ids and fails.
- Happy path end: same page.
- Errors and edges: failing autosaves show the editor's error status (by design).
- Notes: the page text says "Nada de esto toca la base" (preview/page.tsx:33-34), but the week-editor and dashboard previews do call real server actions. The mock ids make the calls fail, so no data changes (inferred).

## 4. Routes and server actions not part of any flow above

Every `page.tsx` (37 pages) and the one `route.ts` appear in a section 3 flow. These are left over:

**Route-like files**
- `/manifest.webmanifest` (src/app/manifest.ts:4-27): PWA manifest, `start_url "/"`, standalone. The middleware lets it through before auth (src/middleware.ts:46).
- `/trainer` (no src/app/trainer/page.tsx): renders src/app/trainer/not-found.tsx inside the trainer shell (inferred).
- Error and not-found screens:
  - src/app/error.tsx and src/app/global-error.tsx report to Sentry (error.tsx:14-16).
  - src/app/not-found.tsx: "Volver al inicio" → `/`.
  - src/app/admin/{error,not-found,loading}.tsx: "Ir al panel" → `/admin`. The admin and trainer error boundaries do not call Sentry.
  - src/app/trainer/{error,not-found,loading}.tsx: "No pudimos cargar esta página" / "Ir a mis atletas".
  - src/app/(athlete)/{not-found,loading}.tsx: "Ir a mi entrenamiento". There is no athlete `error.tsx`, so athlete errors go to the root boundary.
- Unlinked, but covered as developer tools in 3.6: `/admin/design` and `/preview`, `/preview/dashboard`, `/preview/session-end-modal`, `/preview/timer`, `/preview/week-editor`.

**Files with "use server" that no flow uses**
- src/lib/trainer/actions/updateBlockSeriesCount.ts: dead. No importer outside tests (src/lib/trainer/__tests__/updateBlockSeriesCount.test.ts; src/lib/trainer/actions/__tests__/emomBlocks.test.ts). It also checks only the trainerId stamp (line 47).
- src/lib/payments/currencies.ts: not an action. The only "use server" text is in a comment (line 1). It exports `BILLING_CURRENCIES = ["ARS","USD"]`.
- src/lib/serverActions/runAction.ts: the action pipeline, not an action.

**Server-callable reads that flows use (listed for completeness)**
- src/lib/trainer/searchExercises.ts (T7)
- src/lib/workouts/searchExercisesForAthlete.ts (A9)
- src/lib/trainer/actions/getAthleteWeekSummaries.ts (T6)
- src/lib/trainer/actions/listTrainerAthletes.ts (T6)

**Helpers in `actions/` folders that are not actions**
- src/lib/workouts/actions/updateComment.ts: a `server-only` DB helper. Only updateBlockComment, updateExerciseComment and updateDayNotes call it.
- src/lib/auth/requireTrainer.ts: a role assert for page readers that do not run through runAction (getAthleteDashboard, getAthleteOverview, getAthleteStatsForTrainer, getAthleteProfile, getTrainerAthleteHeader, requireTrainerForAthlete).

**Other unused or stale code**
- `createProgram` accepts `methodologyPackId`, but no form sets it (src/lib/programs/actions/createProgram.ts:21).
- `AcceptInviteClient` types `role` as possibly "admin", but admins cannot be invited (src/app/invite/[token]/AcceptInviteClient.tsx:18).
- `SkipDayDialog` has a `pending` prop that DayPickerDrawer never passes (DayPickerDrawer.tsx:313-318).
- The `suggestedHref` "week-complete" → "/" branch is never used as a redirect target (src/lib/workouts/suggestedHref.ts:7-8).

## 5. Structure

### 5.1 Same-screen state changes (SPA-like screens)

- **`/{week}/{day}` workout (WorkoutViewer, src/components/workout/WorkoutViewer.tsx)**: the most SPA-like screen. States:
  - active block: `?block=N` written with `history.replaceState`, with no navigation (WorkoutViewer.tsx:319-334);
  - first-visit gesture hint (localStorage);
  - top error banner `workout-action-error`;
  - outbox "Cambios sin sincronizar (N)" notice and outbox "rechazado por el servidor" banner;
  - ExerciseDetailDrawer, with streamed history;
  - SetEditDrawer, with an inline save error;
  - SubstituteExercisePicker modal: loading, results, empty;
  - DayPickerDrawer (also opened by `?picker=open`): week selection, SkipDayDialog, recover-day confirm, skip/recover-week confirm, inline skip error;
  - SessionEndModal, with an inline save error;
  - RestTimer floating clock: chips, pause, resume, stop;
  - full-screen ExerciseTimer or PerSideExerciseTimer: side 1, between, side 2;
  - EmomTimer: idle, running, paused, completed, with the floating clock;
  - per-card optimistic pending, completed, skipped and mixed states, a spinner and dimming while a write is in flight.
- **`/` Hoy (src/app/(athlete)/page.tsx)**: three server-chosen variants on one URL: redirect away, WeekCompleteScreen, or the "Hoy" page with ProgramPicker. ProgramPickerCard states: pending, inline error, SkipDayDialog open, "Completaste este programa".
- **`/me/coaches`**: PendingInviteCard "Aceptando…" and inline error. **`/me/coaches/[trainerId]`**: leave ConfirmDialog. **`/me/programas`**: FollowButton pending, error, toggled label.
- **`/stats`**: all state is in the URL query (`tab`, `range`, `month`, `day`, `cuerpo`). The page is server-rendered on each change, so it is not a client SPA.
- **Trainer week editor** (`/trainer/athletes/[id]/week/[n]` and `/trainer/programs/[pid]/week/[n]`, WeekDetailTable):
  - SaveStatus: idle, "Guardando...", "✓ Guardado", "Guardado HH:MM", "⚠ Error al guardar — reintentando";
  - optimistic local Maps for sets and notes;
  - ExercisePicker modal (add or replace, with a "create: choose type" sub-state);
  - TrainerSetDrawer;
  - day collapse;
  - NoteChip inline edit; RestControl popover;
  - BlockTypeControl menu and EMOM-convert confirm;
  - delete-block confirm; exercise menu with a two-step delete; header "…" menu with a two-step delete;
  - EditWeekStart modal (athlete weeks only);
  - InlineExerciseAdd typeahead.
- **Trainer athlete Programa** (`/trainer/athletes/[id]`):
  - branches: unlinked, zero weeks, or overview;
  - AddProgramWeekForm as a card or a modal, with the modes own, fromAthlete and empty, and its loading states;
  - AthleteProfileCard modal;
  - the overview window comes from the `?from&to` URL params.
- **Trainer athlete Panel** (`/trainer/athletes/[id]/dashboard`):
  - per alert: reply form open or closed, and "Visto"/"Restaurar" with a `router.refresh()`;
  - the "Vistos" `<details>` section;
  - `?ver`, `?month` and `?day` are URL state;
  - Suspense skeletons.
- **Trainer program detail** (`/trainer/programs/[id]`): EditProgramDialog modal; Archive confirm (an error replaces its text); Enroll modal; AddProgramWeekForm.
- **Trainer exercise library** (`/trainer/exercises`):
  - editor modal in create or edit mode;
  - muscle filter modal and type filter menu, which push URL params;
  - select mode with BulkActionBar;
  - debounced search, pushed to the URL.
- **Trainer invites** (`/trainer/invites`): "Copiado!" feedback; the button disabled at the cap ("Sin slots disponibles"); pending, expired, accepted and revoked rows.
- **Payments**:
  - `/trainer/payments`: per-gym fee form, with idle, saving, "Guardado" and error states.
  - `AthleteBillingClient`, used by `/trainer/payments/[id]` and `/admin/payments/[t]/[a]` (editable) and by `/me/coaches/[t]` (read-only): membership card in view or edit mode; add-payment modal; payment row menu with a two-step delete; page-level error banner.
- **`/admin/invites`**: create form (idle, pending, error); client-only filters (search, status chips, role chips); per row: Copiar link, which flips to "Copiado!" for 1.5 s, Revocar, Renovar, or no buttons.
- **`/admin/users/[id]`**:
  - profile form, with the role select locked for yourself or when links exist, plus "Guardado." and an error banner;
  - impersonate button with "Entrando…";
  - relations: linked list (Pagos, Quitar), available list (Vincular), and a link error.
- **`/admin/exercises`**: list, inline create form, one row in edit mode, one row in delete-confirm mode, error banner. Filters are URL-driven.
- **`/login`** and **`/invite/[token]`**: pending, field-error and banner states. The invite page's server state is one of invalid, revoked, accepted, expired, or pending (new or existing mode).
- **Global**: the impersonation banner shows on every screen while impersonating (src/app/layout.tsx:43-55). The AppShell sidebar is collapsed or expanded (cookie).

### 5.2 Redirect map

**Middleware and layout guards**

| From | To | Why | Where |
|---|---|---|---|
| any non-public path, no valid cookie | `/login` | not authenticated | src/middleware.ts:32-34 |
| `/login`, valid cookie | `/` | already signed in (a trainer then bounces to `/trainer/athletes`, an admin stays on the athlete home) | src/middleware.ts:28-30 |
| `(athlete)/*`, no user row | `/login` | session gone | src/app/(athlete)/layout.tsx:12 |
| `(athlete)/*`, role trainer | `/trainer/athletes` | "Trainers have no athlete data" | src/app/(athlete)/layout.tsx:14 |
| `/trainer/*`, no user | `/login` | | src/app/trainer/layout.tsx:15 |
| `/trainer/*`, role not trainer | `/` | admin and athlete land in the athlete area | src/app/trainer/layout.tsx:16 |
| `/admin/*`, no user | `/login` | | src/app/admin/layout.tsx:16 |
| `/admin/*`, role not admin | `/` | | src/app/admin/layout.tsx:17 |
| any page using getSessionUser, user gone mid-request | `/login` | | src/lib/auth/getSessionUser.ts:14 |

**Page redirects**

| From | To | Why | Where |
|---|---|---|---|
| `/`, no followed programs, pending day | `/{w}/{d}` | resume training | src/app/(athlete)/page.tsx:32-34 |
| `/`, no followed programs, no workouts | `/week` | empty state lives there | src/app/(athlete)/page.tsx:47 |
| `/admin/users?role=athlete` | `/admin/athletes` | legacy hub | src/app/admin/users/page.tsx:27-29 |
| `/admin/users`, any role other than admin, or none | `/admin/trainers` | legacy hub | src/app/admin/users/page.tsx:30-32 |
| `/trainer/programs/[id]`, personal program | `/trainer/athletes/<athleteUserId>` | personal programs are managed from the athlete page | src/app/trainer/programs/[programId]/page.tsx:47-49 |

**Server-action redirects**

| From | To | Why | Where |
|---|---|---|---|
| `login` success | `roleLandingPath`: athlete `/`, trainer `/trainer/athletes`, admin `/admin` | per-role landing | src/lib/auth/actions/login.ts:51; roleLanding.ts:4-14 |
| `acceptInvite` success | `/`, for every role (a trainer bounces again) | | src/lib/auth/actions/acceptInvite.ts:181 |
| `logout` | `/login` | | src/lib/auth/actions/logout.ts:8 |
| `startImpersonate` | the target's `roleLandingPath` | | src/lib/auth/actions/startImpersonate.ts:64 |
| `stopImpersonate` | `/admin` | | src/lib/auth/actions/stopImpersonate.ts:29 |

**Client navigations (router.push / replace)**

| From | To | Why | Where |
|---|---|---|---|
| DayPickerDrawer, day tap | `/{selectedWeek}/{day}` | change day | src/components/workout/DayPickerDrawer.tsx:170 |
| ProgramPickerCard "Entrenar" | `/{weekNumber}/{dayIndex}` | open the copied program day | src/components/athlete/ProgramPickerCard.tsx:76 |
| LeaveTrainerButton | `/me/coaches` (replace) | the trainer page is gone | src/app/(athlete)/me/coaches/[trainerId]/LeaveTrainerButton.tsx:20 |
| CreateProgramForm | `/trainer/programs/<id>` | open the new program | src/app/trainer/programs/new/CreateProgramForm.tsx:45 |
| ArchiveProgramButton | `/trainer/programs` | the program is hidden now | src/app/trainer/programs/[programId]/ArchiveProgramButton.tsx:58 |
| AddProgramWeekForm (also from the athlete page) | `/trainer/programs/<pid>/week/<n>` | edit the new template week | src/components/trainer/AddProgramWeekForm.tsx:141-143 |
| DeleteWeekButton | next week, else previous week, else `/trainer/athletes/<id>`, then refresh | | src/components/trainer/DeleteWeekButton.tsx:29-34 |
| DeleteProgramWeekButton | next week, else previous week, else `/trainer/programs/<pid>` (a personal program redirects again to the athlete page) | | src/app/trainer/programs/[programId]/week/[weekNumber]/DeleteProgramWeekButton.tsx:29-33 |
| WeekOverviewTable, week header | `editorHref`: the template editor when the calendar has fewer days than the template, else the athlete week editor | | src/components/trainer/WeekOverviewTable.tsx:162-164; src/lib/trainer/getAthleteOverview.ts:210-213 |
| ExerciseLibrary search and filters | `/trainer/exercises?…` | URL-driven filters | src/components/trainer/ExerciseLibrary.tsx:135 |

**notFound()**
- `/{w}/{d}`: bad params or no session (src/app/(athlete)/[week]/[day]/page.tsx:47-60).
- `/week`: bad `?week` or an empty week (week/page.tsx:25, 63-65).
- `/me/coaches/[trainerId]`: not billed or not linked (page.tsx:24).
- Trainer week editor: not linked, bad week or empty week (week/[weekNumber]/page.tsx:47).
- `/trainer/programs/[id]` (page.tsx:46) and its week page (page.tsx:33).
- `/trainer/payments/[athleteId]` (page.tsx:23).
- `/admin/users/[id]` (page.tsx:38).
- `/admin/payments/[t]/[a]` (page.tsx:23).

**Refresh without a URL change**
- `router.refresh()` calls:
  - WorkoutViewer: lines 223, 227, 256, 356, 370, 464, 468;
  - EmomTimer: 65, 72;
  - SessionTimers: 105, 111;
  - OutboxSync: 27;
  - FollowButton: 31; ProgramPickerCard: 74;
  - DismissAlertButton: 29; AlertRow: 74;
  - AthleteProfileCard: 58; EditProgramDialog: 64;
  - ExerciseLibrary: 162, 184; ExerciseEditForm: 82;
  - AdminExerciseList: 68, 82, 96.
- The other mutations rely on `revalidatePath` inside the action.

### 5.3 Cross-cutting

- **Auth and session**
  - The `session` cookie holds AES-256-GCM-encrypted JSON `{userId, expiresAt, impersonatorId?}`, encoded as base64url (src/lib/auth/session.ts:6-40). It is httpOnly, `secure` in production, `sameSite=lax`, and lasts 7 days with no sliding refresh (src/lib/auth/cookies.ts:7-32).
  - The key is `SESSION_SECRET` (64 hex characters).
  - Two decryptors exist: Edge (Web Crypto) for the middleware and Node `crypto` for server code. Both accept legacy base64 (session.edge.ts:36-46; session.ts:45-50).
  - Sessions are stateless: no DB session table and no server-side revoke. Changing a user's email or role does not end that user's sessions.
  - Passwords use bcrypt, cost 4 in development and 12 in staging and production (src/lib/auth/password.ts:6-10).
  - The rate limit is in memory, 10 attempts per 15 minutes, keyed by lowercased email. It covers only login and the existing-account branch of acceptInvite, not new signups, and resets on redeploy (src/lib/auth/rateLimit.ts:4-24).
  - Impersonation is a field in the cookie (see 2.5).
  - Security headers: X-Frame-Options DENY, nosniff, Referrer-Policy, HSTS (next.config.ts:38-53).
- **Email**: none. No mail provider exists in package.json or src. Invites go out as a copied link (src/app/admin/invites/InvitesClient.tsx:97-106) or through the Web Share API / a WhatsApp `wa.me/?text=` link (src/app/trainer/invites/TrainerInvitesClient.tsx:60-67; src/lib/invites/inviteShare.ts:2-9). No password reset exists.
- **Payments**: manual bookkeeping. There is no processor (no Stripe or MercadoPago).
  - A `Payment` row per (gym, athlete, month) means "paid" (schema.prisma:411-446).
  - The expected amount is the gym fee or the per-membership override (src/lib/payments/cycle.ts; membershipBilling.ts).
  - Statuses: overdue, pending, soon, paid (src/lib/payments/getBillingRoster.ts).
  - Currencies: ARS, USD.
  - A CSV export is available at `/trainer/payments/export`. The route checks its own auth and returns 401 plain text for a non-trainer (src/app/trainer/payments/export/route.ts:8-22).
  - Athletes see an overdue banner only on `/{w}/{d}` (src/components/athlete/OverduePaymentBanner.tsx).
- **External services**
  - Sentry (`@sentry/nextjs`): server and edge init through src/instrumentation.ts:9-16, client init through src/instrumentation-client.ts:9-12. AuthorizationError is filtered out (src/instrumentation.ts:21-28; src/lib/errors/captureException.ts:5-8). Unknown action errors are reported (runAction.ts:52-56).
  - Hosting is Railway, one replica. `preDeploy` runs `prisma migrate deploy` and the preview seed (.railway/railway.ts:9-22). The healthcheck is `/login`.
  - PR environments are forced to `staging` and seeded (src/lib/deploy/isPrEnv.ts:2-4; env.config.ts:25-29).
  - The seed refuses production unless an override env var is set (prisma/seed.ts:217-226).
  - Fonts are self-hosted (src/app/layout.tsx:10-25). The image optimizer is off (next.config.ts:18-20).
- **Background jobs**: none on the server (no cron, queue or scheduler). The only recurring work runs on the client: `OutboxSync` replays queued set writes on mount, on `online`, on tab visible, and every 30 s (src/components/workout/OutboxSync.tsx:19-56; src/lib/workouts/outbox.ts:171-205; localStorage key `bloc.setOutbox.v1`, max 200 entries, a 48 h expiry on rejection). Invite expiry is not a job either: an expired invite stays `pending` and is judged by `expiresAt` when it is read.
- **Caching and revalidation**: mutations call `revalidatePath`. Set-logging actions deliberately do not, and rely on optimistic UI (logSetCompletingPrevious.ts:17-21). Some pages are `force-dynamic` (the trainer dashboard, invites and payments).
