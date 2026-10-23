# Bloc, read from the AppMap only

Source: `.map/` (schema v5): 111 nodes (36 screens, 74 actions, 1 message), 99 states, 525 arcs (178 are `menu: true`), 12 flows, 18 features, 12 zones, 19 modules, 2 sources, 34 pictures. I counted these with a script over `nodes/*.yaml`. I did not read any code. I also read `docs/SCHEMA.md` to learn the field meanings.

**How I read arcs in this report.** I use these rules in every section. Section 5 says where they are weak.
- An arc to an `action` node = a server hit. SCHEMA.md says an action is "a server action, an API endpoint, a webhook receiver, a scheduled job". The map never says if the UI waits for the server or updates first (optimistic).
- An arc to a different `screen` id = a move to that screen's `door.address` (inferred). The map never says if this is a link, a push, or a server redirect.
- An arc to `screen.state`, or back to the same screen id = the same screen with no URL change (inferred).
- An arc that leaves an action has no `control`. SCHEMA.md: "No control: the system starts the arc". These are the outcomes. I read them as a redirect or a re-render (inferred, because the map does not say which).
- An action with no success arc: 48 actions do this. 19 have only an error arc and 29 have no arcs at all. For these I say "stays on the screen, success not modeled (inferred)".

---

## 1. The app in 5 lines

1. Bloc (`appmap.yaml`: "A workout-coaching web app. Trainers program weekly workouts, and athletes log them from their phone.") is a Spanish-language gym-coaching web app (es-AR is inferred from the voseo verb forms; the map states no locale). The trainer sidebar header reads "Coach Studio · Elite Performance" (`pictures/trainer-athletes.png`), and the map does not say if that is the app name or the gym name. The admin sidebar reads "Bloc Admin" (`pictures/admin-home.png`).
2. Trainers invite athletes, build program templates and per-athlete weeks (blocks, exercises, sets, EMOM), watch adherence and alerts, reply to athlete notes, and record membership payments by hand (`surfaces/trainer.yaml`, `nodes/trainer-*.yaml`).
3. Athletes open "Hoy", start or continue a day, log sets with tap, double tap and hold gestures (this also works offline), skip days or weeks with a reason, give end-of-day feedback, follow gym programs, and see progress (`surfaces/athlete.yaml`, `nodes/athlete-day.yaml`).
4. Admins manage users, roles, trainer–athlete links, invites, the global exercise library and pair payments. They can also "see the app as" any user (`surfaces/admin.yaml`, `nodes/start-impersonate.yaml`).
5. The main loop: trainer programs a week, athlete trains and logs it (with feedback/RPE/notes), trainer sees alerts on the panel and replies, then programs the next week. Payments run on a monthly cycle next to this loop (`flows/program-a-week.yaml`, `flows/train-a-day.yaml`, `nodes/trainer-athlete-dashboard.yaml`).

---

## 2. Users and what each can do

How I know: `appmap.yaml` `audiences` (athlete, trainer, admin), each surface's `audiences`, and above all each node's `roles`. SCHEMA.md says `roles` is "the only list of roles: doors and arcs read their lock from it". The door `action` (`check-*`) nodes tell me where a person without the role goes.

### Signed-out visitor (not an audience in `appmap.yaml`; I found it from nodes with no `roles`)
Nodes with no `roles`: `login`, `log-in`, `invite`, `accept-invite` (the signed-out ones), plus `log-out`, `stop-impersonate`, `trainer-invite-message` and the `check-*` nodes, which are not signed-out actions but have no lock either.
- Log in with email and password (`nodes/login.yaml`, `nodes/log-in.yaml`).
- Open an invite link `/invite/:token` (single use). They make an account with name and password, or, with an account already, "add the trainer with their password" (`nodes/invite.yaml`, `nodes/accept-invite.yaml`).
- Ambiguity: SCHEMA.md says "no roles: everyone has it". But `nodes/check-signed-out.yaml` sends a signed-in person away from `/login` to `athlete-today`, so `login` is not really for "everyone". Also, `invite` has no door `action`, so the map does not say what a signed-in person sees on an invite link.

### Athlete (`roles: [athlete, admin]` on every athlete node)
- Home "Hoy": continue the current day, start a day of a followed program, skip a program day with a reason (`nodes/athlete-today.yaml`, `nodes/materialize-program-session.yaml`).
- Day screen: log one set, many sets, a set with values (reps, kg, seconds, RPE, note), skip a set or all sets of an exercise, substitute an exercise or go back to the prescribed one, run a timer, skip or unskip a day or a week, send end-of-day feedback (`nodes/athlete-day.yaml`, `nodes/log-set*.yaml`, `nodes/skip-*.yaml`, `nodes/substitute-exercise.yaml`, `nodes/submit-session-feedback.yaml`).
- See the week (`nodes/athlete-week.yaml`) and progress: summary, body map, calendar, day detail (`nodes/athlete-stats.yaml`).
- Profile: coaches with payment status, accept pending coach invites, see payments to one coach, stop following a coach (`nodes/athlete-coaches.yaml`, `nodes/athlete-coach.yaml`, `nodes/accept-pending-trainer-invite.yaml`, `nodes/leave-trainer.yaml`).
- Follow or unfollow programs that the gym published (`nodes/athlete-programs.yaml`, `nodes/follow-program.yaml`, `nodes/unfollow-program.yaml`).
- Log out (`nodes/log-out.yaml`).
- The athlete cannot pay in the app (inferred from absence: no payment action has the athlete role, and there is no third-party payment node). Payments are records that the trainer or admin makes. The athlete only sees them (`nodes/athlete-coach.yaml` `what`: "sees the payments").

### Trainer (`roles: [trainer]`)
- Roster with a weekly digest (on track / attention / less progress) (`nodes/trainer-athletes.yaml`, `features/roster-digest.yaml`).
- Per athlete: Panel (alerts, mark seen or restore, reply to a note), Programa (weeks grid, edit athlete profile, add a week by empty or by copy), Progreso (completion, adherence, PRs), and the week editor (`nodes/trainer-athlete-*.yaml`, `nodes/trainer-athlete.yaml`).
- Week editing, on both athlete weeks and template weeks: sets ±, set drawer, notes on day, block and exercise, per side, series count, rest, reorder, replace, remove, add exercise (from the library, copy from global, or create inline), add warm-up, block or cool-down, delete a block, Reps/EMOM type and minutes, change the week start date, delete a week (`nodes/trainer-athlete-week.yaml`, `nodes/trainer-program-week.yaml`).
- Programs: create, edit (name, notes, published, evergreen), archive, add or copy weeks, assign to an athlete, remove an athlete (`nodes/trainer-program*.yaml`, `nodes/assign-program-to-athlete.yaml`, `nodes/cancel-enrollment.yaml`).
- Library: create and edit exercises, bulk change type. The map has no delete for trainer exercises (`nodes/trainer-exercises.yaml`).
- Payments: gym fee and currency, per-athlete custom fee, record and delete payments, export CSV (`nodes/trainer-payments.yaml`, `nodes/trainer-payment.yaml`, `nodes/export-payments-csv.yaml`).
- Invites: invite an athlete by email (slot limit), share by WhatsApp or the phone share menu, revoke (`nodes/trainer-invites.yaml`, `nodes/trainer-invite-message.yaml`).

### Admin (`roles: [admin]`, plus every athlete node)
- Home with counts and pending invites (`nodes/admin-home.yaml`).
- Users: list trainers, athletes and admins. Edit name, email and role. The role is locked for "the admin, the last admin or a user with links" (`nodes/admin-update-user.yaml`). Link or unlink a trainer and an athlete. Impersonate a user (`nodes/admin-user.yaml`).
- Invites: create (email + role, no email is sent, the admin copies the link), revoke, renew expired invites (`nodes/admin-invites.yaml`).
- Global exercises: create (unique name), edit, delete (only if unused and not copied) (`nodes/admin-*-exercise.yaml`).
- Pair payments: edit the fee, add a payment, delete a payment (`nodes/admin-pair-payments.yaml`).
- Design system page, internal (`nodes/admin-design.yaml`, `features/admin-design-system.yaml` `internal: true`).
- Use the whole athlete app. All athlete nodes list `admin` in `roles`. The admin menu "Mi perfil" goes to `athlete-profile`, and `athlete-profile` shows "Panel de admin" back to `admin-home` (`nodes/athlete-profile.yaml`).

