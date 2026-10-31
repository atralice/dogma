# Bloc, read from the AppMap only (round 4)

Source: `maponly-r4/.map/` only (131 nodes, 29 flows, 20 features, 5 surfaces, 12 zones, 19 modules, 2 sources, 68 pictures (34 screens x phone + desktop)). I read the whole YAML and about 12 pictures. I read `docs/SCHEMA.md` for field meanings. I read no code. Paths below are relative to `.map/`.

Counted with a small script over `nodes/`: 680 arcs, 178 of them `menu: true` (26%); 19 side-effect arcs; no arc points to a missing node or state; 19 states have no inbound arc; 3 actions have no arcs; 2 nodes have no inbound arc at all (`admin-design`, `sync-outbox`).

## 1. The app in 5 lines

1. Bloc is a Spanish-language (Argentina) workout-coaching web app: trainers program weekly workouts and athletes log them on a phone (`appmap.yaml` description; UI text in every node).
2. Users: athletes (phone app: Hoy/Entrenar, Progreso, Perfil), trainers ("Coach Studio", desktop: Atletas, Programas, Biblioteca, Pagos, Invitaciones), admins ("Bloc Admin": users, invites, global exercises, pair payments, impersonation). Signed-out people see only `/login` and `/invite/:token` (`surfaces/*.yaml`, pictures).
3. There is no sign-up and no email. Accounts come only from invite links that a trainer or an admin copies and shares by hand (`features/invite-onboarding.yaml`, `features/session-auth.yaml`).
4. Main loop: a trainer invites an athlete, then builds weeks in the athlete's personal program or in a gym program template. The athlete picks a day on Hoy, which copies it into their calendar. The athlete logs sets (tap/double-tap/hold, optimistic, offline queue) and gives end-of-day feedback. Skips, high RPE and notes become alerts on the trainer's Panel. The trainer replies and edits the next week (`flows/program-a-week.yaml`, `nodes/materialize-program-session.yaml`, `nodes/athlete-day.yaml`, `nodes/trainer-athlete-dashboard.yaml`).
5. Side loop: monthly fees and payment records. The trainer records each payment by hand (the app moves no money), and the athlete sees status and an overdue banner (`features/membership-payments.yaml`, `sources/database.yaml`).

## 2. Users and what each can do

How I know: the node field `roles:` is the lock. SCHEMA.md line 139 says no `roles` means everyone has the node. SCHEMA.md line 168 says an arc's lock is the roles of the node it lands on. The `check-*` door actions say where the other roles are sent. `audiences:` on surfaces and features is coarser and sometimes disagrees (see below).

### Signed-out visitor (not an audience in `appmap.yaml`; I inferred it from nodes with no `roles`)
- Open `/login` and log in (`nodes/login.yaml`, `nodes/log-in.yaml`). The limit is 10 tries in 15 minutes per email (`flows/sign-in.yaml`).
- Open an invite link `/invite/:token` (`door.single_use: true`) and make an account with a name and a password, or confirm an existing account with a password (`nodes/invite.yaml`, `nodes/accept-invite.yaml`, `nodes/check-invite.yaml`).
- Nothing else: every other door goes through a `check-*` that sends a person with no session to `/login`.
- Silent: `appmap.yaml` has no "visitor" audience, and `surfaces/auth.yaml` lists `audiences: [athlete, trainer, admin]`, although the people on it are not signed in yet.