### Where the map is silent or ambiguous about who can do what
1. **Trainer in the athlete app: no.** `nodes/check-athlete.yaml` sends trainers to `trainer-athletes`. But `nodes/trainer-athlete-stats.yaml` has an "Ir a entrenar" arc to `athlete-today` (athlete/admin only). This arc is dead or bounces. My guess (inferred): the trainer stats page reuses the athlete stats component.
2. **Admin in the trainer app: no** (`nodes/check-trainer.yaml` sends non-trainers to `athlete-today`). Impersonation is the only way in.
3. **Admin payments contradict the role locks.** `admin-pair-payments` [admin] has arcs to `set-membership-billing`, `add-payment` and `delete-payment`, and all three are `roles: [trainer]`. Either the admin cannot really save, or the action roles are stale.
4. **Can an admin be an athlete with coaches, programs and fees?** The admin can open "Mis entrenadores" and log sets, but the map does not say if an admin can have a trainer link. `admin-update-user` only says the role does not change "for a user with links".
5. **Which trainer sees which athlete.** `modules/gym.yaml` ("Gym and coach links") and the pictures (`pictures/athlete-coaches.png`: one athlete, two coaches) show a many-to-many trainer–athlete link and a "gym". The map never says if a trainer sees only linked athletes, or all athletes of the gym. `trainer-not-found` says "or the trainer cannot see it", so there is some scoping.
6. **"Gym" as an entity.** `set-gym-billing` saves "the monthly fee and the currency of a gym". `athlete-programs` shows "programs that the gym published". The map does not say if one trainer = one gym, or if many trainers share a gym.
7. **Invite role for a trainer invite.** `admin-create-invite` takes a role (Atleta/Trainer per `pictures/admin-invites.png`). `accept-invite` only arcs to `athlete-today`. A new trainer probably bounces via `check-athlete` to `trainer-athletes` (inferred, double redirect).
8. **Impersonation scope.** While the admin impersonates, which role locks apply, and is the banner on every screen? The map does not say. `stop-impersonate` has no incoming arc.

---

## 3. Flows

### 3.1 Sign in (`flows/sign-in.yaml`)
- **Who:** signed-out visitor who becomes an athlete, trainer or admin. The flow file shows only the athlete end.
- **Entry:** `login` (`/login`, main door, `nodes/login.yaml`). You get there when you open the app signed out: `check-today`, `check-athlete`, `check-trainer` and `check-admin` all arc to `login`.
- **Steps:**
  1. `login` screen: Email + Password, "Ingresar" (cta) (`pictures/login.png`).
  2. `log-in` action: server hit (`src/lib/auth/actions/login.ts`). It branches by role: `athlete-today` | `trainer-athletes` | `admin-home` | `login.wrong-credentials`. The first three are moves to another URL, by redirect (inferred). The fourth is the same screen with an error.
  3. `athlete-today` (`/`). Its door action `check-today` can redirect again to `athlete-day` or `athlete-week` when the athlete follows no program (`nodes/check-today.yaml`).
- **Happy path end:** the role home: `athlete-today` (or `athlete-day`/`athlete-week` by `check-today`), `trainer-athletes`, or `admin-home`.
- **Errors:** `login.wrong-credentials` ("Wrong email or password", same screen). A signed-in person who opens `/login` goes to `athlete-today` (`nodes/check-signed-out.yaml`), and a trainer then goes on to `trainer-athletes` (inferred).
- **Could not tell from the map:**
  - Does an admin land on `admin-home` or `athlete-today`? `log-in` has both. Admins are in the `roles` of athlete nodes.
  - Is there "forgot password" or rate limiting? The map has none.
  - After login, does the app go back to the URL you first asked for (a "next" parameter), or always to the role home?
  - How long does a session last? `features/session-auth.yaml` says only "stay signed in across requests".
  - Where does a signed-in admin who opens `/login` land? `check-signed-out` has only one arc, to `athlete-today`.
- **Confidence:** high for the steps, medium for the landing page per role.

### 3.2 Athlete onboarding (`flows/onboarding.yaml`)
- **Who:** trainer (steps 1–3), then the invited person, signed out (steps 4–6).
- **Entry:** `trainer-invites` (`/trainer/invites`), from the trainer sidebar "Invitaciones" (menu arc on every trainer screen).
- **Steps:**
  1. `trainer-invites`: Email field, "Invitar" (cta). The picture shows "Slots usados 3/3 · 2 atletas vinculados · 1 invitaciones pendientes" and the button reads "Sin slots disponibles" (`pictures/trainer-invites.png`).
  2. `create-trainer-invite` action: server hit. It "makes an invite link for the email. A trainer has a limit of open slots." Only an error arc: `trainer-invites.form-error`. Success: stays on the screen, and the invite shows in the list (inferred).
  3. `trainer-invite-message` (kind `message`, `channel: other`): "Compartir" opens WhatsApp or the phone share menu. Client only, no server hit (inferred from `entry: src/lib/invites/inviteShare.ts`). The picture also shows "Copiar link", but the map has no arc for it.
  4. `invite` (`/invite/:token`, `single_use: true`): "Solange te invitó como atleta", invited email, Nombre + Contraseña, "Aceptar invitación" (`pictures/invite.png`). There is also an "Inicia sesión" link to `login`.
  5. `accept-invite` action: server hit. It "makes the account, or links the trainer to the account that exists, then signs the person in."
  6. `athlete-today`: a URL move (redirect, inferred). The user is now signed in.
- **Happy path end:** `athlete-today`. With no followed program, `check-today` may send the user on to `athlete-day` or `athlete-week`. A new athlete probably lands in the `athlete-week.no-workouts` state, "Aún no tenés entrenamientos" (inferred).
- **Errors:** `trainer-invites.form-error` (no slots, bad email, duplicate? The reasons are not listed). On the invite page: `invite.invalid`, `invite.revoked`, `invite.expired`, `invite.used` (no arc leads to them, so I guess they are decided when the page loads, inferred). `invite.form-error` comes from `accept-invite`.
- **Could not tell from the map:**
  - What is the slot rule? `features/trainer-invites.yaml` says "3 open invites at most", but the picture counts linked athletes + pending invites in the same 3 slots.
  - Does the trainer's invite send an email? The admin invite "sends no email" (`nodes/admin-create-invite.yaml`). The trainer node does not say.
  - How does an existing user accept? The screen says "adds the trainer with their password". Is the Nombre field hidden then? And how does this relate to the in-app "Aceptar y vincular" on `athlete-coaches` (`nodes/accept-pending-trainer-invite.yaml`)?
  - What happens when a signed-in person opens the link? `invite` has no door `action`.
  - When does an invite expire? Admin pictures show "Vence en 7 días" (`pictures/admin-home.png`), so maybe 7 days. Can a trainer renew, or only an admin?
  - Does a trainer invite count against the slot limit after it is revoked or expired?
- **Confidence:** medium.

### 3.3 Invite a user (`flows/invite-a-user.yaml`)
- **Who:** admin, then the invited person (signed out).
- **Entry:** `admin-invites` (`/admin/invites`), from the sidebar "Invitaciones", or `admin-home` "Crear invitación" (3 arcs) / "Invitaciones pendientes" / "Ver todas".
- **Steps:**
  1. `admin-invites`: "Crear invitación" form with Email + Rol (Atleta/Trainer in the picture), search by email, status filters Todas/Pendientes/Aceptadas/Revocadas, role filters (`pictures/admin-invites.png`). The filters are not arcs.
  2. `admin-create-invite` action: server hit. "Makes a pending invite for an email and a role. It sends no email; the admin copies the link." Only an error arc: `admin-invites.form-error`. Success stays on the screen (inferred).
  3. The admin copies the link ("Copiar link" in the picture, no arc) and sends it outside the app. The map has no message node for this.
  4. `invite`, then 5. `accept-invite`, the same as onboarding steps 4–5.
  6. `accept-invite` arcs only to `athlete-today`.
- **Happy path end:** `athlete-today` for an athlete. For a trainer invite, `check-athlete` probably bounces to `trainer-athletes` (inferred). For an admin invite: unknown.
- **Errors:** `admin-invites.form-error`, and the invite states (`invalid`/`revoked`/`expired`/`used`/`form-error`).
- **Could not tell from the map:**
  - Can the admin invite role "admin"? The picture shows only Atleta/Trainer in the select (the filter has Todos/Atleta/Trainer).
  - Who is "the trainer" that an admin-made athlete invite links to? The list shows "Por Solange" for a trainer-made invite. An admin-made athlete invite may link to nobody.
  - Does an invite for an existing email fail, or link?
- **Confidence:** medium.

### 3.4 Manage a user (`flows/manage-a-user.yaml`)
- **Who:** admin.
- **Entry:** `admin-athletes` (`/admin/athletes`), from the sidebar or the `admin-home` "Atletas" card. The same pattern works from `admin-trainers` and `admin-admins`.
- **Steps:**
  1. `admin-athletes`: search box + "Buscar" (no arc), rows with a trainer count (`pictures/admin-athletes.png`). Row → `admin-user` (URL move to `/admin/users/:id`).
  2. `admin-user`: Nombre, Email, Rol, "Guardar", "Ver como este usuario", and the "Trainers vinculados" list with "Pagos" and "Quitar" (`pictures/admin-user.png`). The picture shows the role select disabled with "Quitá los vínculos trainer–atleta antes de cambiar el rol."
  3. `admin-update-user` action: server hit. Success goes to `admin-user.saved` (same screen, "The changes are saved"). Error goes to `admin-user.form-error`.
  4. (optional) "Pagos" goes to `admin-pair-payments` (`/admin/payments/:trainerId/:athleteId`), a URL move.
- **Happy path end:** `admin-user.saved`, or `admin-pair-payments`.
- **Errors:** `admin-user.form-error` (from update or impersonate), `admin-user.link-error` (from `admin-link-trainer-athlete`), and `admin-not-found` for a bad id ("the user or pair in its address does not exist", `nodes/admin-not-found.yaml`).
- **Could not tell from the map:**
  - How does "Vincular" work? There is no input and no picker on the arc. I do not see it in the picture.
  - Does "Quitar" (unlink) ask for confirmation? `admin-unlink-trainer-athlete` has no arcs at all.
  - Which "Volver" shows? There are three arcs (to athletes, trainers, admins). It probably depends on the user's role or the page you came from (inferred).
  - Can the admin change a password, delete or deactivate a user? The map has no node for this.
  - Does the email change need a check, or must it be unique?
- **Confidence:** medium-high.

### 3.5 Manage exercises (`flows/manage-exercises.yaml`)
- **Who:** admin.
- **Entry:** `admin-exercises` (`/admin/exercises`), from the sidebar "Ejercicios", or `admin-home` "Nuevo ejercicio global" / "Nuevo ejercicio".
- **Steps:**
  1. `admin-exercises`: search + type chips (Todos/Peso/Corporal/Tiempo) + muscle-group chips (`pictures/admin-exercises.png`). These are not arcs.
  2. "+ Nuevo" opens `admin-exercises.create` (same screen, a form opens).
  3. "Crear" with Nombre, Tipo, Instrucciones, Grupos musculares, Tags, URL de video goes to the `admin-create-global-exercise` action: server hit. "The name must be new in the library."
  4. The action arcs to `admin-exercises` (re-render or redirect to the same URL, inferred) or to `admin-exercises.error`.
- **Happy path end:** `admin-exercises` with the new exercise in the list (inferred).
- **Errors:** `admin-exercises.error` ("The list shows an error"), for example a duplicate name.
- **Could not tell from the map:**
  - Is "create" an inline panel, a modal, or a drawer? The state title says only "form is open".
  - Does the error show in the form or on the list? The state title says "list".
  - Are the type values the same as the trainer types Peso/Corporal/Tiempo? (Inferred from the chips.)
- **Confidence:** high.

### 3.6 Add an exercise (`flows/add-an-exercise.yaml`)
- **Who:** trainer.
- **Entry:** `trainer-exercises` (`/trainer/exercises`), from the sidebar "Biblioteca".
- **Steps:**
  1. `trainer-exercises`: search, filters (Tipo, Grupos), "Nuevo" (cta) (`pictures/trainer-exercises.png`).
  2. "Nuevo" opens `trainer-exercises.new-exercise` (same screen). The flow file skips this state.
  3. "Crear" with Nombre, Tipo de movimiento, Instrucciones, Video, Grupos musculares, Etiquetas goes to the `create-exercise` action: server hit. The action has **no arcs**, so success and error are not modeled.
- **Happy path end:** probably back on `trainer-exercises` with the new item (inferred).
- **Errors:** none in the map.
- **Could not tell from the map:**
  - Must the name be unique (as it must for global exercises)? What does a failure look like?
  - Is the trainer library per trainer or per gym? `copy-global-exercise` says "to the trainer library".
  - Does the library list global exercises too? The picture shows "0 ejercicios" while the global library is full, so I guess no (inferred).
  - `create-exercise` has no `feature`. It is shared with the week editor's inline "Crear" (Peso/Corporal/Tiempo).
- **Confidence:** medium.

### 3.7 Build a program (`flows/build-a-program.yaml`)
- **Who:** trainer.
- **Entry:** `trainer-programs` (`/trainer/programs`), from the sidebar "Programas". Use "Nuevo" (cta) or "Crear programa" (empty state).
- **Steps:**
  1. `trainer-programs`, then "Nuevo" goes to `trainer-program-new` (`/trainer/programs/new`, URL move).
  2. `trainer-program-new`: Nombre, "¿Cómo lo vas a usar?" (Mesociclo / Continuo), Duración (4/6/8/12 weeks), Notas. "Crear y armar semanas" (`pictures/trainer-program-new.png`).
  3. `create-program` action: server hit. It goes to `trainer-program` (redirect to `/trainer/programs/:programId`, inferred) or to `trainer-program-new.form-error`.
  4. `trainer-program`: template weeks, athletes, Editar, Archivar, "Nueva semana", "Asignar a un atleta" (`pictures/trainer-program.png`).
  5. `trainer-program-week` (`/trainer/programs/:programId/week/:n`). The flow jumps here. The real path is the "Semana" row (if a week exists) or "Nueva semana" → `trainer-program.new-week` → "Crear semana" → `create-program-week`/`copy-program-week` → `trainer-program-week`. The flow file leaves out that action.
- **Happy path end:** the week editor `trainer-program-week`. A banner says "Los cambios se aplican cuando el atleta elige el día en Hoy" (`pictures/trainer-program-week.png`).
- **Errors:** `trainer-program-new.form-error`, `trainer-program.new-week-error`. The week editor has `save-error` ("Error al guardar — reintentando").
- **Could not tell from the map:**
  - Does `create-program` make the N weeks of "Duración", or none? The `trainer-program.no-weeks` state ("Armá la primera semana") says none. But the picture shows "Mesociclo de 4 semanas" with only "Semana 1" in it.
  - What does "Continuo" change in later behavior? It may be the same as "Se repite al terminar (evergreen)" in the edit dialog, or not.
  - Must the program be "Publicado" before athletes can see it in `athlete-programs`? (Inferred yes, from `follow-program`: "a program that the gym published".)
- **Confidence:** medium.