### Athlete (`roles: [athlete, admin]` on every athlete node)
- Hoy (`/`): continue the last open day, pick ("Entrenar") or skip ("Saltear") a day of a followed program (`nodes/athlete-today.yaml`, `nodes/materialize-program-session.yaml`).
- Train a day (`/:week/:day`): tap or hold to log or skip sets and exercises, double-tap to type real values, use timers, substitute an exercise, skip or recover a day or a week, give end-of-day feedback (`nodes/athlete-day.yaml` and its actions).
- See a week (`/week`) and progress (`/stats`, three tabs, the coach's last reply) (`nodes/athlete-week.yaml`, `nodes/athlete-stats.yaml`).
- Perfil (`/me`): read-only account data. Open Mis entrenadores (accept pending coach invites with no password; see fee and payments per coach; leave a coach) and Programas (follow or unfollow published gym programs). Log out (`nodes/athlete-profile.yaml`, `nodes/athlete-coaches.yaml`, `nodes/athlete-coach.yaml`, `nodes/athlete-programs.yaml`).
- Cannot: edit the profile, pay, or stop the personal program (`features/athlete-profile.yaml`, `nodes/unfollow-program.yaml`).

### Trainer (`roles: [trainer]`)
- Atletas: weekly roster digest and a list with search; a row opens the athlete's Panel (`nodes/trainer-athletes.yaml`).
- Per athlete, three tabs: Panel (alerts, mark seen or restore, reply to set notes), Programa (weeks grid, athlete profile, new week), Progreso (`nodes/trainer-athlete-dashboard.yaml`, `nodes/trainer-athlete.yaml`, `nodes/trainer-athlete-stats.yaml`).
- Week editors: the athlete calendar week (`trainer-athlete-week`) and the program template week (`trainer-program-week`). They are the same editor, with about 20 edit actions.
- Programas: create, edit (publish, repeat), archive, add, copy or delete weeks, assign to or remove from linked athletes (`nodes/trainer-program*.yaml`).
- Biblioteca: create, edit and bulk-retype own exercises. There is no delete (`nodes/trainer-exercises.yaml`).
- Pagos: gym fee, per-athlete fee, record or delete payments, CSV export (`nodes/trainer-payments.yaml`, `nodes/trainer-payment.yaml`).
- Invitaciones: invite athletes (3 slots), copy or share the link, revoke (`nodes/trainer-invites.yaml`).
- Log out: only in the desktop sidebar. "on a phone the trainer cannot log out" (`nodes/trainer-athletes.yaml`; the phone picture `pictures/trainer-athletes.phone.png` shows a bottom bar with no log-out).

### Admin (`roles: [admin]`, and also `[athlete, admin]` on athlete nodes)
- Inicio: role counts and up to 5 pending invites (`nodes/admin-home.yaml`).
- Users: Atletas, Trainers, Admins lists (Admins only from Inicio), user page with name, email and role edit, link or unlink trainer and athlete, "Ver como este usuario" (`nodes/admin-*.yaml`, `nodes/start-impersonate.yaml`).
- Invitaciones: create (athlete or trainer only, never admin), copy link, renew expired, revoke (any invite, also a trainer's).
- Ejercicios: global library CRUD (create, update, delete).
- Pair payments: the same billing component as the trainer's (`nodes/admin-pair-payments.yaml`).
- Design system page `/admin/design`, with no link to it (`nodes/admin-design.yaml`).
- Admin is also an athlete: every athlete node has `roles: [athlete, admin]`, and "Mi perfil" in the admin menu goes to `athlete-profile`. An admin can be linked to a trainer as an athlete (`nodes/admin-link-trainer-athlete.yaml`), accept a coach invite (`nodes/accept-pending-trainer-invite.yaml`), and only an admin sees "Panel de admin" on Perfil.

### Developer (feature `internal: true`)
- `/preview/*` component previews, for any signed-in person (`surfaces/previews.yaml`, `nodes/preview*.yaml`).

### Cross-role facts from `check-*` nodes
- Trainer → athlete app: refused. `check-athlete`, `check-today`, `check-day`, `check-week` and `check-coach` all send a trainer to `/trainer/athletes`.
- Admin → trainer app: refused. `check-trainer` sends a non-trainer to `/`. The only way in is impersonation (`nodes/check-trainer.yaml`).
- Athlete → admin app: refused. `check-admin` sends to `/` (`nodes/check-admin.yaml`).
- Signed-in person → `/login`: sent to `/`, so an admin lands on the athlete home, not `/admin` (`nodes/check-signed-out.yaml`).

### Where the map is silent or ambiguous about who can do what
- Previews: `surfaces/previews.yaml` says any signed-in person (all three audiences). `features/component-previews.yaml` says "no role check limits it". `nodes/preview-week-editor.yaml` says "A person who is not a trainer gets a refusal". Is that refusal a page-level block, or only the failing server actions? I cannot tell.
- `surfaces/athlete.yaml` has `audiences: [athlete, admin]`, but `features/workout-day.yaml` and the others under it name no audiences. I have to read `roles` per node.
- Shared actions: `add-payment`, `delete-payment`, `set-gym-billing`, `set-membership-billing`, `create-exercise` and `update-exercise` have `roles: [trainer, admin]`. For payments, the admin screen exists (`admin-pair-payments`). `set-gym-billing` has no admin screen arc: only `trainer-payments` reaches it. So how does an admin set a gym fee? `create-exercise`/`update-exercise` list admin, but the admin UI uses `admin-create-global-exercise`/`admin-update-exercise`. `create-exercise` says "The admin global create also uses this action". Is that internal reuse, or a second path? Unclear.
- Gym coaches: payment actions say "an active owner or coach of the gym". `sources/database.yaml` says "No app code adds a trainer to the gym of another trainer as a coach". So the "coach of the gym" role exists in data but has no UI path. Is it reachable at all?
- Impersonation: while impersonating, the admin has the target's role for all checks (`nodes/start-impersonate.yaml`). The map does not say which admin-only things stay visible (for example, does "Panel de admin" show while impersonating an athlete?).
- Trainer as athlete: the database says the app refuses a trainer as an athlete (seed only). But `pictures/trainer-athletes.phone.png` (trainer Solange) lists an athlete "Toni", and `pictures/admin-user.desktop.png` shows "Toni" as a linked *trainer* of Amani. They may be two people named Toni, or the seed. I cannot tell.
- Device-specific controls: `admin-home` has two "Crear invitación" arcs and two "Mi perfil" arcs (desktop header vs phone body), and trainer "Cerrar sesión" is desktop only. Arcs have no viewport field, so the map cannot say "this control exists only on a phone".

## 3. Flows

Notation: **[server]** = a server action, mutation or route. **[redirect]** = a server redirect to a new URL. **[client nav]** = a client navigation to a new URL. **[in place]** = the same screen changes (modal, drawer, inline, refresh). **[optimistic]** = the UI changes before the server answers. Most of these labels come from `what:` prose, not from structured fields (see section 5).

### 3.1 Sign in (`flows/sign-in.yaml`)
- Who: anyone with an account (all three roles).
- Entry: `/login` (`nodes/login.yaml`, main door; `start: login` in `appmap.yaml`). You reach it by opening the app while signed out: every `check-*` sends there.
- Steps:
  1. `login` screen: Email and Password, then "Ingresar" (cta).
  2. `log-in` [server]: checks the credentials, sets a 7-day cookie, [redirect] by role: athlete to `/`, trainer to `/trainer/athletes`, admin to `/admin` (`nodes/log-in.yaml` arcs to `athlete-today`, `trainer-athletes`, `admin-home`).
  3. `athlete-today` (door `check-today`): for an athlete with no followed program, a further [redirect] to the next open day (`athlete-day`) or to `/week` (`nodes/check-today.yaml`).
  4. Optional: `athlete-day`.
- Happy path end: the role home. The app never returns to the URL first requested (`flows/sign-in.yaml`).
- Errors: `login.wrong-credentials` (one message for a bad email or password); `login.rate-limited` (10 tries in 15 minutes per email; a redeploy clears the counts). After an error the form clears both fields (`nodes/log-in.yaml`).
- Could not tell from the map:
  - The flow steps cover only the athlete branch. Trainer and admin ends are only in `log-in` arcs.
  - Does `log-in` [redirect] an athlete straight to the day, or to `/` first and then on (two hops)? The prose says "an athlete goes to /, then on", which I read as two hops.
  - What exact message does rate-limited show, and does the form disable?
  - Is the email case-sensitive? Is there a trimming rule?
- Confidence: high.

### 3.2 Sign out (`flows/sign-out.yaml`)
- Who: all roles.
- Entry: athlete Perfil "Cerrar sesión" (`nodes/athlete-profile.yaml`); admin and trainer sidebar menu arc `log-out` (on every admin and trainer screen).
- Steps:
  1. `athlete-profile` (or any admin or trainer screen, through the menu).
  2. `log-out` [server]: deletes the cookie, then [redirect] to `/login`. "always works".
  3. `login`.
- Happy path end: `/login`.
- Errors: none. Edge: during impersonation it also ends the admin session, with no warning (`nodes/log-out.yaml`).
- Could not tell from the map:
  - A trainer on a phone has no log-out at all (`nodes/trainer-athletes.yaml`). Is that intended or a bug? The map states it as fact only.
  - Is there a confirm before log-out? I assume none; no state is shown.
  - Does the cookie deletion stop other devices? "the server keeps no list of sessions", so other devices stay signed in for up to 7 days (inferred).
- Confidence: high.

### 3.3 Invite an athlete (trainer) (`flows/invite-an-athlete.yaml`)
- Who: trainer.
- Entry: Trainer menu "Invitaciones" to `/trainer/invites` (`nodes/trainer-invites.yaml`, door `check-trainer`).
- Steps:
  1. `trainer-invites`: Email, then "Invitar" (cta).
  2. `create-trainer-invite` [server]: makes a 7-day link; the list shows the row; the slot count goes up [in place].
  3. `trainer-invite-message` (kind `message`, `channel: other`): "Copiar link" copies; "Compartir" opens the OS share menu or WhatsApp with a fixed Spanish text. These run in the browser; no server call (inferred from `nodes/trainer-invite-message.yaml`).
- Happy path end: still on `/trainer/invites`; the link is in a chat outside the app.
- Errors: `trainer-invites.form-error`: slot limit (3), an open athlete invite for that email from anyone, the email is a trainer account, or already an athlete of this trainer (`nodes/create-trainer-invite.yaml`).
- Could not tell from the map:
  - Does the form validate the email format in the browser or on the server?
  - Can a trainer invite an email that already has an athlete account linked to another trainer? (The error list does not exclude it, and `invite.existing-account` suggests yes.)
  - What does the slot card look like at 3 of 3? The button text is "Sin slots disponibles"; is the form hidden or disabled?
- Confidence: high.

### 3.4 Athlete onboarding (`flows/onboarding.yaml`)
- Who: trainer, then a signed-out new person who becomes an athlete.
- Entry: `/trainer/invites`; then the invite link `/invite/:token`.
- Steps:
  1. `trainer-invites` then `create-trainer-invite` [server] [in place].
  2. Optional `trainer-invite-message` (copy or share).
  3. `invite` (door `check-invite` [server read]): it picks the state: the form, `invalid`, `revoked`, `used`, `expired` or `existing-account`.
  4. `accept-invite` [server]: makes the account (name of at most 100 characters, password of 8 to 72 characters), links to the trainer (membership and personal program), signs in, then [redirect] to `/`.
  5. `athlete-today` (door `check-today`): with no followed program (the personal program has no weeks yet), [redirect] to `/week`.
  6. Optional `athlete-week.no-workouts` ("Aún no tenés entrenamientos", with "Ver mis entrenadores" and "Ver programas" when the gym published any).
- Happy path end: `/week` empty state. Side effect: the athlete shows in the trainer's Atletas (`accept-invite` → `trainer-athletes`, side-effect).
- Errors: `invite.invalid`, `invite.revoked`, `invite.expired` (they tell the person to "ask the admin", also for a trainer invite, and have no link); `invite.used` (link to `login`); `invite.form-error` (signed in, used/revoked/expired at submit, trainer at 3 linked athletes).
- Could not tell from the map:
  - Step 5 to 6: `check-today` arcs to `athlete-week`, not `athlete-week.no-workouts`. The flow names the state; no arc does (`nodes/check-today.yaml` vs `nodes/check-week.yaml`, which does arc to `no-workouts`).
  - What does `invite.invalid` mean exactly: an unknown token only, or also a malformed token?
  - Expiry versus slot: the trainer reached 3 linked athletes after the invite was made. The accept fails, but the person can do nothing: the error page tells them to "ask the admin". What does the form-error say?
  - Is there a password-confirm field? The picture shows only Nombre and Contraseña.
  - `features/invite-onboarding.yaml` says nobody is notified. Does the trainer's invite row change to "accepted" in place, or only on reload?
- Confidence: high for steps; medium for the end state.

### 3.5 Invite a user (admin) (`flows/invite-a-user.yaml`)
- Who: admin, then a new athlete or trainer.
- Entry: admin menu "Invitaciones" (`/admin/invites`) or "Crear invitación" on Inicio (`nodes/admin-home.yaml`).
- Steps:
  1. Optional `admin-home` (both "Crear invitación" arcs go to `admin-invites`: it is a navigation, not a modal).
  2. `admin-invites`: Email and Rol (Atleta or Trainer), then "Crear invitación" (cta).
  3. `admin-create-invite` [server]: the email clears; the list refreshes [in place].
  4. (Not in the flow steps) "Copiar link", then `admin-invite-message` [client only, clipboard, "Copiado!"].
  5. `invite`, then `accept-invite` [server] [redirect] to `/`.
  6. `athlete-today`. A trainer then goes on to `/trainer/athletes` (prose; inferred through `check-today` → `trainer-athletes`).
- Happy path end: athlete home (athlete with no trainer: probably `/week` empty, inferred) or trainer Atletas.
- Errors: `admin-invites.form-error`: a duplicate pending, not-expired invite with the same email and role, or a user that already has the email.
- Could not tell from the map:
  - The flow skips `admin-invite-message`, although it is the only way the link leaves the app.
  - An athlete from an admin invite has no trainer and no programs. Where do they land: `/week` "Aún no tenés entrenamientos"? The map implies it but does not show it.
  - Can a new trainer from an invite see anything before their gym exists? "The gym of a new trainer is made later, the first time a trainer page or action needs it" (`nodes/accept-invite.yaml`). Which pages trigger it, and can that creation fail?
  - The admin can pick only Atleta or Trainer. How is a new admin made? Only by "Save a user" with a role change (`nodes/admin-update-user.yaml`), inferred.
- Confidence: medium.

### 3.6 Add a coach to an account (`flows/join-with-an-account.yaml`)
- Who: a person with an athlete or admin account, signed out, who opens a trainer invite link.
- Entry: the trainer's link `/invite/:token`.
- Steps:
  1. `invite.existing-account` ("Confirmá tu cuenta"): Contraseña only, then "Confirmar y vincular".
  2. `accept-invite` [server]: password check, link to the trainer, sign in, [redirect] to `/`.
  3. `athlete-today` (an admin also lands here).
- Happy path end: athlete home.
- Errors: `invite.form-error`: signed in ("Ya tenés una sesión iniciada…"), a wrong password, the account is a trainer, the invite is an admin invite to an existing email, or the trainer is full. The page does not check the session, so a signed-in person sees the form and fails only at submit (`nodes/check-invite.yaml`).
- Could not tell from the map:
  - Why does the "existing account" path need sign-out when the in-app path (`accept-pending-trainer-invite`) needs nothing? The map states it, but not whether that is intended.
  - Does a wrong password here count toward the login rate limit?
  - For a trainer account, does the page show the password form and fail at submit? `nodes/invite.yaml` says yes, "before it checks the password". So which message shows?
  - Does an admin who accepts become a member of the trainer's gym and appear in the trainer's roster? (`admin-link-trainer-athlete` allows admins as athletes, so likely yes; inferred.)
- Confidence: low to medium. Many session edge cases sit in prose, and arcs do not separate them.

### 3.7 Accept a coach invite in the app (`flows/accept-a-coach-invite.yaml`)
- Who: a signed-in athlete (or admin) whose email has an open trainer invite.
- Entry: Perfil, then "Mis entrenadores" (`/me/coaches`).
- Steps:
  1. `athlete-profile`, then the row "Mis entrenadores".
  2. `athlete-coaches`: pending invite cards on top, then "Aceptar y vincular" (cta).
  3. `accept-pending-trainer-invite` [server]: no password, no confirm; the page reloads [in place]; the coach moves to "Vinculados".
- Happy path end: `/me/coaches` with the new coach.
- Errors: `athlete-coaches.invite-error` (another email, not pending, expired, coach full).
- Could not tell from the map:
  - Is there a "decline" button? None is mapped.
  - Does a pending invite show anywhere else (badge, Hoy)? `features/invite-onboarding.yaml` says no notifications, so no.
  - After linking, does the athlete go to Hoy automatically? No: they stay in place.
- Confidence: high.

### 3.8 Leave a coach (`flows/leave-a-coach.yaml`)
- Who: athlete (or admin as athlete).
- Entry: Perfil, then Mis entrenadores, then a coach row (`/me/coaches/:trainerId`, door `check-coach`).
- Steps:
  1. `athlete-profile`, then `athlete-coaches`, then `athlete-coach` (read-only fee and payments).
  2. "Dejar de seguir" opens `athlete-coach.leave-confirm` [in place, a confirm dialog].
  3. "Dejar de seguir" (cta), then `leave-trainer` [server]: unlink; suspend the membership when it was the last link; [client nav] to `/me/coaches`.
- Happy path end: `/me/coaches`, with the coach gone.
- Errors: `app-error` (the root error page). `athlete-coach.not-found` for an unknown or unlinked coach.
- Could not tell from the map:
  - The personal program stays on Hoy after leaving (`nodes/leave-trainer.yaml`), and the former coach can still edit it by URL. Is that intended? The map states it as fact.
  - Can the athlete re-link later (new invite)? Does the old personal program come back, or does a new one start? Not stated. `admin-link-trainer-athlete` says "A re-link keeps the old billing start", but nothing is said about the program.
  - Does the trainer see any notice? No (inferred from no notifications); they just lose the row (side-effect arc to `trainer-athletes`).
- Confidence: high for the steps; medium for the consequences.

### 3.9 Follow a program (`flows/follow-a-program.yaml`)
- Who: athlete (or admin).
- Entry: Perfil, then "Programas" (`/me/programas`).
- Steps:
  1. `athlete-profile`, then `athlete-programs` (published programs of each gym the athlete belongs to).
  2. "Seguir", then `follow-program` [server]: the list reloads [in place]; the button becomes "Dejar de seguir".
  3. The user goes to `athlete-today` themselves (bottom nav "Entrenar"); there is no auto-redirect.
  4. "Entrenar" on a program day, then `materialize-program-session` [server]: copies the day into this calendar week; [client nav] to the new day.
  5. `athlete-day`.
- Happy path end: the copied day `/:week/:day`.
- Errors: `athlete-programs.follow-error` (the program does not exist, or the athlete is not a member); `athlete-today.pick-error` (does not follow, archived, the day is already done "Ese día ya lo hiciste", the week has 7 days).
- Could not tell from the map:
  - How is step 2 to step 4 walked? No arc goes from `athlete-programs` to `athlete-today` except the bottom-nav menu arc.
  - Which week number does a copied day get? `materialize-program-session` explains it, but the athlete-facing label ("Semana 4" while the card says "SEMANA 1/4" in `pictures/athlete-today.phone.png`) is confusing. Is the calendar week number independent of the program week? Yes, per the prose: "The template week number is not kept".
  - Can an athlete follow two programs at once? Hoy shows "a card for each followed program", so yes, inferred.
  - Is a program that was assigned by a trainer listed in Programas with "Dejar de seguir"? Not stated.
- Confidence: medium.

### 3.10 Train a day (`flows/train-a-day.yaml`)
- Who: athlete (or admin).
- Entry: bottom nav "Entrenar" (Hoy), then "Continuar" or "Entrenar"; or `/:week/:day` directly (door `check-day`).
- Steps:
  1. Optional `athlete-today`, then "Continuar" (cta) to `athlete-day`.
  2. `athlete-day`. A tap on a set or exercise runs `log-sets` [server] [optimistic]; offline, it goes to the queue (`athlete-day.outbox-pending`). Block tabs or a swipe change `?block=N` with no server call [in place].
  3. Optional: a double-tap opens `athlete-day.set-edit` (a drawer) [in place]. "Guardar" runs `log-set-completing-previous` [server]; it marks earlier open sets done with the planned values; the drawer closes and the day reloads its data.
  4. When every set is done or skipped (not all skipped), `athlete-day.session-end` ("¡Listo!") opens by itself [in place, a dialog].
  5. "Guardar" (feeling 1 to 5, RPE 6 to 10, note) or "Ahora no", then `submit-session-feedback` [server]: closes the day; the dialog does not reopen.
- Happy path end: still on the same day, with the sets editable. "The app shows no next day" (`nodes/athlete-day.yaml`).
- Errors: `athlete-day.save-error` (the server refused; the pills roll back and a banner shows); `athlete-day.set-edit-error` (the drawer stays open); `athlete-day.session-end-error` (the dialog stays open); `athlete-day.outbox-dropped` (`sync-outbox` dropped a refused change, or one older than 48 hours); `app-error` (EMOM Completar or Desmarcar failure); `athlete-day.not-found` (a bad week or day).
- Could not tell from the map:
  - The auto-open of "¡Listo!" is in the prose and in arcs from `log-set*`/`skip-set*` to `athlete-day.session-end`. But "opens only after the queue sends the changes" offline: what if the queue never flushes?
  - What does "Ahora no" store? "sends no values, but it also closes the day". Is the end time saved? Yes ("It saves the time that the day ended"), but is the day then shown as done everywhere?
  - The "Descanso" rest timer (`athlete-day.rest-timer`) has no inbound arc. It "starts on the phone after a done set". Does it block anything?
  - Can a closed day be reopened for feedback? No: the dialog "does not open again for this day".
  - "A day with all sets skipped counts as done with no close": done for which counters (Hoy, the program, the Panel)?
- Confidence: medium. The optimistic and offline semantics are well described, but they are prose, not structure.

### 3.11 Skip a day or a week (`flows/skip-a-day.yaml`)
- Who: athlete (or admin).
- Entry: on `athlete-day`, the "Día" button opens the day picker (also `?picker=open`, per `nodes/check-day.yaml`).
- Steps:
  1. `athlete-day`, then "Día", then `athlete-day.day-picker` [in place, a drawer].
  2. A hold on a day opens `athlete-day.skip-day` ("¿Saltar Día?", a dialog): Motivo (a list of 5) and a note, then "Saltar Día".
  3. `skip-session` [server, not optimistic, not queued]: the picker stays open and reloads; the day page behind it reloads.
  4. Optional: a hold on a week opens `athlete-day.skip-week`, then `skip-week` [server] (no reason).
  - Recover: a hold on a skipped day or week opens `unskip-day`/`unskip-week`, then "Recuperar" calls the same actions.
- Happy path end: the day picker, still open, showing the skipped state.
- Errors: `athlete-day.skip-error` (the picker shows an error).
- Could not tell from the map:
  - How does a skipped day look in the picker? There is no picture of the picker state.
  - Is the reason required? "The form asks for a reason, but the server does not". Is the button disabled with no reason?
  - A hold works on "past, current or future" weeks: can an athlete skip a future week the trainer has not finished?
  - Recover clears the reason. Does it also clear the coach alert?
- Confidence: medium.

### 3.12 Skip a program day (`flows/skip-a-program-day.yaml`)
- Who: athlete (or admin) with a followed program.
- Entry: Hoy, then "Saltear" on a program day row.
- Steps:
  1. `athlete-today`, then "Saltear", then `athlete-today.skip-day` ("¿Saltar Día?", a dialog): Motivo and a note.
  2. "Saltar Día", then `materialize-program-session` [server]: adds the day with all sets skipped; Hoy reloads [in place].
- Happy path end: Hoy, with the day shown as used. The coach Panel shows "Salteó el día".
- Errors: `athlete-today.pick-error`.
- Could not tell from the map:
  - `materialize-program-session` has one success arc, to `athlete-day` (the "Entrenar" outcome). No arc models the "Saltar" outcome (stay on Hoy). The flow ends on an action, with no end screen.
  - How to undo: "the athlete opens the copy and uses Recuperar in the day picker. The program day stays used". How does the athlete find the copy? Through `/week` (inferred).
  - Can an athlete skip a day before training earlier days ("any open day, in any order")? Yes, inferred.
- Confidence: medium.

### 3.13 Change an exercise (`flows/change-an-exercise.yaml`)
- Who: athlete (or admin).
- Entry: `athlete-day`, then the "…" menu of an exercise.
- Steps:
  1. `athlete-day`, then "Hice otro ejercicio…", then `athlete-day.substitute` ("¿Qué hiciste en su lugar?", a list).
  2. Pick an exercise, then `substitute-exercise` [server, not optimistic]: the day reloads its data; the card shows "en vez de <planned>".
  3. Back: "Volver al prescrito" calls the same action.
- Happy path end: the same day, with the card renamed. The coach's week editor shows "Hizo: <exercise>" (side-effect to `trainer-athlete-week`).
- Errors: `athlete-day.save-error` (the exercise is not in the allowed libraries).
- Could not tell from the map:
  - Is the "…" menu a sheet or a popover? The arc "Hice otro ejercicio…" leaves `athlete-day` directly, so the menu itself is not a mapped state.
  - Does the substitute list have a search? (`searchExercisesForAthlete.ts` is named in `entry`, so likely yes; inferred from a file name.)
  - Does a substitution change the load or PR stats?
- Confidence: medium.

### 3.14 See progress (`flows/see-progress.yaml`)
- Who: athlete (or admin).
- Entry: bottom nav "Progreso" (`/stats`).
- Steps:
  1. `athlete-stats` (Resumen tab by default, inferred).
  2. Optional "Cuerpo", then `athlete-stats.body`. Each tab is a link; the server re-renders the page with `?tab=`.
  3. "Calendario", then `athlete-stats.calendar` (`?month=`).
  4. A day, then `athlete-stats.day-detail` (a card on the page, `?day=`).
- Happy path end: the day detail card; "Cerrar" goes back to the calendar.
- Errors: none mapped.
- Could not tell from the map:
  - Can a day detail open the actual day (`/:week/:day`)? No arc shows it.
  - What does `?range=week|month` toggle, and where is the toggle? It is not an arc.
  - With no data, what does each tab show? Only "Ir a entrenar" is mentioned.
- Confidence: high.

### 3.15 Build a program (`flows/build-a-program.yaml`)
- Who: trainer.
- Entry: Programas, then "Nuevo" (`/trainer/programs/new`).
- Steps:
  1. `trainer-programs`, then "Nuevo" (cta), then `trainer-program-new`: Nombre, "¿Cómo lo vas a usar?" (Mesociclo/Continuo), Duración, Notas, then "Crear y armar semanas".
  2. `create-program` [server]: [client nav] to `/trainer/programs/:id` ("Then the client opens the program page").
  3. `trainer-program.no-weeks` ("Armá la primera semana").
  4. "Crear semana" (a number of days, or copy a source week of an athlete), then `create-program-week` or `copy-program-week` [server], then [client nav] to the template week editor.
  5. `trainer-program-week`: set values, notes and rest autosave (0.8 s debounce, [optimistic]). Other controls save [server] and reload the page.
  6. Optional `add-exercise-to-block` [server, reload].
  7. (Not in the steps) "Editar", then `update-program` to publish.
- Happy path end: the template week editor. The program is not published.
- Errors: `trainer-program-new.form-error`; `trainer-program.new-week-error`; `trainer-program-week.save-error` (autosave retry 2 s, 5 s, then stop); `trainer-error` for the immediate controls (the page is replaced, with no reason).
- Could not tell from the map:
  - `create-program` arcs to `trainer-program`, not to `trainer-program.no-weeks`; the state is chosen by data, and no arc says so.
  - Mesocycle length is never enforced. Is that intended?
  - Is "Crear y armar semanas" a hint that it goes straight to week 1? No: it lands on the program page.
  - Can a trainer reorder or rename weeks? No action exists, so presumably no.
- Confidence: medium.

### 3.16 Program a week (personal program) (`flows/program-a-week.yaml`)
- Who: trainer.
- Entry: Atletas, then a row (lands on the Panel), then the "Programa" tab (`/trainer/athletes/:id`).
- Steps:
  1. `trainer-athletes`, then the row "Atleta", then `trainer-athlete-dashboard`.
  2. Tab "Programa" (`control: plain`), then `trainer-athlete` (door `open-athlete-program`: `unlinked` or `first-week` state by data).
  3. "Nueva semana" (cta), then `trainer-athlete.new-week` (a window).
  4. "Crear semana", then `create-program-week` or `copy-program-week` [server]: [client nav] to the *template* editor `trainer-program-week`.
  5. `add-exercise-to-block` and the other edits.
- Happy path end: the template week editor of the athlete's personal program. The athlete gets the day when they pick it on Hoy.
- Errors: `trainer-athlete.new-week-error`, `trainer-error`, `trainer-program-week.save-error`.
- Could not tell from the map:
  - The two editors: a week header opens the template editor "while the athlete calendar has fewer days than the template", else the athlete editor (`nodes/trainer-athlete.yaml`). The arcs `Sem`→`trainer-athlete-week` and `Sem`→`trainer-program-week` carry no condition.
  - Template edits after the athlete picked a day do not reach the copy. The athlete-week banner says they do ("un cambio en la plantilla se copia acá"), and `nodes/trainer-athlete-week.yaml` says "no code copies a template change into a copy". So the UI text is wrong. Which is intended?
  - Is week N+1 visible to the athlete before the current week ends? Picking copies "into the calendar week of today", so the athlete can pick future-template days now (inferred).
  - What is "Copia de" when both arcs exist (to `trainer-program-week` and to `trainer-program`)?
- Confidence: medium.

### 3.17 Edit an athlete week (`flows/edit-an-athlete-week.yaml`)
- Who: trainer.
- Entry: Atletas, then an athlete; an alert row on Panel, or a week header on Programa.
- Steps:
  1. `trainer-athletes`, then `trainer-athlete-dashboard`.
  2. Optional `trainer-athlete`.
  3. An alert row "Atención" or "Abrir sesión", then `trainer-athlete-week` (door `open-athlete-week`).
  4. Sumar/Restar or the set drawer "Listo", then `update-sets` [server, debounced autosave, optimistic].
- Happy path end: the same editor, status "Guardado".
- Errors: `trainer-athlete-week.save-error`; `trainer-error` (immediate controls); `trainer-not-found` (a bad week, unlinked, empty).
- Could not tell from the map:
  - Does an alert row deep-link to the right day or block, or only to the week?
  - The editor does not show what the athlete logged (reps and weight); only the RPE shows. Where does a trainer see logged reps and weight? Only as "load" in the Panel comparison.
  - Editing a past week: allowed? Nothing says no.
  - `delete-week` deletes the logged sets too: is there a confirm beyond "Confirmar eliminar"?
- Confidence: medium.

### 3.18 Reply to an athlete note (`flows/reply-to-a-note.yaml`)
- Who: trainer.
- Entry: Atletas, then an athlete (the Panel opens).
- Steps:
  1. `trainer-athletes`, then `trainer-athlete-dashboard`.
  2. "Responder" (only on a row with an unanswered set note), then `trainer-athlete-dashboard.reply` (an inline form under the row).
  3. "Enviar", then `update-set-coach-notes` [server]: the form closes; the row shows "Respondido" [in place].
- Happy path end: the Panel. The athlete sees the reply on the set and in Progreso (side-effects to `athlete-day`, `athlete-stats`).
- Errors: `trainer-athlete-dashboard.reply-error`.
- Could not tell from the map:
  - The reply cannot be edited, and a reply does not dismiss the alert. Is that intended?
  - Day notes and feedback notes have no reply. Why only set notes?
  - Is there a length limit?
- Confidence: high.

### 3.19 Assign a program (`flows/assign-a-program.yaml`)
- Who: trainer.
- Entry: Programas, then a program.
- Steps:
  1. `trainer-programs`, then `trainer-program` (door `open-trainer-program`; a personal program redirects to the athlete page).
  2. "Asignar a un atleta" (only when the program has weeks), then `trainer-program.enroll` (a window): Atleta.
  3. "Asignar", then `assign-program-to-athlete` [server]: enrolls from this Monday; the window closes; the list shows the athlete [in place].
- Happy path end: the program page with the athlete row ("Abrir calendario" until the first copy).
- Errors: `trainer-program.enroll-error` (already has it, not linked).
- Could not tell from the map:
  - The server does not check publish or weeks. So can an unpublished program be assigned? Yes. Does the athlete then see it in Programas? Probably not (only published programs are listed), so they cannot unfollow it (inferred).
  - "from the Monday of the current week": does that date have any visible effect? Nothing is copied until the athlete picks a day.
  - Is the athlete notified? No.
- Confidence: high.

### 3.20 Add an exercise (trainer library) (`flows/add-an-exercise.yaml`)
- Who: trainer.
- Entry: Biblioteca, then "Nuevo".
- Steps:
  1. `trainer-exercises`, then "Nuevo" (cta), then `trainer-exercises.new-exercise` (an editor window).
  2. "Crear", then `create-exercise` [server]: the window closes; the list refreshes [in place].
- Happy path end: Biblioteca with the new exercise.
- Errors: `trainer-error`. The page is replaced and the typed form is lost, also for a duplicate name (`nodes/create-exercise.yaml`).
- Could not tell from the map:
  - Is there any browser-side validation before the server call (the name is required)?
  - Video: what URL formats are valid?
- Confidence: high.

### 3.21 Record a payment (`flows/record-a-payment.yaml`)
- Who: trainer (the same component for admin).
- Entry: Pagos, then an athlete row.
- Steps:
  1. `trainer-payments`, then the row "Atleta", then `trainer-payment` (door `open-trainer-payment`).
  2. "Agregar pago" (cta), then `trainer-payment.add-payment` (a window): Mes, Monto, Fecha, Notas.
  3. "Guardar pago": browser check, then `add-payment` [server]: the window closes; the list and status refresh [in place].
- Happy path end: the athlete billing page. The athlete's coach page and overdue banner update (side-effects).
- Errors: `trainer-payment.form-error` (from the browser check or the server: not in the gym, a month before the start).
- Could not tell from the map:
  - A second payment for the same month silently overwrites. Is a warning planned?
  - What does "paid" mean when the amount is less than the fee? "whatever the amount", so paid.
  - The status thresholds are given ("Vence pronto", "Pendiente" 5 days, "Vencido"), but in which timezone?
- Confidence: high.

### 3.22 Edit the payments of a pair (admin) (`flows/edit-pair-payments.yaml`)
- Who: admin.
- Entry: open a user, then "Pagos" on a linked row (`/admin/payments/:trainerId/:athleteId`, door `check-admin-pair`).
- Steps:
  1. `admin-user`, then "Pagos", then `admin-pair-payments`.
  2. Optional "Editar", then `edit-billing` [in place]: "Guardar", then `set-membership-billing` [server].
  3. "Agregar pago", then `add-payment` window, then `add-payment` [server] [in place].
- Happy path end: the same page, refreshed. "Volver" always goes to the trainer's user page, even when the admin came from the athlete ("always goes to the page of the trainer").
- Errors: `admin-pair-payments.form-error`; `admin-not-found` (no user, or no active membership); delete failure goes to `admin-error`.
- Could not tell from the map:
  - The admin cannot set the *gym* fee here (no `set-gym-billing` arc). Is that intended?
  - Volver goes to the trainer even when the admin came from the athlete page. The prose says so; the arc just says `admin-user`.
- Confidence: high.

### 3.23 Link a trainer and an athlete (`flows/link-a-trainer-and-athlete.yaml`)
- Who: admin.
- Entry: Trainers, then a trainer (or an athlete page).
- Steps:
  1. `admin-trainers`, then a row, then `admin-user`.
  2. "Vincular" on a person in the "not linked" list, then `admin-link-trainer-athlete` [server]: makes a gym if missing, a membership, a coach link and a personal program; the person moves to the linked list [in place].
  3. Optional "Pagos", then `admin-pair-payments`.
- Happy path end: the user page with the new link.
- Errors: `admin-user.link-error` (not a trainer, or the athlete is a trainer).
- Could not tell from the map:
  - The list has no search. How does it scale?
  - It bypasses the 3-slot limit ("4 / 3"). Is that intended? It is stated as fact.
  - Is there a confirm? No.
- Confidence: high.

### 3.24 Manage a user (`flows/manage-a-user.yaml`)
- Who: admin.
- Entry: Atletas or Trainers in the menu, or a count on Inicio.
- Steps:
  1. Optional `admin-home`, then `admin-athletes` (`?search=`, a plain GET form [redirect-like full reload]).
  2. A row, then `admin-user`.
  3. "Guardar" (Nombre, Email, Rol), then `admin-update-user` [server]: "Guardado." and the data reloads [in place].
  4. `admin-user.saved`.
- Happy path end: the same user page.
- Errors: `admin-user.form-error` (duplicate email; role change for yourself, for the last admin, or for a user with links).
- Could not tell from the map:
  - An email change does not end the user's sessions. Is that a known risk?
  - Changing an athlete to a trainer after unlinking: what happens to their sessions, payments and personal program?
  - Is there a delete or deactivate for a user? None is mapped. So there is no way to remove an account (inferred).
- Confidence: high.

### 3.25 See the app as a user (`flows/impersonate-a-user.yaml`)
- Who: admin.
- Entry: open a user that is not you, then "Ver como este usuario".
- Steps:
  1. `admin-athletes`, then `admin-user`.
  2. "Ver como este usuario", then `start-impersonate` [server]: the session becomes the user; [redirect] to the role home.
  3. `athlete-today` (or `trainer-athletes`/`admin-home`): a red "Viendo como …" banner with "Salir".
  4. "Salir", then `stop-impersonate` [server]: restores the admin and [redirect] to `/admin`.
  5. `admin-home`.
- Happy path end: `/admin`.
- Errors: `admin-user.form-error` (yourself, already impersonating).
- Could not tell from the map:
  - `stop-impersonate` has an inbound arc only from `athlete-today`. The prose says the banner is on every page. When impersonating a trainer, no arc lets you leave, so the trainer branch is not walkable in the graph.
  - Writes made while impersonating are saved "as the user". Is there any audit beyond a server log line?
  - Can an admin impersonate another admin and then impersonate again? "fails … when you already see the app as a user", so no.
  - Log-out while impersonating ends both sessions. Is there a warning? No.
- Confidence: low to medium.

### 3.26 Add a global exercise (`flows/manage-exercises.yaml`)
- Who: admin.
- Entry: Ejercicios in the menu, or "Nuevo ejercicio global" on Inicio (a navigation to `/admin/exercises`, not a modal).
- Steps:
  1. Optional `admin-home`, then `admin-exercises`.
  2. "+ Nuevo", then `admin-exercises.create` (a form above the list) [in place].
  3. "Crear" (disabled while the name is empty), then `admin-create-global-exercise` [server]: the form closes; the list reloads [in place].
- Happy path end: Ejercicios with the new row.
- Errors: `admin-exercises.error` (empty name, duplicate global name, bad video URL).
- Could not tell from the map:
  - Does "Nuevo ejercicio global" on Inicio open the form directly, or just the list? The arc goes to `admin-exercises`, not `.create`.
- Confidence: high.

### 3.27 Edit or delete a global exercise (`flows/edit-a-global-exercise.yaml`)
- Who: admin.
- Entry: Ejercicios.
- Steps:
  1. `admin-exercises`, then "Editar", then `.edit` (the row becomes a form) [in place].
  2. "Guardar", then `admin-update-exercise` [server] [in place].
  3. Optional "Eliminar", then `.confirm-delete` (the row shows Confirmar/No), then `admin-delete-exercise` [server] [in place].
- Happy path end: Ejercicios.
- Errors: `admin-exercises.error` (in use, copied by a trainer, missing).
- Could not tell from the map:
  - Update does not check for duplicate names, but create does. Is that intended?
  - The server accepts trainer-owned ids. Is that a security gap or intended?
- Confidence: high.

### 3.28 Renew an invite (`flows/renew-an-invite.yaml`)
- Who: admin.
- Entry: Invitaciones, the "Pendientes" filter, a row with "· vencida".
- Steps: `admin-invites`, then "Renovar", then `admin-extend-invite` [server]: 7 more days, the same token; the row refreshes [in place] and shows "Copiar link".
- Happy path end: Invitaciones.
- Errors: `admin-invites.form-error`.
- Could not tell from the map:
  - The status filter ("Pendientes") is not mapped as a state or arc (filtering happens in the browser only).
  - It ignores trainer slots ("4 / 3"). Is that intended?
- Confidence: high.

### 3.29 Revoke an invite (admin) (`flows/revoke-an-invite.yaml`)
- Who: admin.
- Entry: Invitaciones.
- Steps: `admin-invites`, then "Revocar" (no confirm), then `admin-revoke-invite` [server]: the row refreshes [in place].
- Happy path end: Invitaciones. The link then shows `invite.revoked`.
- Errors: `admin-error` (the whole admin error page, not the banner).
- Could not tell from the map:
  - Why does revoke fail to the full error page while create or renew fail to the banner? Stated, not explained.
- Confidence: high.

### Reconstructed flows (from nodes and arcs, not in `flows/`)

#### R1. Publish or unpublish a program (reconstructed)
- Who: trainer.
- Entry: `trainer-program`, then "Editar".
- Steps: `trainer-program.edit` (a window: Nombre, Notas, "Publicado para los atletas del gym", "Se repite al terminar"), then "Guardar", then `update-program` [server]: the window closes; the page refreshes [in place]. Side effect: `athlete-programs` lists it, or stops listing it.
- Happy path end: the program page.
- Errors: `trainer-program.edit-error`.
- Could not tell: is publishing blocked for a program with no weeks? An unpublish leaves followers stuck (they cannot unfollow; `nodes/update-program.yaml`). Is that intended?
- Confidence: high.

#### R2. Archive a program (reconstructed)
- Who: trainer. Entry: `trainer-program`, then "Archivar", then `trainer-program.archive` (a confirm).
- Steps: "Archivar", then `archive-program` [server], then [client nav] to `/trainer/programs`.
- Errors: `trainer-program.archive-error`.
- Could not tell: "enrollments stay active", but `materialize-program-session` fails for an archived program. So does Hoy still show the card with dead "Entrenar" buttons? Is there an unarchive? None is mapped.
- Confidence: medium.

#### R3. Remove an athlete from a program (reconstructed)
- Who: trainer. Entry: `trainer-program`, then "Quitar" on an active enrollment (no confirm).
- Steps: `cancel-enrollment` [server]: deletes the copied days the athlete did not start; the list refreshes [in place].
- Errors: `trainer-error`.
- Could not tell: does this work on the personal program (it is not listed in Programas)? What does "did not start" mean: no set logged, or never opened?
- Confidence: medium.

#### R4. Stop following a program (athlete) (reconstructed)
- Who: athlete or admin. Entry: `athlete-programs`, then "Dejar de seguir" (no confirm).
- Steps: `unfollow-program` [server]: the list reloads [in place]; the button becomes "Seguir". The days already copied stay.
- Errors: `athlete-programs.follow-error`.
- Could not tell: does a trainer-assigned program show here with "Dejar de seguir"? (`follow-program` only says "published program".)
- Confidence: medium.

#### R5. Copy, delete or redate a week (reconstructed)
- Who: trainer.
- Copy: in `trainer-program.new-week`/`no-weeks` or `trainer-athlete.new-week`/`first-week`, "Crear semana" with Semana fuente and Atleta, then `copy-program-week` [server], then [client nav] to `trainer-program-week`.
- Delete a template week: `trainer-program-week`, then "Más opciones", then "Eliminar semana", then "Confirmar eliminar", then `delete-program-week` [server], then [client nav] to the next or previous week, or to the program (or the athlete page for a personal program).
- Delete an athlete week: `trainer-athlete-week`, then the same menu path, then `delete-week` [server]: also deletes the logged sets; [client nav] to the next or previous week, or the athlete.
- Change the start date: `trainer-athlete-week`, then the pencil (only on the last week), then `edit-week-start` (a date window, snaps to Monday), then `update-week-start-date` [server] [in place].
- Errors: `trainer-program.new-week-error`, `trainer-athlete.new-week-error`, `trainer-error`.
- Could not tell: the two-step "Confirmar eliminar" is the only guard for destroying logged athlete data. Is there an undo? None. Why only the last week can be redated is not explained.
- Confidence: medium.

#### R6. Edit the blocks and exercises of a week (reconstructed)
- Who: trainer. Entry: `trainer-athlete-week` or `trainer-program-week` (the same editor).
- Steps (each [server] then a page reload, with failure going to `trainer-error`): `create-block-on-day` (warm-up, main block, cool-down), `delete-block` (a confirm window; letters re-shift), `set-block-type` (Reps or EMOM; an EMOM confirm when a series is more than 1; minutes 5 to 90 in steps of 5), `update-exercise-series-count` (refuses EMOM), `update-exercise-per-side` (c/l), `reorder-exercise` (up or down from the exercise menu), `remove-exercise-from-block` (menu, then "Confirmar eliminar"), `replace-exercise` (menu "Reemplazar ejercicio", then the picker), `add-exercise-to-block` (the "Agregar" line, an exact match or the first match; a global exercise goes in uncopied). In the picker: `copy-global-exercise` then add or replace; "Crear", then `picker-type` (Peso, Corporal, Tiempo), then `create-exercise`, then add or replace.
- Autosaved ([optimistic], 0.8 s debounce, retry 2 s and 5 s, failure goes to `.save-error`): `update-sets`, `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-block-rest`, `update-exercise-rest`.
- Could not tell: `update-exercise-rest` and `update-exercise-per-side` are reached both from a direct button and from the exercise menu. Same behavior? `update-exercise-rest` is autosaved, but its menu arc "Descanso propio" suggests a dialog. Which is it? The status of an immediate control while the reload runs is not described.
- Confidence: medium.

#### R7. Edit the athlete profile (reconstructed)
- Who: trainer. Entry: `trainer-athlete`, then "Editar", then `edit-profile` (a window: session length 60 or 75, injuries, notes).
- Steps: "Guardar", then `update-athlete-profile` [server]: the window closes; the card updates [in place]. It shows as a hint in the week editor.
- Errors: `trainer-athlete.profile-error` ("Ese atleta no es tuyo").
- Could not tell: is this profile visible to the athlete? Not stated (the athlete Perfil shows only the name, email and role).
- Confidence: high.

#### R8. Handle alerts (reconstructed)
- Who: trainer. Entry: `trainer-athlete-dashboard`.
- Steps: "Marcar como visto", then `dismiss-alert` [server]: the row moves to "Vistos" [in place]; "Restaurar alerta", then `restore-alert` [server] [in place]. Both have no arcs, so per SCHEMA.md line 166 the person stays on the screen.
- Errors: none shown. "When it fails, nothing changes and no message shows".
- Could not tell: is the "Vistos" list a collapsible section, a tab or a separate filter? Are alerts per trainer (two trainers of one athlete each dismiss separately)? "for this trainer", so yes.
- Confidence: medium.

#### R9. Set the gym fee and export payments (reconstructed)
- Who: trainer. Entry: `trainer-payments`.
- Steps: Cuota mensual and Moneda (ARS/USD), then "Guardar", then `set-gym-billing` [server]: "Guardado"; the list refreshes [in place]. "Exportar CSV", then `export-payments-csv` (a GET route `/trainer/payments/export`, a file download; the page stays).
- Errors: `trainer-payments.fee-error` ("Monto inválido" from the browser; permission errors from the server). Export: 401 for a non-trainer.
- Could not tell: with no athletes, the fee form is hidden ("Sin membresías"), so a new trainer cannot pre-set a fee. Does the CSV include all gyms or one? "all payments of the gyms where the trainer is an active owner or coach".
- Confidence: high.

#### R10. Delete a payment (reconstructed)
- Who: trainer or admin. Entry: `trainer-payment` or `admin-pair-payments`, then "Opciones del pago", then "Eliminar", then "Confirmar eliminar".
- Steps: `delete-payment` [server]: the list refreshes [in place].
- Errors: `trainer-error` or `admin-error` (the page is replaced; no reason).
- Could not tell: does the deletion make the month unpaid again and recompute the overdue banner? (A side-effect arc to `athlete-coach` suggests yes.)
- Confidence: high.

#### R11. Edit trainer exercises in bulk (reconstructed)
- Who: trainer. Entry: `trainer-exercises`.
- Steps: a row or "Editar", then `edit-exercise` (a window), then "Guardar", then `update-exercise` [server] [in place]. "Seleccionar", then `selecting` (row clicks select), then Peso, Corporal or Tiempo, then `bulk-update-exercise-type` [server]: the selection clears [in place].
- Errors: `trainer-error`.
- Could not tell: there is no delete. Can a trainer edit a global exercise that was used uncopied in a week? Probably not (`update-exercise` requires the owner).
- Confidence: high.

#### R12. Trainer revokes an own invite (reconstructed)
- Who: trainer. Entry: `trainer-invites`, then "Revocar" (no confirm).
- Steps: `revoke-trainer-invite` [server]: frees the slot; the list refreshes [in place].
- Errors: `trainer-error`.
- Confidence: high.

#### R13. Admin unlinks a pair (reconstructed)
- Who: admin. Entry: `admin-user`, then "Quitar" on a linked row (no confirm).
- Steps: `admin-unlink-trainer-athlete` [server]: suspends the membership when it was the last link; the person moves to the "to link" list [in place].
- Errors: `admin-error`.
- Could not tell: unlike `leave-trainer`, it does not say what happens to the personal program and Hoy. Is it the same (`src/lib/gym/unlinkPair.ts` is named only in `leave-trainer`)?
- Confidence: medium.

#### R14. Skip or unskip a set or exercise by long press (reconstructed)
- Who: athlete or admin. Entry: `athlete-day`.
- Steps: hold on a set, then `skip-set`; hold on an exercise, then `skip-sets`. Both [server] [optimistic] [queued offline]; they may open `session-end`.
- Errors: `athlete-day.save-error`.
- Confidence: high.

#### R15. Offline sync (reconstructed)
- Who: athlete or admin (system).
- Entry: a clock door (`nodes/sync-outbox.yaml`: page open, back online, tab visible, every 30 s while changes wait).
- Steps: `sync-outbox` (in the browser) re-sends the queued set changes in order; when one succeeds, the page reloads its data.
- Errors: `athlete-day.outbox-dropped` (refused, or older than 48 hours; red banner).
- Could not tell: the banners show only on `athlete-day`. If the athlete is on Hoy when a change is dropped, do they ever learn of it? A queue limit of 200: what happens at 201?
- Confidence: medium.

#### R16. Open the admin design system or the component previews (reconstructed, internal)
- Who: an admin (`/admin/design`), or any signed-in person (`/preview`).
- Steps: type the URL, then `admin-design` or `preview`, then rows to the four preview screens; "Volver" goes back.
- Errors: none mapped. The preview week editor and dashboard call real actions with fake ids, and those calls fail.
- Confidence: high.

## 4. Screens, actions and states not in any flow

68 nodes are not a step of any flow (computed). Most are covered by my reconstructed flows above. By group:

**Screens**
- `admin-admins`: the admin list, reachable only from the Inicio tile and from Volver on an admin's user page. It is for managing admins.
- `admin-design`: the design-system reference. It has no inbound arc at all (typed URL only).
- `trainer-athlete-stats`: the trainer's Progreso tab for one athlete. It is reachable from the Panel and Programa tabs. It has a known bug: "Ir a entrenar" goes to `/`, which bounces the trainer to Atletas.
- `preview`, `preview-dashboard`, `preview-session-end-modal`, `preview-timer`, `preview-week-editor`: developer previews.
- Error screens: `admin-error`, `admin-not-found`, `app-error` (root; reports to Sentry), `trainer-error`, `trainer-not-found`. `admin-error` "does not report to Sentry"; the map is silent about whether `trainer-error` reports.

**Door checks (kind `action`, used as `door.action`; 18 nodes)**
- `check-admin`, `check-admin-pair`, `check-admin-user`, `check-athlete`, `check-coach`, `check-coaches-athlete`, `check-day`, `check-invite`, `check-session`, `check-signed-out`, `check-today`, `check-trainer`, `check-week`, `open-athlete-program`, `open-athlete-week`, `open-program-week`, `open-trainer-payment`, `open-trainer-program`. These are the guards and loaders of each URL. Two naming schemes (`check-*` vs `open-*`) do the same job.

**Message**
- `admin-invite-message`: the clipboard copy of the admin invite link. It is the only bridge from `admin-invites` to `invite`, but `flows/invite-a-user.yaml` skips it.

**Actions** (see the reconstructed flows R1–R15): `archive-program`, `cancel-enrollment`, `update-program`, `unfollow-program`, `copy-program-week`, `delete-program-week`, `delete-week`, `update-week-start-date`, `create-block-on-day`, `delete-block`, `set-block-type`, `update-exercise-series-count`, `update-exercise-per-side`, `reorder-exercise`, `remove-exercise-from-block`, `replace-exercise`, `copy-global-exercise`, `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-block-rest`, `update-exercise-rest`, `update-athlete-profile`, `dismiss-alert`, `restore-alert`, `set-gym-billing`, `export-payments-csv`, `delete-payment`, `update-exercise`, `bulk-update-exercise-type`, `revoke-trainer-invite`, `admin-unlink-trainer-athlete`, `log-set`, `skip-set`, `skip-sets`, `sync-outbox`.

**States that no arc reaches (19; data-driven, shown by condition only)**
- Empty lists: `admin-admins.empty` (it "cannot show"), `admin-athletes.empty`, `admin-exercises.empty`, `admin-home.empty`, `admin-invites.empty`, `admin-pair-payments.empty`, `admin-trainers.empty`, `athlete-coaches.no-coaches`, `athlete-programs.no-programs`, `trainer-athletes.empty`, `trainer-exercises.empty`, `trainer-invites.empty`, `trainer-payment.empty`, `trainer-payments.empty`, `trainer-programs.empty`, `trainer-athlete-stats.no-records`.
- Data-chosen variants: `trainer-program.no-weeks` (a flow step, but no arc), `athlete-today.program-complete`, `athlete-day.rest-timer` (auto-starts after a done set).

**Concepts in prose with no node**
- The "Vistos" alert list, the athlete-week `?week=N` arrows, the trainer-athletes search, the trainer-exercises filters, the trainer-athlete `← Sem`/`Sem →` pager, the admin-invites status, role filters and search, the athlete-day exercise "…" menu, the impersonation banner (on every page), the overdue payment banner (it shows on `athlete-day`; is it on other pages too? `features/membership-payments.yaml` says "an overdue banner" with no place).

## 5. How well the map served you

### Most useful
- `nodes/*.yaml` `what:` prose: by far the richest source. It holds the redirects, the optimistic or in-place behavior, failure modes, edge cases and even known bugs (`trainer-athlete-stats`, the "Copia de" banner, `leave-trainer` consequences). Almost every "how does it behave" answer came from `what:`, not from structure.
- `door` (`address` and `action`) and the `check-*` nodes gave me the URL scheme and the cross-role redirects. That is the best structured part of the map.
- `roles:` on nodes: a clean permission lock. I needed SCHEMA.md lines 139 and 168 to learn that a missing `roles` means everyone, and that an arc's lock comes from its target.
- `states` with `arcs`: they model modals, drawers, confirms and inline forms well (`athlete-day`, `trainer-program-week`, `admin-exercises`).
- `kind: side-effect` arcs: a very good way to show cross-role effects (an athlete skip reaching the trainer Panel, a payment reaching the athlete's coach page).
- `sources/database.yaml`: the domain model in plain words (gym, coach link, personal program, enrollment, template vs calendar). Without it the program and copy model would be opaque.
- Pictures: they confirmed the nav structure (the athlete bottom bar with 3 icons, the trainer phone bottom bar with no log-out, the admin and trainer sidebars), the Spanish UI and the real data density.

### Noise or confusing
- 178 of 680 arcs (26%) are `menu: true` navigation, repeated on every screen. They dwarf the meaningful arcs when reading YAML.
- `modules/*.yaml`: code-path globs only, with no meaning for a product reader. `modules/athlete-app.yaml` has a glob workaround comment.
- `features/*.yaml` largely repeat the node `what:`. `entry:` lists are file paths I may not open; they hint at things (for example, `searchExercisesForAthlete.ts`) but I should not rely on file names.
- Zones: mixed languages ("Users", "Payments", "Exercises" vs "Invitaciones", "Pagos", "Biblioteca"), and some core screens have no zone (`athlete-today`, `trainer-athletes`, `admin-home`).
- `feature:` on infrastructure nodes looks arbitrary: `trainer-error` and `trainer-not-found` belong to `roster-digest`, `app-error` to `workout-day`, `check-session` to `component-previews`, and many `check-*` to `session-auth`.
- `control.yaml` and `people` add nothing for understanding the product.

### Contradictions or staleness
1. **Flows step into states that no arc reaches.** `flows/build-a-program.yaml` goes `create-program` → `trainer-program.no-weeks`, but `create-program` arcs to `trainer-program`. `flows/onboarding.yaml` goes `athlete-today` → `athlete-week.no-workouts`, but `check-today` arcs to `athlete-week`. The flow asserts a transition the graph does not encode.
2. **Impersonation exit.** `stop-impersonate` says the banner with "Salir" is on every page, but only `athlete-today` has an arc to it. Impersonating a trainer leaves no mapped way out.
3. **Previews permission**: three files, three claims (`surfaces/previews.yaml`, `features/component-previews.yaml` "no role check", `nodes/preview-week-editor.yaml` "not a trainer gets a refusal").
4. **Admin landing**: `nodes/check-signed-out.yaml` (a signed-in admin visiting `/login` lands on `/`, the athlete home) vs `flows/sign-in.yaml` (a fresh login sends the admin to `/admin`). These are different situations, so this is not a real contradiction, but it is confusing: an admin has two homes.
5. **Exercise creation for the admin**: `nodes/create-exercise.yaml` says "The admin global create also uses this action" and that admin failures show "in the admin banner", but the admin UI arcs go to `admin-create-global-exercise`, and `create-exercise` has no arc to `admin-exercises.error`. `update-exercise` lists `roles: [trainer, admin]`, with no admin arc to it.
6. **Overdue banner text**: the arc is named "Tenés un pago vencido" (`nodes/athlete-day.yaml`), but `pictures/athlete-day.phone.png` shows "Tenés pagos vencidos con Solange, Toni". The arc name is stale or a variant.
7. **Gym "coach" role**: payment actions grant "active owner or coach of the gym", but `sources/database.yaml` says no code makes a trainer a coach of another trainer's gym. A dead path, or a future one.
8. **Template-to-copy banner**: `nodes/trainer-athlete-week.yaml` says the UI promises "un cambio en la plantilla se copia acá" but no code does it. The map flags its own app bug. Useful, but it should be a structured "known issue".
9. **Trainer phone log-out**: `flows/sign-out.yaml` and `nodes/trainer-athletes.yaml` agree that there is none, but every trainer node has a `Cerrar sesión` menu arc with no device qualifier, so the graph says it exists everywhere.
10. **"Toni" in pictures**: the trainer Solange's roster lists an athlete "Toni" while "Toni" is also a trainer (`pictures/admin-user.desktop.png`). `sources/database.yaml` says a trainer as an athlete exists only as the seed self-link. Either there are two people named Toni, or the pictures show seed data that the prose says is impossible.
11. **Privacy**: pictures contain what look like real personal email addresses (for example on `pictures/admin-user.desktop.png`, `pictures/athlete-profile.phone.png`). It is worth replacing them with fixture data.

### How I represented things in my head, and what the map gave me
- **Server actions**: `kind: action` nodes, with `entry` paths under `.../actions/`. The map does not separate a server action, an API route (`export-payments-csv` has a `door.address`), a browser-only job (`sync-outbox`) and a page loader (`check-*`). All are `action`. I had to read prose ("It runs in the browser, not on the server"). I needed a `runs: server | browser | route` field.
- **Redirects vs in-place**: given only in prose ("a server redirect opens /", "Then the client opens…", "The list refreshes in place"). The arcs do not carry it: an arc from an action to a screen could be a server redirect, a client navigation or "stay and refresh". For in-place refresh the action often has no arc back at all, or arcs only to error states. I needed an arc attribute like `via: redirect | client-nav | refresh | none`.
- **Same-screen changes (SPA-like)**: states model modals, drawers and confirms well. But URL-param views (`?tab=`, `?block=`, `?week=`, `?search=`) are modeled inconsistently: some as states with arcs (`athlete-stats`, `admin-exercises.filtered`), some only in prose (`athlete-week` arrows, `trainer-athletes` search). Optimistic updates appear only in prose.
- **Error flows**: well covered. `error: true` states and error screens exist, and actions arc to the error state that shows the failure. The separation between "banner on the same page" and "whole page replaced by an error boundary" is clear only from prose and from the target node.
- **Per-role permissions**: `roles` on nodes is the best structured part. Missing: device or viewport availability of a control, impersonation-mode differences, and data-level scoping ("only the athletes they coach"), which lives in `check-*` prose.
- **Conditions on branches**: several screens have two arcs with the same name to different targets (`trainer-athlete` "Sem" ×2, "Día" ×2; `trainer-program-week` "Volver" ×2; `admin-user` "Volver" ×3; "Agregar" ×2; "Guardar" to the action or to form-error). No `when:` explains which applies. I had to read the prose for each.

### Zoomable diagram: what to show at each level
- **Widest zoom**: four surface islands (Sign-in, Athlete, Trainer, Admin, plus a faint Previews island). Show only the doors (main doors: `/login`, `/invite/:token`, `/`, `/trainer/athletes`, `/admin`) and the cross-surface arcs: sign-in redirects by role, invite → athlete home, admin ↔ athlete Perfil, impersonate and stop. Show side-effect arcs as one aggregated dashed arc per pair of surfaces ("athlete activity → trainer Panel", "trainer payments → athlete coach page"). Hide all 178 menu arcs and all error arcs. Hide check nodes. Show the flows as named highlighted paths that a person can toggle.
- **Middle zoom**: zones and screens, without actions as separate dots. Fold each action into its source screen's tray (as D-62 does for no-arc actions). Show screen → screen moves (rows, ctas), including action-mediated moves collapsed into one arc labeled with the action title (for example `trainer-program-new` → `trainer-program` labeled "Crear"). Replace the menu with one "global nav" badge per surface. Show error screens as a single badge per surface ("3 error pages"), with a count of arcs into them. Collapse the two week editors into one node with a "template | calendar" toggle, because they are the same component.
- **Closest zoom**: one screen with all its states (modals, drawers, confirms) as sub-nodes, its actions as dots with outcome arcs (success, error state, side effects), the `inputs`, the picture, and the door check with its redirect arcs. Show here the client-only interactions (block tabs, timers, clipboard), the optimistic and offline markers, and the conditional duplicate arcs, with their conditions.
- Combine or hide always: identical menu arcs (draw them once per surface); the `Guardar`→form-error arcs that only express browser validation (fold them into the action as "browser check"); repeated `trainer-error` arcs from about 20 editor actions (show them as one "immediate controls fail → error screen" note on the editor).

### Top 10 changes to the map
1. **Add `via:` on arcs** (`redirect`, `client-nav`, `refresh-in-place`, `reload-page`, `download`). Today it is prose only. It is the single biggest gap for "does it redirect or stay".
2. **Add `when:` on conditional or duplicate arcs and on data-chosen states** (for example `trainer-athlete` "Sem": `when: athlete calendar has fewer days than template`; `trainer-program.no-weeks`: `when: program has 0 weeks`). This also lets flows step into data states legally.
3. **Add an explicit success arc for "stay on this screen"** (or `stays: true`) on actions like `materialize-program-session` (Saltar), `skip-session`, `add-payment` and `follow-program`. Many flows end on an action with no end screen.
4. **Add `runs: server | browser | route | loader`** on action nodes, so `sync-outbox`, the clipboard message, `export-payments-csv` and the `check-*` loaders are visibly different from server mutations. Rename `open-*` to `check-*`, or the reverse, for one convention.
5. **Add `optimistic: true` and `offline: queued`** on actions. Today these are prose in `log-set*`/`skip-set*`/`update-*`.
6. **Add a viewport qualifier on arcs** (`only: phone | desktop`) for the trainer log-out, the admin header vs body buttons and the admin avatar.
7. **Model global overlays once**: the impersonation banner ("Salir" → `stop-impersonate` on every page), the overdue banner, and the global nav menu as a surface-level `chrome:` with its arcs. Do not repeat them per screen (this fixes contradiction 2 and removes 26% of arcs).
8. **Add a `known_issues:` field** (or link a decision) for the bugs that the prose mentions (`trainer-athlete-stats` "Ir a entrenar", the "Copia de" banner promise, the trainer phone with no log-out, the slot bypass "4 / 3", the unpublish trap). Today they hide in `what:` and look like specs.
9. **Fix the flows**: add the trainer and admin branches to `sign-in` and `invite-a-user`; add `admin-invite-message` to `invite-a-user`; give `skip-a-program-day` an end screen; add the reconstructed flows R1–R5 and R9–R10 (program lifecycle, week copy and delete, payments admin) to `flows/`. Make `map validate` warn when a flow step names a state that no arc from the previous step can reach.
10. **Clean the taxonomy**: one language for zone titles; give `athlete-today`, `trainer-athletes` and `admin-home` a zone; move the error, not-found and check nodes into a "platform" feature instead of `roster-digest`, `workout-day` and `component-previews`; add a `visitor` audience (or document that `roles` absent = public); resolve the three-way previews permission claim; replace real-looking emails in the pictures with fixture data.