### 3.8 Program a week (`flows/program-a-week.yaml`)
- **Who:** trainer.
- **Entry:** `trainer-athletes` (`/trainer/athletes`, the trainer main door). An athlete row (or "Menor avance"/"Atención") goes to `trainer-athlete-dashboard`.
- **Steps:**
  1. `trainer-athletes` (roster digest + table).
  2. (optional) `trainer-athlete-dashboard`, `/trainer/athletes/:id/dashboard`. Rows always land here first. The "Programa" tab is a link to another URL.
  3. `trainer-athlete` (`/trainer/athletes/:id`): profile card, week grid, "Nueva semana" (cta) (`pictures/trainer-athlete.png`).
  4. "Nueva semana" opens `trainer-athlete.new-week` (same screen), then "Crear semana": `create-program-week` ("¿Cuántos días esta semana?") or `copy-program-week` (Semana fuente, Atleta). Server hit.
  5. The action goes to `trainer-program-week` (URL move, inferred) or to `trainer-athlete.new-week-error`.
  6. In the week editor, "Agregar" / pick "Ejercicio" calls `add-exercise-to-block`: server hit, no arcs (the same screen updates, "Each change saves at once").
- **Happy path end:** the week editor with the exercise added.
- **Errors:** `trainer-athlete.new-week-error`, `trainer-program-week.save-error`.
- **Could not tell from the map (big open question):**
  - **Which editor programs an athlete's week?** The flow goes to `trainer-program-week` (template URL `/trainer/programs/:programId/week/:n`), not `trainer-athlete-week` (`/trainer/athletes/:id/week/:n`). The flow says "the next week of the personal program". So I infer that each athlete has a hidden "personal program" whose weeks are edited as templates, and that `trainer-athlete-week` is the materialized calendar week (it has "Copia de" links back to a template week). The map never says this. `create-program-week` has no arc to `trainer-athlete-week`.
  - When does a personal-program week reach the athlete: at once, or when the athlete picks the day (as the template banner says)?
  - Which "Sem"/"Día" cells go to `trainer-athlete-week` and which go to `trainer-program-week`? `trainer-athlete` has both arcs on the same control.
  - Does `copy-program-week` copy logged results, or only the prescription?
- **Confidence:** low on the athlete-week vs template-week model; medium on the steps.

### 3.9 Record a payment (`flows/record-a-payment.yaml`)
- **Who:** trainer.
- **Entry:** `trainer-payments` (`/trainer/payments`), from the sidebar "Pagos".
- **Steps:**
  1. `trainer-payments`: month digest (Vencidos, Por cobrar, Cobrado este mes, Al día), gym fee + currency (ARS), roster with status and next due date (`pictures/trainer-payments.png`).
  2. The athlete row goes to `trainer-payment` (`/trainer/payments/:athleteId`).
  3. `trainer-payment`: membership card ("Sin tarifa, Desde 1 oct 2026", Editar), next payment card, payment list, "+ Agregar pago" (`pictures/trainer-payment.png`).
  4. "Agregar pago" opens `trainer-payment.add-payment` (same screen; the admin twin calls it "The new payment window", so I infer a modal).
  5. "Guardar pago" with Mes, Monto, Fecha de pago, Notas goes to the `add-payment` action: server hit. Only an error arc: `trainer-payment.form-error`.
- **Happy path end:** stays on `trainer-payment` with the new payment listed (inferred).
- **Errors:** `trainer-payment.form-error`.
- **Could not tell from the map:**
  - How is "vencido" computed? The picture says "más de 5 días después del vencimiento". `features/membership-payments.yaml` points at `src/lib/payments/cycle.ts`, but the map has no rule text.
  - Does a payment for a month change the status at once? Can there be part payments?
  - Is there one payment per month, or many?
  - Must the trainer confirm a delete? Trainer "Eliminar" goes straight to `delete-payment`. The admin twin has `confirm-delete`. Both use `AthleteBillingClient.tsx`.
- **Confidence:** medium-high.

### 3.10 Follow a program (`flows/follow-a-program.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `athlete-today`, then the bottom nav "Perfil" goes to `athlete-profile` (`/me`), then the "Programas" row goes to `athlete-programs` (`/me/programas`). Also "Ver programas" on `athlete-today`, `athlete-today.week-complete` and `athlete-week.no-workouts`.
- **Steps:**
  1. `athlete-today` → 2. `athlete-profile` → 3. `athlete-programs` (list of published programs with "Seguir", `pictures/athlete-programs.png`).
  4. "Seguir" goes to the `follow-program` action: server hit, "Enrolls the athlete". Only an error arc: `athlete-programs.follow-error`.
- **Happy path end:** the flow stops at `follow-program`. The button probably turns into "Dejar de seguir" on the same screen (inferred). The flow `what` says "and trains its next session", but no step does that. The missing end (reconstructed): `athlete-today` shows the program card with days ("¿Qué entrenás hoy?", `pictures/athlete-today.png`), then "Entrenar" → `materialize-program-session` → `athlete-day`.
- **Errors:** `athlete-programs.follow-error` ("The program card shows an error").
- **Could not tell from the map:**
  - Can an athlete follow many programs at once? `athlete-today` "shows ... the followed programs" (plural), so I guess yes.
  - What is "the program of the coach", which "cannot be stopped here" (`nodes/unfollow-program.yaml`)? Probably a trainer-assigned program, which only the trainer can remove with `cancel-enrollment` (inferred).
  - Are there gym rules on who sees which program (only athletes linked to that trainer)?
- **Confidence:** medium.

### 3.11 See progress (`flows/see-progress.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `athlete-today` → bottom nav "Progreso" → `athlete-stats` (`/stats`).
- **Steps:**
  1. `athlete-today`.
  2. `athlete-stats`: tabs Resumen / Cuerpo / Calendario (`pictures/athlete-stats.png`). The tabs are not arcs and not states. "Ver el día" or a calendar day opens `athlete-stats.day-detail` (same screen). "Ir a entrenar" goes to `athlete-today`.
- **Happy path end:** `athlete-stats` (read only, no server action).
- **Errors:** none modeled (no loading or error state).
- **Could not tell from the map:**
  - Do the tabs change the URL (e.g. `?tab=`)?
  - Is the day detail a sheet or an inline card?
  - Where does the athlete see the coach's reply to a note? `CoachReplyCard.tsx` is in the `entry` of `athlete-stats`, so maybe here (inferred). No arc or state says so.
  - What time range is shown? The picture says "últimas 3 semanas".
- **Confidence:** high (it is simple), but the tab structure is not in the map.

### 3.12 Train a day (`flows/train-a-day.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `athlete-today` (`/`), "Continuar" (cta) → `athlete-day` (`/:week/:day`). Also from `athlete-week` rows, or by the `check-today` redirect.
- **Steps:**
  1. `athlete-today`: the "Seguí donde dejaste · Día 1 · Semana 4" card, "Continuar".
  2. `athlete-day`: day header with a picker, block tabs A/B/C (picture only), exercise cards with set tiles, hint "Tap: completar · Doble tap: editar · Mantener: saltar" (`pictures/athlete-day.png`).
  3. Set tap ("Serie hecha (toque)") goes to the `log-set` action: server hit, saved in place (optimistic). If offline, the change is queued: "the app keeps the change and sends it later" (`nodes/log-set.yaml`). Other gestures: exercise tap or set tap → `log-sets` (marks this set and the ones before it); hold → `skip-set`/`skip-sets`; double tap → `athlete-day.set-edit` → "Guardar" → `log-set-completing-previous` (→ `athlete-day` or `set-edit-error`); timer → `athlete-day.set-timer` → "Completar" → `log-set`.
  4. `athlete-day.session-end` ("¡Listo!"): ¿Cómo estuvo?, RPE de la sesión, Nota para tu entrenador. "Guardar" or "Ahora no" both call `submit-session-feedback`. Server hit: "saves ... and closes the day". It goes to `athlete-day` or `athlete-day.session-end-error`.
- **Happy path end:** back on `athlete-day` with the day closed (same screen, inferred).
- **Errors:** `athlete-day.save-error` (from log-set, log-sets, skip-set, skip-sets, substitute). `athlete-day.set-edit-error`, `athlete-day.session-end-error`, `athlete-day.outbox-pending` ("Cambios sin sincronizar"), `athlete-day.outbox-dropped` ("The server refused a change made offline"), `athlete-day.not-found` → "Ir a mi entrenamiento" → `athlete-today`. An overdue-payment banner links to `athlete-coaches`.
- **Could not tell from the map:**
  - **What opens `session-end`?** No arc goes there. Is it automatic when the last set is done or skipped? Is there a button?
  - Does "Ahora no" really close the day the same way as "Guardar"? Both arcs go to the same action.
  - Do the A/B/C block tabs change the URL? Do they move on by themselves when a block is complete?
  - What exactly does the offline outbox cover: only `log-set` (the only one that says so), or every athlete action? Does it retry? What does the user see after a "dropped" change?
  - Does a day picked in the day picker change the URL to `/:week/:day`? (Inferred yes: the arc goes to the `athlete-day` screen, not a state.)
  - Does a closed day stay editable?
  - The exercise "..." menu (`AthleteExerciseMenu.tsx`) holds "Hice otro ejercicio…". What else is in it?
- **Confidence:** medium-high for the gestures; low on session-end and offline.

### Reconstructed flows (not in `flows/`, built from nodes and arcs)

I use the same headings, with one line each.

#### R1. Start a program day / skip a program day (reconstructed)
- **Who:** athlete (and admin). **Entry:** `athlete-today`, the "¿Qué entrenás hoy?" program card (`pictures/athlete-today.png`).
- **Steps:** 1. "Entrenar" → `materialize-program-session` (server: "Copies a day of a followed program into the athlete calendar, then opens it") → `athlete-day` (URL move). 2. Or "Saltear" → `athlete-today.skip-day` (same screen, dialog "¿Saltar Día?" with Motivo + Nota para tu entrenador) → "Saltar Día" → the same action with a skip reason → `athlete-today` (stays, inferred re-render).
- **Happy path end:** `athlete-day` (train) or `athlete-today` (skipped). **Errors:** `athlete-today.pick-error`. `athlete-today.week-complete` ("No te quedan entrenamientos") has no incoming arc; it is a data state.
- **Could not tell:** Can the athlete pick days out of order? What does "the day to continue" mean with two programs? Does a skipped program day count for coach alerts? **Confidence:** medium.

#### R2. Skip / restore a day or a week from the day screen (reconstructed)
- **Who:** athlete. **Entry:** `athlete-day`, the "Día" header button → `athlete-day.day-picker` (same screen).
- **Steps:** Hold a day → `skip-day` dialog (Motivo, Nota) → `skip-session` (server). Hold a skipped day → `unskip-day` → `skip-session`. Hold the week → `skip-week` → `skip-week` action. Hold a skipped week → `unskip-week` → `skip-week`. Each action → `athlete-day.day-picker` or `athlete-day.skip-error`.
- **Happy path end:** the day picker, updated (same screen). **Errors:** `athlete-day.skip-error`.
- **Could not tell:** Is the picker a bottom sheet? Does skipping a week need a reason? (`unskip-week` has no inputs, and `skip-week` has none either.) **Confidence:** medium-high.

#### R3. Edit a set with values / substitute an exercise (reconstructed)
- **Who:** athlete. **Entry:** `athlete-day`.
- **Steps:** Double-tap a set → `athlete-day.set-edit` (Repeticiones, Peso, Duración, RPE, Nota) → `log-set-completing-previous` (server; also marks earlier sets done) → `athlete-day`. Or "Hice otro ejercicio…" → `athlete-day.substitute` → pick "Ejercicio" → `substitute-exercise` (server). "Volver al prescrito" → `substitute-exercise`.
- **Happy path end:** `athlete-day`. **Errors:** `set-edit-error`, `save-error`.
- **Could not tell:** Which exercises does the substitute list offer (the trainer library, global, or the same muscle group)? Does the coach see the substitution? **Confidence:** medium.

#### R4. Coaches: accept an in-app coach invite, see payments, leave a coach (reconstructed)
- **Who:** athlete. **Entry:** `athlete-profile` → "Mis entrenadores" → `athlete-coaches` (`/me/coaches`). Also the overdue banner on `athlete-day` ("Tenés un pago vencido", strong-link).
- **Steps:** 1. A pending-invite card "Aceptar y vincular" → `accept-pending-trainer-invite` (server; only the error arc `athlete-coaches.invite-error`). 2. Coach row → `athlete-coach` (`/me/coaches/:trainerId`, membership + payments, read only, `pictures/athlete-coach.png`). 3. "Dejar de seguir" → `athlete-coach.leave-confirm` → `leave-trainer` (server: "Removes the link ... The history stays") → `athlete-coaches` (redirect, inferred).
- **Happy path end:** `athlete-coaches`. **Errors:** `invite-error`, `athlete-coach.not-found`.
- **Could not tell:** How does a pending coach invite reach an existing athlete? (Is the invite email matched to the account?) After leaving, do the coach's future weeks or programs stay? Does billing stop? **Confidence:** medium.

#### R5. Unfollow a program (reconstructed)
- **Who:** athlete. **Entry:** `athlete-programs`. **Steps:** "Dejar de seguir" → `unfollow-program` (server; error → `athlete-programs.follow-error`). No confirm. **End:** same screen (inferred). **Could not tell:** What happens to days already materialized? **Confidence:** medium.

#### R6. Athlete week view (reconstructed)
- **Who:** athlete. **Entry:** `athlete-profile` "Ver semana", `athlete-today.week-complete` "Ver la semana", or the `check-today` redirect. **Steps:** `athlete-week` (`/week`) → "Dia" row → `athlete-day`. The picture shows prev/next week arrows (`pictures/athlete-week.png`), and the map has no arc for them. **Errors:** `athlete-week.not-found`. Empty: `athlete-week.no-workouts` → "Ver mis entrenadores" / "Ver programas". **Could not tell:** How is the week chosen (by a query param)? **Confidence:** medium.

#### R7. Trainer panel: alerts and reply to an athlete note (reconstructed)
- **Who:** trainer. **Entry:** `trainer-athletes` row / "Menor avance" / "Atención" → `trainer-athlete-dashboard`.
- **Steps:** "Marcar como visto" → `dismiss-alert` (server, no arcs). "Restaurar alerta" → `restore-alert` (server, no arcs). "Responder" → `trainer-athlete-dashboard.reply` (same screen) → "Enviar" with "Tu respuesta" → `update-set-coach-notes` (server; error → `reply-error`). "Atención" row / "Abrir sesión" → `trainer-athlete-week`.
- **End:** same screen (inferred). **Could not tell:** Where are dismissed alerts listed, so the trainer can restore them? What kinds of alert are there? The picture shows Día salteado, No entrenó, Salteado, RPE alto (`pictures/trainer-athlete-dashboard.png`). Is a reply only on a set note, or also on a day note? **Confidence:** medium.

#### R8. Week editor, inline editing (reconstructed; same on `trainer-athlete-week` and `trainer-program-week`)
- **Who:** trainer. **Entry:** `trainer-athlete` "Sem"/"Día", `trainer-program` "Semana", or the end of a create/copy week action.
- **Steps (each one is a server hit with no arcs, so the same screen updates; "Each change saves at once"):** `update-sets` (−/+, set drawer "Listo"), `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-exercise-per-side`, `update-exercise-series-count`, `update-block-rest`, `update-exercise-rest`, `reorder-exercise`, `remove-exercise-from-block`, `add-exercise-to-block`, `replace-exercise` (via the `picker` state), `copy-global-exercise` ("Global" row), `create-exercise` (via the `picker-type` state: Peso/Corporal/Tiempo), `create-block-on-day` (warm-up / block / cool-down), `delete-block` (via the `delete-block` confirm state), `set-block-type` (Reps/EMOM, ± minutes, via the `emom-confirm` state).
- **End:** same screen. **Errors:** `save-error` "Error al guardar — reintentando" (auto-retry, inferred from the title; no arc leads to it).
- **Could not tell:** Is saving debounced or per click? Is the update optimistic? Does the retry go on forever? Which "Agregar" goes straight to the action and which opens the picker (does it depend on an exact name match?). Why is `update-block-series-count` in the map with no control that reaches it? **Confidence:** medium for the list, low for the save model.

#### R9. Change a week's start date / delete a week (reconstructed)
- **Who:** trainer. **Entry:** `trainer-athlete-week` (perhaps from the kebab menu in `pictures/trainer-athlete-week.png`).
- **Steps:** "Editar fecha de inicio de semana" → `edit-week-start` state → "Guardar" (Empieza el) → `update-week-start-date` (server, no arcs). "Eliminar semana" (link) → `delete-week` → the next or previous `trainer-athlete-week`, or `trainer-athlete`. Template: `delete-program-week` → `trainer-program-week` or `trainer-program`.
- **Could not tell:** Is there a delete confirmation? The arc goes straight to the action. What happens to logged sets in a deleted week? **Confidence:** medium.

#### R10. Program edit, archive, assign, unassign (reconstructed)
- **Who:** trainer. **Entry:** `trainer-program`.
- **Steps:** "Editar" → `trainer-program.edit` → "Guardar" (Nombre, Notas, Publicado, evergreen) → `update-program` (error → `edit-error`). "Archivar" → `trainer-program.archive` confirm → `archive-program` → `trainer-programs` (redirect) or `archive-error`. "Asignar a un atleta" → `enroll` state → "Asignar" (Atleta) → `assign-program-to-athlete` (server: "Nothing is copied before the athlete picks a day"; error → `enroll-error`). "Quitar" → `cancel-enrollment` (server, no arcs). "Abrir calendario" → `trainer-athlete`.
- **Could not tell:** Can an archived program be restored? Is there a list of archived programs? Does "Quitar" ask for confirmation? **Confidence:** medium-high.

#### R11. Trainer library edit / bulk type (reconstructed)
- **Who:** trainer. **Entry:** `trainer-exercises`. **Steps:** a row or "Editar" → `edit-exercise` → "Guardar" → `update-exercise` (no arcs). "Seleccionar" → `selecting` → Peso/Corporal/Tiempo → `bulk-update-exercise-type` (no arcs). **Could not tell:** errors, delete. **Confidence:** medium.

#### R12. Trainer payments admin (reconstructed)
- **Who:** trainer. **Steps:** `trainer-payments` "Guardar" (Cuota mensual, Moneda) → `set-gym-billing` (error → `fee-error`). "Exportar CSV" → `export-payments-csv` (`/trainer/payments/export`, a GET route that downloads the file; non-trainer → 401). `trainer-payment` "Editar" → `edit-billing` → "Guardar" (Tarifa personalizada, Inicio) → `set-membership-billing`. "Eliminar" → `delete-payment` (no arcs, no confirm).
- **Could not tell:** Does a custom fee override the gym fee from its "Inicio" month only? Does the CSV have a date range? **Confidence:** medium.

#### R13. Trainer invite share / revoke (reconstructed)
- **Who:** trainer. **Steps:** `trainer-invites` "Compartir" → `trainer-invite-message` (client share). "Revocar" → `revoke-trainer-invite` (server, no arcs, no confirm). **Could not tell:** Does revoking free a slot? **Confidence:** medium.

#### R14. Admin: edit or delete a global exercise (reconstructed)
- **Who:** admin. **Steps:** `admin-exercises` "Editar" → `edit` state → "Guardar" → `admin-update-exercise` → `admin-exercises` or `.error`. "Eliminar" → `confirm-delete` → "Confirmar" → `admin-delete-exercise` (only if no workout uses it and no trainer copied it) → `admin-exercises` or `.error`. "No"/"Cancelar" → `admin-exercises`.
- **Could not tell:** Does an edit spread to trainer copies? **Confidence:** high.

#### R15. Admin: revoke / renew an invite (reconstructed)
- **Who:** admin. **Steps:** `admin-invites` "Revocar" → `admin-revoke-invite` (no arcs, no confirm). "Renovar" (only on expired invites; not in the picture) → `admin-extend-invite` (error → `form-error`). **Could not tell:** How long does a renewal add? **Confidence:** medium-high.

#### R16. Admin: link / unlink trainer and athlete; impersonate (reconstructed)
- **Who:** admin. **Steps:** `admin-user` "Vincular" → `admin-link-trainer-athlete` (error → `link-error`). "Quitar" → `admin-unlink-trainer-athlete` (no arcs). "Ver como este usuario" → `start-impersonate` (server; logged to monitoring/Sentry, from `modules: [auth, prisma, monitoring]`) → the role home of that user: `athlete-today` / `trainer-athletes` / `admin-home`, or `admin-user.form-error`. To end it: `stop-impersonate` (entry `ImpersonationBanner.tsx`) → `admin-home`.
- **Could not tell:** What does "Vincular" pick from? Can the admin impersonate another admin (there is an arc to `admin-home`)? Is impersonation time-limited? No control reaches `stop-impersonate`. **Confidence:** medium.

#### R17. Admin pair payments (reconstructed)
- **Who:** admin. **Entry:** `admin-user` "Pagos" → `admin-pair-payments`. **Steps:** the same as R12 for one pair, but delete has a confirm step ("Opciones del pago" → `confirm-delete` → "Confirmar eliminar" → `delete-payment`). **Errors:** `form-error` (no arc leads to it). **Could not tell:** whether the trainer-only role lock on the actions blocks the admin (see §2). **Confidence:** low.

#### R18. Log out (reconstructed)
- **Who:** all signed-in users. **Entry:** "Cerrar sesión" in every trainer and admin sidebar, and on `athlete-profile`. **Steps:** `log-out` (server) → `login` (redirect). **Confidence:** high.

#### R19. Route guards (reconstructed from door `action` nodes)
- `check-today` (`/`): not signed in → `login`. Trainer → `trainer-athletes`. No followed program → `athlete-day` or `athlete-week`.
- `check-athlete` (all athlete URLs): → `login` or → `trainer-athletes`.
- `check-trainer`: → `login` or → `athlete-today` (an admin then stays there, an athlete stays there).
- `check-admin`: → `login` or → `athlete-today` (a trainer then bounces again to `trainer-athletes`, inferred).
- `check-signed-out` (`/login`): → `athlete-today`.
- `admin-admins` without `?role=admin` → Trainers or Atletas (`nodes/admin-admins.yaml` `what`).
- **Could not tell:** Is it middleware (an HTTP redirect) or a layout redirect for each case? Both files are in `entry`. **Confidence:** medium-high.

---

## 4. Screens, actions and states not in any flow

73 of the 111 nodes are in no file in `flows/` (38 are in a flow) (script over `flows/*.yaml` steps). Most of them now have a place in a reconstructed flow (R1–R19). The groups below give each one a purpose.

### Screens not in a flow
| Node | Guess at purpose | Reconstructed in |
|---|---|---|
| `admin-home` | Admin landing page: counts and pending invites (`pictures/admin-home.png`). Strange that no flow starts here, because it is the admin main door. | R19, entry to 3.3/3.5 |
| `admin-trainers`, `admin-admins` | The same user directory as `admin-athletes`, filtered by role. Admins has no search (`pictures/admin-admins.png`). | 3.4 |
| `admin-design` | Developer-only design-system gallery (`internal: true`). **No arc leads here.** You reach it only by typing `/admin/design`. | — |
| `admin-error`, `trainer-error` | Error boundaries ("No pudimos cargar esta página" / "Error"). They have no door, no picture, and no incoming arc. The "try again" in `what` has no arc. | — |
| `admin-not-found`, `trainer-not-found` | 404 pages for each surface. No incoming arc. The athlete surface uses a `not-found` *state* on three screens instead. | — |
| `athlete-coaches`, `athlete-coach` | Coach list and per-coach billing. | R4 |
| `athlete-week` | Week overview, and a fallback home. | R6 |
| `trainer-athlete-stats` | Trainer view of one athlete's progress (`pictures/trainer-athlete-stats.png`). It has no `feature`. | — |
| `trainer-athlete-week` | The athlete calendar week editor. Strange that no flow uses it, because it carries the most arcs in the map. | R8, R9 |

### Actions not in a flow
- Athlete day: `log-sets`, `log-set-completing-previous`, `skip-set`, `skip-sets`, `skip-session`, `skip-week`, `substitute-exercise`, `materialize-program-session` (R1–R3).
- Athlete profile: `accept-pending-trainer-invite`, `leave-trainer`, `unfollow-program` (R4, R5).
- Trainer week editing: `update-sets`, `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-exercise-per-side`, `update-exercise-series-count`, `update-block-rest`, `update-exercise-rest`, `reorder-exercise`, `replace-exercise`, `remove-exercise-from-block`, `copy-global-exercise`, `create-block-on-day`, `delete-block`, `set-block-type`, `update-week-start-date`, `delete-week`, `delete-program-week`, `copy-program-week` (R8, R9).
- **`update-block-series-count`**: "Changes the number of series of each exercise in a block". **No arc reaches it.** It is dead code, a control the map forgot, or a control inside a menu that the map does not show.
- Trainer panel: `dismiss-alert`, `restore-alert`, `update-set-coach-notes`, `update-athlete-profile` (R7; the last one is the `trainer-athlete` profile edit and has no `feature`).
- Trainer programs: `update-program`, `archive-program`, `assign-program-to-athlete`, `cancel-enrollment` (R10).
- Trainer library: `update-exercise`, `bulk-update-exercise-type` (R11).
- Trainer payments: `set-gym-billing`, `set-membership-billing`, `delete-payment`, `export-payments-csv` (R12).
- Trainer invites: `revoke-trainer-invite` (R13).
- Admin: `admin-update-exercise`, `admin-delete-exercise`, `admin-revoke-invite`, `admin-extend-invite`, `admin-link-trainer-athlete`, `admin-unlink-trainer-athlete`, `start-impersonate`, `stop-impersonate` (R14–R16).
- Session: `log-out`, `check-admin`, `check-athlete`, `check-trainer`, `check-today`, `check-signed-out` (R18, R19).

### States that no arc reaches (33)
These are data-driven or load-time states. The map shows that they exist, but not what causes them.
- Empty lists: `admin-admins.empty`, `admin-athletes.empty`, `admin-trainers.empty`, `admin-exercises.empty`, `admin-home.empty`, `admin-invites.empty`, `admin-pair-payments.empty`, `trainer-athletes.empty`, `trainer-exercises.empty`, `trainer-invites.empty`, `trainer-payments.empty`, `trainer-programs.empty`, `trainer-program.no-weeks`, `athlete-coaches.no-coaches`, `athlete-programs.no-programs`, `athlete-week.no-workouts`, `trainer-athlete-stats.no-records`, `trainer-athlete.unlinked` ("Sin entrenamientos"), `trainer-athlete.first-week`, `athlete-today.week-complete`.
- Load-time errors: `invite.invalid`, `invite.revoked`, `invite.expired`, `invite.used`, `athlete-day.not-found`, `athlete-week.not-found`, `athlete-coach.not-found`.
- Runtime states with no trigger: `athlete-day.session-end` (the end-of-day feedback, an important one), `athlete-day.outbox-pending`, `athlete-day.outbox-dropped`, `trainer-athlete-week.save-error`, `trainer-program-week.save-error`, `admin-pair-payments.form-error`.

---

## 5. How well the map served you

### Most useful
- **`nodes/*.yaml` `what`** on actions. One line such as "Nothing is copied before the athlete picks a day" (`assign-program-to-athlete`), "It sends no email; the admin copies the link" (`admin-create-invite`), "The role does not change for the admin, the last admin or a user with links" (`admin-update-user`), or "Sets save in place, also when the athlete is offline" (`athlete-day`) told me more than all the arcs together. When an action has no `what` (29 of them, e.g. `add-payment`, `create-exercise`, `delete-block`), I learned only its name.
- **Action arcs, as outcomes.** `log-in` → three homes + an error, `check-today` → four targets, `delete-week` → next/prev week or athlete page. These are the real branches.
- **`door.address`** gave me the URL structure, and `door.action` gave me the guards.
- **`arcs[].inputs`** gave me the form fields.
- **`states`** with plain titles ("¿Saltar Día?", "Error al guardar — reintentando", "Cambios sin sincronizar").
- **`pictures/`** were very useful. They showed things the YAML does not have: tabs, filters, search, block tabs, the slot counter, "Copiar link", banners, the bottom nav vs the sidebar, branding, currency, and the "más de 5 días" overdue rule.
- **`roles`** answered most "who can" questions, and showed the contradictions.

### Noise or confusing
- **Menu arcs: 178 of 525** arcs repeat the same sidebar or bottom nav on every screen. I learned nothing from them after the first one.
- **`features/*.yaml` and `zones/*.yaml`** added little, and the features are partly stale (below). Zones are only titles.
- **`modules/*.yaml`** tell me where the code is, not what the app does. The only behavior hint was `monitoring` on `start-impersonate`.
- **`control.yaml`** is empty for this purpose.
- Duplicate arcs: `admin-home` has "Crear invitación" → `admin-invites` three times, and "Atletas", "Trainers" and "Mi perfil" twice each (card + menu). `admin-exercises` and `admin-pair-payments` have "Cancelar" twice.

### Contradictions and stale spots
1. **Role lock vs arc:** `admin-pair-payments` [admin] → `set-membership-billing`, `add-payment`, `delete-payment`, which are all [trainer]. Also `trainer-athlete-stats` [trainer] → `athlete-today` [athlete, admin], while `check-athlete` sends trainers away. `athlete-profile` [athlete, admin] → `admin-home` [admin] is fine if it shows only to admins, but the map cannot say "shown only to admins".
2. **Flow vs nodes:** `flows/program-a-week.yaml` goes `create-program-week` → `trainer-program-week` (template URL), not `trainer-athlete-week`. `flows/build-a-program.yaml` jumps `trainer-program` → `trainer-program-week` and leaves out the week-creation action. `flows/follow-a-program.yaml` `what` says "and trains its next session", but it stops at `follow-program`. `flows/sign-in.yaml` shows only the athlete branch. `flows/train-a-day.yaml` goes `log-set` → `submit-session-feedback`, and no arc connects them (`session-end` has no incoming arc). `flows/add-an-exercise.yaml` and `flows/manage-exercises.yaml` leave out the "form open" states.
3. **Features vs nodes:**
   - `features/admin-user-management.yaml` `reach: Admin, then Usuarios`: no "Usuarios" menu exists (the menu is Trainers/Atletas, `pictures/admin-home.png`).
   - `features/athlete-profile.yaml` `what` leaves out programs and coach payments.
   - `features/trainer-invites.yaml` says "3 open invites at most", but `pictures/trainer-invites.png` counts linked athletes + pending invites in the 3 slots.
   - `features/trainer-exercise-library.yaml` "view and search" leaves out create, edit and bulk.
   - `features/admin-invite-management.yaml` leaves out renew.
   - `features/week-programming.yaml` claims "reply to notes", but the reply action is in `trainer-panel`.
4. **Same component, different model:** `trainer-payment` and `admin-pair-payments` both use `AthleteBillingClient.tsx`. Admin delete has a confirm state, trainer delete has none. Admin has "Cancelar" arcs, trainer has none.
5. **Arc names vs pictures:** the arc says "Tenés un pago vencido", the banner reads "Tenés pagos vencidos con Solange, Toni" (`pictures/athlete-day.png`). Admin menu arcs list "Mi perfil", but the sidebar in every admin picture shows no "Mi perfil" item (maybe it is the avatar card). `nodes/admin-home.yaml` also has a non-menu "Mi perfil" button arc, and `pictures/admin-home.png` shows no such button either.
6. **Copy vs model:** `pictures/trainer-program-new.png` says each athlete "recibe una copia en su calendario". `assign-program-to-athlete` says nothing is copied until the athlete picks a day. These agree only if the copy is lazy.
7. **Modeling asymmetry:** the athlete not-found is a state on 3 screens, while trainer/admin not-found are nodes. There is no athlete error-boundary node.
8. **Missing `feature`:** `athlete-today`, `admin-home`, `trainer-athlete-stats`, `create-exercise`, `update-athlete-profile` have no `feature`. So the athlete home and the trainer stats page belong to no feature.
9. Picture data differs between screenshots ("Semana 4" on `athlete-today`, "Semana 3" on `athlete-day`). This is harmless, but it shows the pictures come from different seed states.

### How I modeled the app in my head, and what the map gave me
| Concern | What the map gave | What I needed but did not get |
|---|---|---|
| **Server actions** | `kind: action` + `entry` under `src/lib/**/actions/*.ts` → clearly a server action. `export-payments-csv` is a route (`route.ts`, has a `door`). | Whether the UI is optimistic, blocking, or uses a `useTransition` pending state. Whether there is revalidation. Only `log-set` and the week editors ("saves at once", "reintentando") hint at it. |
| **Redirects** | Action → other screen. `check-*` door actions. `admin-admins` `what`. | A field that says *redirect vs client navigation vs re-render*. `admin-create-global-exercise` → `admin-exercises` could be either. |
| **Same-screen changes (SPA-like)** | `screen.state` targets: forms, dialogs, pickers, drawers. | The kind of surface (modal / sheet / inline / drawer / tab). The title is the only hint ("window", "form is open"). Tabs are not modeled at all (Panel/Programa/Progreso are separate URLs, but Resumen/Cuerpo/Calendario and block A/B/C are not in the YAML). |
| **Success paths** | A non-error outcome exists on 26 of the 74 actions (5 of these are the `check-*` guards). | 19 actions have only an error arc, and 29 have no arcs. I could not tell "stays and updates" from "unknown". |
| **Error flows** | Error states on screens, error arcs from actions, `error: true` nodes. | The *causes* (which validation fails) and the triggers of load-time errors (`invite.expired` etc.). There is no arc into 33 states. |
| **Per-role permissions** | `roles` on nodes, door actions with fallbacks. | Conditional visibility ("only admins see this row", "Renovar only on expired invites"). Data scoping (which athletes a trainer sees). Impersonation semantics. |
| **Branch at a control** | Same control name with two targets (`Agregar`, `Ejercicio`, `EMOM`, `Crear semana`, `Sem`/`Día`, `Semana`, `Copia de`, `Archivar`). | The condition. SCHEMA.md says "a branch happens at a node", but these branch on a hidden condition at the control. |
| **Which control lives in which state** | `athlete-day` nests arcs under states (good). | `trainer-athlete-week`, `trainer-program-week`, `trainer-program`, `trainer-athlete`, `trainer-payment`, `admin-exercises`, `admin-pair-payments` and `trainer-athlete-dashboard` put state-only controls ("Guardar", "Crear", "Enviar", "Confirmar", "Listo", "Peso/Corporal/Tiempo") at node level. So the screen looks like it has 50+ controls at once. |

### Zoomable diagram: what to show at each level
- **Widest zoom (app):** 4 surfaces (Sign-in, Athlete, Trainer, Admin) as regions, plus the 2 sources (database, Sentry). Show the guard edges between surfaces as thick arrows from the `check-*` doors: signed-out → login, trainer ↔ athlete bounce, admin → athlete app. Draw the 12 flows as coloured paths across surfaces (onboarding crosses trainer → message → auth → athlete). Hide all menu arcs, all state arcs, and all action nodes, except the actions that cross surfaces (`accept-invite`, `log-in`, `start-impersonate`, `stop-impersonate`, `log-out`). Draw the shared data between roles as dotted links: trainer week → athlete day, athlete feedback/notes → trainer panel, payments → athlete coach page. Those ties are the product, and the map does not show them today.
- **Middle zoom (surface):** zones as groups, with their screens and pictures. Merge each screen's actions into one badge per screen ("17 inline edits, saves in place"). Show only cross-screen moves, one arc per screen pair, with the arc weight = the number of controls. Show the action outcomes that change the screen (create → detail, delete → list, archive → list). Hide the menu arcs and draw the menu once as a frame. Hide the empty-state and not-found states; show them as a small count on the screen.
- **Closest zoom (screen):** the screen picture with its states as overlays (dialog/sheet/form). Each control → state → action → outcome, with the inputs, the error states, and the role lock on each control. Show here the ~20 inline actions of the two week editors, and the gesture arcs of `athlete-day` (tap, double tap, hold).
- **Combine or hide:** all `menu: true` arcs (178) at wide and middle zoom. Duplicate (name, to) pairs. The template/athlete week-editor twins can be one "week editor" node at middle zoom, with two doors. Admin/trainer billing is one "billing" node with two doors. The three admin user lists are one node.

### Top 10 changes to the map, so the next reader understands the app faster
1. **Add a success outcome to every action, or an explicit "stay" outcome.** For example `arcs: [{ to: trainer-payment, kind: stay }]` on the 48 actions that have none (19 error-only + 29 with no arcs). Today "stays" and "unknown" look the same.
2. **Tag each outcome arc with how it moves:** `via: redirect | navigate | revalidate | optimistic`. Also tag each action with `saves: optimistic | blocking | offline-queue`. That is the biggest gap for SPA vs server-round-trip behavior.
3. **Nest state-only controls under their `states`** on all screens, the same way `athlete-day` already does it. Give each state a `surface: modal | sheet | drawer | inline | tab | banner`.
4. **Model triggers for the 33 unreached states.** Add a door-outcome list on the `invite` door (valid/invalid/revoked/expired/used). Add `when:` on data states (`empty`, `week-complete`, `session-end` "after the last set is logged or skipped").
5. **Put a `when:` condition on arcs that branch at a control** (`Agregar` → picker *when no exact match*; `Sem` → template week *when not yet materialized*; `Volver` by origin). Also allow `visible_to:` or `when:` on a control (the "Panel de admin" row, "Renovar" only on expired invites).
6. **Fix the role contradictions.** Either add `admin` to `add-payment`, `set-membership-billing` and `delete-payment`, or remove the admin arcs. Remove or explain `trainer-athlete-stats` → `athlete-today`.
7. **Write down the domain model in one place** (in `appmap.yaml` or `sources/database.yaml` `what`): gym, trainer–athlete link (many-to-many), program template vs "personal program" vs materialized athlete week, enrollment, membership/fee cycle, invite lifecycle. "Personal program" is the concept I could least reconstruct.
8. **Repair the flows:** `program-a-week` (which editor?), `build-a-program` (add `create-program-week`), `follow-a-program` (add `materialize-program-session` → `athlete-day`), `train-a-day` (add `athlete-day.session-end`), `sign-in` (mark the role branches). Add flows for skip a day, reply to a note, assign a program, and impersonate, so that `trainer-athlete-week` and `admin-home` appear in some flow.
9. **Model the cross-role data effects** as `side-effect` arcs, which the schema already has: `submit-session-feedback` / `skip-session` → `trainer-athlete-dashboard` (alert), `update-set-coach-notes` → `athlete-stats` (coach reply card), `add-payment` → `athlete-coach` / overdue banner, `assign-program-to-athlete` → `athlete-today`. Today the trainer and athlete halves look like two separate apps.
10. **Refresh the `features/` text and fill the gaps:** fix the `reach`/`what` drift listed above, add `feature` to `athlete-today`, `admin-home`, `trainer-athlete-stats` and `create-exercise`, and add `what` to the 29 actions that have only a title (especially `add-payment`, `create-exercise`, `delete-block`, `revoke-trainer-invite`, `admin-link-trainer-athlete`: what are the inputs and the rules?). Also add the controls that are visible in pictures but not in the YAML (tabs, "Copiar link", search and filters, week prev/next, block tabs), or mark them as client-only.
