# Bloc, as told by its AppMap only

Source: `.map/` under `scratchpad/maponly-r2/` (appmap.yaml, control.yaml, 5 surfaces, 12 zones, 20 features, 29 flows, 19 modules, 2 sources, 127 nodes, 34 pictures). I read every YAML file. I read `docs/SCHEMA.md` lines 126-183 for field meanings, and grepped it for others. I did not open any code.

Pictures: I looked at 24 of the 34.
- **Viewed:** athlete-today, athlete-day, athlete-week, athlete-stats, athlete-profile, athlete-coaches, athlete-coach, athlete-programs, invite, trainer-athletes, trainer-athlete-dashboard, trainer-athlete, trainer-athlete-week, trainer-athlete-stats, trainer-program, trainer-programs, trainer-program-week, trainer-payment, trainer-payments, trainer-invites, trainer-exercises, admin-home, admin-user, admin-invites.
- **Not viewed:** login, trainer-program-new, trainer-not-found, admin-admins, admin-athletes, admin-trainers, admin-exercises, admin-pair-payments, admin-design, admin-not-found.

Notation used in section 3:
- `[S]` screen (has an address), `[St]` a state of a screen (same address, same page), `[A]` action node (`kind: action`; server action, route or job), `[M]` message node.
- Transition words come **only** from the `what` text: `redirect(server)` = the map says "server redirect"; `nav(client)` = "client navigation" / "the client opens"; `in place` = "reloads/refreshes in place", "the window closes", "stays"; `optimistic` = "changes at once, before the server answers"; `unknown` = the map is silent.
- When I say "inferred", the map does not state it.

---

## 1. The app in 5 lines

1. Bloc is a Spanish-language workout-coaching web app (`appmap.yaml` description; UI strings in arcs are Spanish).
2. **Trainers** (desktop "Coach Studio" sidebar in the pictures) write weekly programs: reusable gym **program templates** and a per-athlete **personal program**; they edit week grids of blocks/exercises/sets (`features/program-library.yaml`, `features/week-programming.yaml`).
3. **Athletes** (phone UI with a 3-tab bottom bar: Entrenar / Progreso / Perfil) pick a day on **Hoy**, which copies ("materializes") a program day into their calendar, then log sets by tap / double-tap / long-press, offline-capable, and give end-of-day feedback (`features/workout-day.yaml`, `nodes/materialize-program-session.yaml`).
4. The loop closes on the trainer **Panel**: skips, high RPE and notes become alerts that the trainer reads, replies to, and acts on by editing the athlete week (`nodes/trainer-athlete-dashboard.yaml`, `flows/reply-to-a-note.yaml`, `flows/edit-an-athlete-week.yaml`).
5. Around the loop: invite-only accounts (no sign-up, no email; links are shared by hand), a 3-athlete slot limit per trainer, manual payment records (no money moves), and an **admin** back office for users, invites, global exercises, pair payments and "see the app as a user" (`sources/database.yaml`, `features/session-auth.yaml`, `surfaces/admin.yaml`).

---

## 2. Users and what each can do

How I know: the `audiences` on surfaces (`surfaces/*.yaml`), the `roles` on nodes (SCHEMA line 138: "the users that have this node. None: everyone has it"), and the door-check actions `nodes/check-*.yaml` (where each role is sent).

### 2.1 Signed-out visitor (not an audience in `appmap.yaml`, but real)
Only two nodes have doors with no session check and no `roles`: `nodes/login.yaml` (door `check-signed-out`) and `nodes/invite.yaml` (door `check-invite`, `single_use: true`).
- Log in with email + password (`nodes/log-in.yaml`). Rate limit: 10 tries / 15 min per email.
- Open an invite link: make an account (name + password) or, for an existing account and a trainer invite, confirm with password only (`invite.existing-account`) (`nodes/accept-invite.yaml`).
- Cannot sign up, reset a password, or receive email (`features/session-auth.yaml`, `nodes/login.yaml`).

### 2.2 Athlete (`surfaces/athlete.yaml`, nodes with `roles: [athlete, admin]`)
- Hoy: continue an open coach day, start (`Entrenar`) or skip (`Saltear`) a day of a followed program (`nodes/athlete-today.yaml`, `nodes/materialize-program-session.yaml`).
- Day: log sets (tap, tap on exercise, EMOM Completar/Desmarcar), skip sets (long press), edit real values (double tap), change the exercise, use set timer and rest clock, skip/recover a day or a week, send end-of-day feedback (`nodes/athlete-day.yaml` and its actions).
- Work offline for set changes (queue of at most 200, dropped after 48 h) (`nodes/sync-outbox.yaml`).
- See a week (`nodes/athlete-week.yaml`) and progress: Resumen / Cuerpo / Calendario (`nodes/athlete-stats.yaml`).
- Perfil (read-only), Mis entrenadores (coaches + payment status, accept pending coach invites), one coach (fee + payments read-only, leave the coach), Programas (follow / unfollow published gym programs), log out (`nodes/athlete-profile.yaml`, `athlete-coaches.yaml`, `athlete-coach.yaml`, `athlete-programs.yaml`).
- Cannot: edit profile, pay in the app (`features/athlete-profile.yaml`), stop the coach-written personal program (`nodes/unfollow-program.yaml`).

### 2.3 Trainer (`surfaces/trainer.yaml`, nodes with `roles: [trainer]`)
- Atletas: weekly roster summary + searchable list (`nodes/trainer-athletes.yaml`).
- Per athlete, 3 tabs: Panel (alerts, calendar, body map, prescribed vs done, reply to notes, mark alerts seen/restore), Programa (weeks overview, athlete profile, add weeks), Progreso (completion, adherence, PRs) (`nodes/trainer-athlete-dashboard.yaml`, `trainer-athlete.yaml`, `trainer-athlete-stats.yaml`).
- Week editor for an athlete calendar week and for a template week (same editor): sets, notes, rest, blocks, EMOM, exercise picker, reorder, replace, delete; change week start date (athlete weeks only) (`nodes/trainer-athlete-week.yaml`, `nodes/trainer-program-week.yaml`).
- Programas: create, edit/publish, archive, add/copy/delete template weeks, assign to a linked athlete, remove an athlete (`nodes/trainer-program*.yaml`).
- Biblioteca: own exercise library, create/edit, bulk type change, no delete (`nodes/trainer-exercises.yaml`).
- Pagos: gym fee + currency, per-athlete fee and payments, CSV export (`nodes/trainer-payments.yaml`, `trainer-payment.yaml`, `export-payments-csv.yaml`).
- Invitaciones: invite by email, share link, revoke; 3 slots (`nodes/trainer-invites.yaml`).
- Log out only from the desktop sidebar: "on a phone the trainer cannot log out" (`nodes/trainer-athletes.yaml`).

### 2.4 Admin (`surfaces/admin.yaml`, nodes with `roles: [admin]`)
- Inicio: role counts, up to 5 pending invites (`nodes/admin-home.yaml`).
- Users: lists of Trainers / Atletas (server search) / Admins (no search; only via `?role=admin` from Inicio), user page: edit name/email/role, link/unlink trainer-athlete (also link an admin as an athlete), open pair payments, "Ver como este usuario" (`nodes/admin-*.yaml`, `admin-link-trainer-athlete.yaml`).
- Invites: create (athlete or trainer, never admin), copy link, renew expired, revoke (also trainer-made invites) (`nodes/admin-invites.yaml`).
- Global exercise library: create, edit inline, delete with inline confirm (`nodes/admin-exercises.yaml`).
- Pair payments: same component and actions as the trainer (`nodes/admin-pair-payments.yaml`).
- Design system page, typed URL only (`nodes/admin-design.yaml`).
- **Also all athlete things**: `check-athlete` lets an admin pass (`nodes/check-athlete.yaml`), every athlete node has `roles: [athlete, admin]`, admin menus have "Mi perfil → athlete-profile", and Perfil shows "Panel de admin" only to admins (`nodes/athlete-profile.yaml`).
- **Not trainer things**: `check-trainer` sends an admin to `/`; "Only 'see the app as a user' lets an admin into the trainer app" (`nodes/check-trainer.yaml`).

### 2.5 Developer (implicit; not an audience)
`features/admin-design-system.yaml` and `features/component-previews.yaml` are `internal: true`. `/preview` is open to **any** signed-in role (`surfaces/previews.yaml`, `nodes/check-session.yaml`); the week-editor and dashboard previews call real server actions with fake ids, which fail (`features/component-previews.yaml`).

### 2.6 Admin while impersonating (a mode, not a role)
After `start-impersonate`, "All checks then see the role of the user"; a red banner with "Salir" shows "on every page" (`nodes/start-impersonate.yaml`, `nodes/stop-impersonate.yaml`). Log out in this mode also ends the admin session (`nodes/log-out.yaml`).

### 2.7 Where the map is silent or ambiguous about who can do what
- **`roles` on actions vs UI reach.** `create-exercise` and `update-exercise` have `roles: [trainer, admin]`, but no admin screen has an arc to them and admins cannot open the trainer app. SCHEMA says arcs "read their lock" from `roles`. So does `roles` mean "the server permits" or "the UI offers"? Unresolved. Same for `add-payment`, `delete-payment`, `set-membership-billing`, `set-gym-billing` (`roles: [trainer, admin]`): the admin reaches the first three via `admin-pair-payments`, but no admin screen reaches `set-gym-billing`.
- **Gym roles.** Payments say "an admin, or any active owner or coach of the gym" (`nodes/add-payment.yaml`, `set-gym-billing.yaml`), and `sources/database.yaml` says "the gym has one coach or a coach assignment for the pair". The map never shows how a second trainer becomes a coach of a gym, or a screen for gym membership. Can two trainers share a gym's programs? Unknown.
- **Admin as athlete.** An admin can be linked as an athlete (`admin-link-trainer-athlete.yaml`), uses the athlete app on its own data, and appears in a trainer roster (the `trainer-athletes.png` and `athlete-coaches.png` pictures suggest this). Can an admin accept a trainer invite link while signed out? `accept-invite` refuses "a trainer account, or an admin invite" but says nothing about an admin account. Unknown.
- **Signed-out vs signed-in on `/invite/:token`.** The page shows the form to a signed-in person, but the action refuses (`nodes/check-invite.yaml`). Which message the person sees is not given.
- **Trainer slot counting.** "Each linked athlete and each open invite takes one" (`nodes/trainer-invites.yaml`). Does an expired invite count? `admin-extend-invite` "does not check the trainer slots", which suggests expired ones do not count (inferred).
- **Shared screens.** The pair-payments page is "the same component" for trainer and admin (`trainer-payment.yaml`, `admin-pair-payments.yaml`) but they are two nodes. The two week editors are "the same editor" (`trainer-program-week.yaml`) but they are two nodes with duplicated arc lists. Previews are shared by all roles.
- **Stop-impersonate has no `roles`** (correct, since the session can be any role), but its "Salir" arc exists only on `athlete-today`. There is no arc to it from trainer or admin screens, although the prose says the banner shows "on every page".

---

## 3. Flows

### 3.1 accept-a-coach-invite — Accept a coach invite in the app (`flows/accept-a-coach-invite.yaml`)
- **Who:** athlete (and admin: `accept-pending-trainer-invite` has `roles: [athlete, admin]`).
- **Entry:** `[S] athlete-profile` (`/me`, door `check-athlete`), from the bottom-bar Perfil tab.
- **Steps:**
  1. `[S] athlete-profile`, then row "Mis entrenadores": page change to `/me/coaches` (server or client: unknown).
  2. `[S] athlete-coaches`: open trainer invites for the account's email show on top, each with "Aceptar y vincular" (`nodes/athlete-coaches.yaml`).
  3. cta "Aceptar y vincular": `[A] accept-pending-trainer-invite` (server action, no password). `in place`: "The page reloads in place, and the coach moves to 'Vinculados'". Side effect: the athlete shows in the trainer's `trainer-athletes`.
- **Happy path end:** `athlete-coaches`, with the coach in Vinculados.
- **Errors:** `athlete-coaches.invite-error` (the card shows an error): invite for another email, not pending, expired, or the coach has 3 linked athletes (`nodes/accept-pending-trainer-invite.yaml`).
- **Could not tell from the map:**
  - Is "reloads in place" a full reload or a data refresh?
  - Does accepting create a gym membership and a personal program, as `admin-link-trainer-athlete` does? The map does not say.
  - Is there a confirm step? (None is shown.)
  - The success outcome has no arc. The action has arcs only for the error and the side effect.
- **Confidence:** high for the path, medium for the data effects.

### 3.2 add-an-exercise — Add an exercise (`flows/add-an-exercise.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-exercises` (`/trainer/exercises`, door `check-trainer`), menu "Biblioteca".
- **Steps:**
  1. `[S] trainer-exercises`.
  2. cta "Nuevo": `[St] trainer-exercises.new-exercise` ("the editor window is open"; a modal, inferred from "window").
  3. "Crear" (Nombre, Tipo de movimiento, Instrucciones, Video, Grupos musculares, Etiquetas): `[A] create-exercise` (server). `in place`: "the window closes and the list refreshes in place".
- **Happy path end:** `trainer-exercises` with the new row.
- **Errors:** `trainer-error`: "the trainer error screen replaces the page and shows no reason" (`nodes/create-exercise.yaml`).
- **Could not tell from the map:**
  - Which fields are required? Are duplicate names refused?
  - On an error, does the typed form data get lost? (Inferred yes: the page is replaced.)
  - Why does `create-exercise` list `admin` in `roles`?
  - The arcs `create-exercise → add-exercise-to-block / replace-exercise` apply only from the week-editor picker. The map does not tag which arc applies from which origin.
- **Confidence:** high.

### 3.3 assign-a-program — Assign a program (`flows/assign-a-program.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-programs` (`/trainer/programs`), menu "Programas".
- **Steps:**
  1. `[S] trainer-programs`, row "Programa": `[S] trainer-program` (`/trainer/programs/:programId`, door `open-trainer-program`; an archived or other-gym program goes to `trainer-not-found`; a personal program redirects to `trainer-athlete`).
  2. button "Asignar a un atleta": `[St] trainer-program.enroll` ("the assign window is open", a modal, inferred). It lists only linked athletes that do not follow the program.
  3. "Asignar" (Atleta): `[A] assign-program-to-athlete` (server). `in place`: "The window closes and the list shows the athlete". Side effect: `athlete-today`.
- **Happy path end:** `trainer-program` with the athlete in the Atletas section. The athlete sees the program on Hoy, and nothing is copied until they pick a day.
- **Errors:** `trainer-program.enroll-error`: the athlete already has the program or is not linked.
- **Could not tell from the map:**
  - The flow says "The program must have weeks". The UI enforces this by hiding the Atletas section when there are no weeks (`trainer-program.yaml`). Does the server check it? (The action text names only the two failures above.)
  - The server does not check that the program is published. Is that intended?
  - The enrollment starts "from the Monday of the current week". Can the trainer pick another start?
  - Is an assigned program the same thing as a "followed" program for `check-today`? (Inferred yes, but not stated.)
  - Is the athlete told about the assignment? (No message node, so inferred no.)
- **Confidence:** medium-high.

### 3.4 build-a-program — Build a program (`flows/build-a-program.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-programs`, cta "Nuevo" (or "Crear programa" in the empty state).
- **Steps:**
  1. `[S] trainer-programs`, cta "Nuevo": `[S] trainer-program-new` (`/trainer/programs/new`).
  2. "Crear y armar semanas" (Nombre, ¿Cómo lo vas a usar?, Duración, Notas): `[A] create-program` (server), then `nav(client)` to `trainer-program` ("Then the client opens the program page").
  3. `[St] trainer-program.no-weeks` ("Armá la primera semana"; the only card, with no Atletas section).
  4. "Crear semana" (¿Cuántos días esta semana?): `[A] create-program-week` (server), then `nav(client)` to `trainer-program-week`. Each day gets block A.
  5. `[S] trainer-program-week` (`/trainer/programs/:programId/week/:weekNumber`).
  6. (optional) "Agregar" with typed text: `[A] add-exercise-to-block`. `in place`: "The page reloads its data". This is an immediate save, not an autosave.
- **Happy path end:** the template week editor of week 1.
- **Errors:** `trainer-program-new.form-error` (empty or long name, mesocycle with no week count); `trainer-program.new-week-error` (week exists, program not found); `trainer-error` for editor actions.
- **Could not tell from the map:**
  - Is a new program published by default? Publishing exists only in the Editar dialog (`update-program`). Inferred: not published.
  - Which week number does "Crear semana" make: always the next one? Can weeks be skipped?
  - For a 4-week mesocycle, can you make a 5th week?
  - The flow says "The editor autosaves each change". The node text says only set values, notes and rest autosave, and other controls "save at once and reload the page". Slight contradiction.
- **Confidence:** high.

### 3.5 change-an-exercise — Change an exercise (`flows/change-an-exercise.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-day` (`/:week/:day`, door `check-day`), the "…" menu of an exercise.
- **Steps:**
  1. `[S] athlete-day`.
  2. button "Hice otro ejercicio…": `[St] athlete-day.substitute` ("¿Qué hiciste en su lugar?"; modal, sheet or inline: unknown).
  3. row "Ejercicio": `[A] substitute-exercise` (server). It is **not optimistic** and not queued offline. After the server answers, "the day reloads its data and the card shows 'en vez de <planned exercise>'" (`in place`).
  4. To undo: button "Volver al prescrito" on the day: same action.
- **Happy path end:** `athlete-day` with the new name on the card.
- **Errors:** `athlete-day.save-error` ("No se pudo guardar"); the exercise is not in the coach, gym or global libraries.
- **Could not tell from the map:**
  - The "…" menu itself is not a state. The arc goes straight from `athlete-day` to `substitute`.
  - The search input of the picker is not modeled as `inputs`.
  - Do sets already logged stay on the new exercise?
  - Does the coach get an alert? (No side-effect arc.)
  - What does the athlete see when offline? (Inferred: `save-error`.)
- **Confidence:** medium-high.

### 3.6 edit-a-global-exercise — Edit or delete a global exercise (`flows/edit-a-global-exercise.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-exercises` (`/admin/exercises`), menu "Ejercicios".
- **Steps:**
  1. `[S] admin-exercises`. Search, type chips and muscle chips are links that reload with `?search=`, `?type=`, `?muscle=` (`[St] filtered`, server render).
  2. button "Editar": `[St] admin-exercises.edit` ("The row changes to an edit form", inline).
  3. "Guardar": `[A] admin-update-exercise` (server). `in place`: "The row closes and the list reloads in place".
  4. (optional) "Eliminar": `[St] confirm-delete` (inline "Confirmar" / "No").
  5. (optional) "Confirmar": `[A] admin-delete-exercise`. `in place`: the list reloads.
- **Happy path end:** `admin-exercises`.
- **Errors:** `admin-exercises.error` (banner above the list): the exercise does not exist; for delete, a workout uses it or a trainer has a copy.
- **Could not tell from the map:**
  - Update does not check duplicate names, but create does (`admin-create-global-exercise`). Is the asymmetry intended?
  - The server accepts trainer-owned exercise ids for update and delete. The map flags this, but there is no decision or owner note.
  - "One form or row edit is open at a time": what happens to unsaved edits when another opens?
- **Confidence:** high.

### 3.7 edit-an-athlete-week — Edit an athlete week (`flows/edit-an-athlete-week.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-athletes` (`/trainer/athletes`, trainer home).
- **Steps:**
  1. `[S] trainer-athletes`, row "Atleta": `[S] trainer-athlete-dashboard` (Panel tab; door `check-coaches-athlete`).
  2. Either the alert row "Atención" or "Abrir sesión": `[S] trainer-athlete-week` directly. Or (optional) the "Programa" tab: `[S] trainer-athlete`, then a "Sem"/"Día" header to `trainer-athlete-week`. That header opens the **template** editor instead "while the athlete calendar has fewer days than the template" (`trainer-athlete.yaml`).
  3. `[S] trainer-athlete-week` (`/trainer/athletes/:athleteId/week/:weekNumber`, door `check-trainer`).
  4. Restar / Sumar, typing in a cell, or the set drawer ("Serie", `[St] set-drawer`, then "Listo"): `[A] update-sets`. `optimistic` with autosave. The status line shows 'Guardando...' and then 'Guardado'.
- **Happy path end:** stays on the week editor.
- **Errors:**
  - `trainer-athlete-week.save-error` ("Error al guardar — reintentando"; 2 more tries) for autosaved fields.
  - `trainer-error` for the immediate controls.
  - `trainer-not-found` for a bad week, an unlinked athlete or an empty week. This one is **in prose only**: the door action `check-trainer` has no arc to it.
- **Could not tell from the map:**
  - What happens after the 2 retries fail? Is the change lost, does the banner stay, can the user leave?
  - Which week or day does an alert row open (deep link, `?day=`)?
  - If the athlete has already logged sets, does the trainer edit change the prescribed values only or the logged values too?
  - What is the autosave delay? Is there a conflict if the athlete logs at the same time?
- **Confidence:** medium.

### 3.8 edit-pair-payments — Edit the payments of a pair (`flows/edit-pair-payments.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-user` (`/admin/users/:id`), button "Pagos" on a linked trainer or athlete row.
- **Steps:**
  1. `[S] admin-user`, "Pagos": `[S] admin-pair-payments` (`/admin/payments/:trainerId/:athleteId`, door `check-admin-pair`).
  2. (optional) "Editar": `[St] edit-billing` (inline "in the card"). "Guardar" first validates in the browser (failure goes to `form-error`), then `[A] set-membership-billing`. `in place`: "The card goes back to view mode".
  3. cta "Agregar pago": `[St] add-payment` ("window", a modal, inferred). "Guardar pago" validates in the browser, then `[A] add-payment` (Mes, Monto, Fecha de pago, Notas). `in place`: "The window closes and the list refreshes in place". Side effects: `athlete-coach` and `athlete-day` (overdue banner).
- **Happy path end:** `admin-pair-payments`.
- **Errors:**
  - `admin-pair-payments.form-error` (banner at the top): the athlete is not in the gym, or the month is before the membership start.
  - `admin-not-found`: a user is missing, or there is no active membership (from the door).
  - Delete payment ("Opciones del pago", then "Eliminar", then "Confirmar eliminar", then `delete-payment`) goes to `admin-error` on failure.
- **Could not tell from the map:**
  - Which gym is used when the trainer belongs to more than one?
  - What currency does a custom fee use (the gym's, inferred)?
  - Does a second payment for the same month replace the first silently? (Yes per `add-payment`, but is the user warned?)
  - The admin cannot set the gym fee anywhere (no arc to `set-gym-billing`).
- **Confidence:** high.

### 3.9 follow-a-program — Follow a program (`flows/follow-a-program.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-profile`, row "Programas".
- **Steps:**
  1. `[S] athlete-profile`, row "Programas": `[S] athlete-programs` (`/me/programas`).
  2. "Seguir": `[A] follow-program` (server). `in place`: "The list reloads in place, and the button changes to 'Dejar de seguir'".
  3. The user goes to Hoy by the bottom bar ("Entrenar" menu arc): `[S] athlete-today`. The flow has no arc from the action to Hoy; the user walks there.
  4. "Entrenar" on a program day: `[A] materialize-program-session` (server; copies the day into this week's calendar), then `nav(client)` to `athlete-day`.
  5. `[S] athlete-day`.
- **Happy path end:** the new day at `/:week/:day`.
- **Errors:** `athlete-programs.follow-error` (no program, not a member); `athlete-today.pick-error` (not following, archived, day done, this week already has 7 days).
- **Could not tell from the map:**
  - What start date does a follow get? An assign uses "the Monday of the current week"; a follow is not stated.
  - Which program days are "open"? Is the order forced (day 1 before day 2)?
  - If a day was copied but not finished, does "Entrenar" open it again or make a duplicate? (Only "the day is done" is a failure.)
  - What does "the week of today" mean near a week boundary?
  - Can the athlete follow programs from 2 gyms at once? (Inferred yes: "a card for each followed program".)
- **Confidence:** medium.

### 3.10 impersonate-a-user — See the app as a user (`flows/impersonate-a-user.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-athletes` (or trainers / admins), then a user row.
- **Steps:**
  1. `[S] admin-athletes`, row: `[S] admin-user`.
  2. "Ver como este usuario" (hidden on your own page): `[A] start-impersonate` (server; writes a log line, not a DB row). `redirect(server)` to the role home: `athlete-today` (`/`, then `check-today`), `trainer-athletes` or `admin-home`.
  3. Browse as the user; a red banner "Viendo como …" with "Salir" shows.
  4. "Salir": `[A] stop-impersonate`, then `redirect(server)` to `/admin`, which is `admin-home`.
- **Happy path end:** `admin-home` with the admin session back.
- **Errors:** `admin-user.form-error` (yourself, or already impersonating). Log out while impersonating "also signs the admin out" (`log-out.yaml`).
- **Could not tell from the map:**
  - "Salir" is an arc only on `athlete-today`. How is it drawn on trainer or admin pages?
  - Can the admin make changes while impersonating? (Inferred yes, since all checks see the user's role.) Are those changes marked as the admin's?
  - Is there a confirm before impersonating? (None shown.)
  - How long does the impersonated session last?
  - The flow is linear and shows only the athlete case.
- **Confidence:** medium-high.

### 3.11 invite-a-user — Invite a user (`flows/invite-a-user.yaml`)
- **Who:** admin (creates the invite); the invitee is a signed-out visitor.
- **Entry:** `[S] admin-invites` (`/admin/invites`), menu "Invitaciones", or "Crear invitación" on Inicio.
- **Steps:**
  1. (optional) `[S] admin-home`, "Crear invitación": `[S] admin-invites`.
  2. cta "Crear invitación" (Email, Rol: Atleta or Trainer): `[A] admin-create-invite` (server). `in place`: "The email field clears, and the list refreshes in place with the new row".
  3. "Copiar link": clipboard only, "calls no server". **There is no arc for it.** The admin shares the link outside the app.
  4. The invitee opens `/invite/:token`: `[S] invite` (door `check-invite` picks the state).
  5. "Aceptar invitación" (Nombre, Contraseña): `[A] accept-invite` (server). It makes the account, signs the person in, then `redirect(server)` to `/`.
  6. `[S] athlete-today`, whose door `check-today` sends the user on: a trainer to `/trainer/athletes`; an athlete with no days to `/week` (inferred from `check-today`).
- **Happy path end:** athlete: `/week` empty state ("Aún no tenés entrenamientos"), since an admin-invited athlete has no trainer. Trainer: `trainer-athletes` empty state.
- **Errors:**
  - `admin-invites.form-error`: a pending, unexpired invite with the same email and role, or the email already has a user.
  - `invite.invalid`, `invite.revoked`, `invite.expired`, and `invite.used` (with an "Inicia sesión" link).
  - `invite.form-error` from the accept.
- **Could not tell from the map:**
  - The flow ends at `athlete-today` even for a trainer invite. Flows have no per-role branch.
  - What are the password rules? Is the name required?
  - Does accepting a trainer invite create the trainer's gym now or later? (`sources/database.yaml` says "the first time the app needs it".)
  - Is the admin told when the invite is used?
- **Confidence:** medium-high.

### 3.12 invite-an-athlete — Invite an athlete (`flows/invite-an-athlete.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-invites` (`/trainer/invites`), menu "Invitaciones".
- **Steps:**
  1. `[S] trainer-invites`: slot card ("3 / 3"); at 3 the button reads "Sin slots disponibles" (picture).
  2. cta "Invitar" (Email): `[A] create-trainer-invite` (server). The list shows the invite and the slot count goes up (`in place`, inferred).
  3. "Copiar link" or "Compartir": `[M] trainer-invite-message` (`channel: other`). Copy to clipboard, or the phone share sheet, or WhatsApp as a fallback. Fixed text plus the link, whose arc leads to `invite`.
- **Happy path end:** `trainer-invites` with a pending row. The athlete continues in flow 3.18.
- **Errors:** `trainer-invites.form-error`: slot limit; the email has an open invite from any trainer; the email is a trainer account or already this trainer's athlete. "Revocar" leads to `revoke-trainer-invite`, which goes to `trainer-error` on failure.
- **Could not tell from the map:**
  - Does "Copiar link" call the server? (For the admin, it does not.)
  - Does an expired invite still hold a slot? Can a trainer renew one (no action exists)?
  - Is the trainer told when the athlete accepts? (Only a side-effect arc to `trainer-athletes`.)
- **Confidence:** high.

### 3.13 join-with-an-account — Add a coach to an account (`flows/join-with-an-account.yaml`)
- **Who:** an existing user, signed out, with a trainer invite. The flow starts at a state node.
- **Entry:** `[St] invite.existing-account` ("Confirmá tu cuenta") at `/invite/:token`, chosen by `check-invite` when the email has an account.
- **Steps:**
  1. `[St] invite.existing-account`.
  2. cta "Confirmar y vincular" (Contraseña): `[A] accept-invite` (server; password check, then link to the trainer, then sign in). `redirect(server)` to `/`.
  3. `[S] athlete-today`, and from there `check-today` decides.
- **Happy path end:** athlete home.
- **Errors:** `invite.form-error`: wrong password; a trainer account; an admin invite; signed in; trainer full; the invite used, revoked or expired.
- **Could not tell from the map:**
  - What exact message does a signed-in person see? Does the UI point them to Mis entrenadores?
  - Does linking create a gym membership or a personal program?
  - Can an admin account use this path?
- **Confidence:** medium-high.

### 3.14 leave-a-coach — Leave a coach (`flows/leave-a-coach.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-profile`, then "Mis entrenadores", then a coach row.
- **Steps:**
  1. `[S] athlete-profile`, then `[S] athlete-coaches`, then row "Entrenador".
  2. `[S] athlete-coach` (`/me/coaches/:trainerId`, door `check-coach`).
  3. button "Dejar de seguir": `[St] leave-confirm` ("¿Dejar de seguir a este entrenador?"; a dialog, inferred).
  4. cta "Dejar de seguir": `[A] leave-trainer` (server), then `nav(client)` to `/me/coaches`. Side effect: the athlete leaves the trainer's `trainer-athletes`.
- **Happy path end:** `athlete-coaches`.
- **Errors:** `app-error` (the root error page, which reports to Sentry); `athlete-coach.not-found` for an unknown or unlinked coach.
- **Could not tell from the map:**
  - `leave-trainer` uses `src/lib/gym/unlinkPair.ts`, like the admin unlink (inferred shared code). Is the membership suspended here too?
  - What happens to the personal program, the active enrollments, and copied days not started?
  - Is the trainer slot freed? (Inferred yes.)
- **Confidence:** high.

### 3.15 link-a-trainer-and-athlete — Link a trainer and an athlete (`flows/link-a-trainer-and-athlete.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-trainers` (`/admin/trainers`), then a trainer row.
- **Steps:**
  1. `[S] admin-trainers`, row: `[S] admin-user` (the trainer).
  2. "Vincular" on a person with no link: `[A] admin-link-trainer-athlete` (server). It makes the trainer's gym if missing, an active membership, the coach link and a personal program. It skips the 3-slot limit. `in place`: "The person moves to the linked list".
  3. (optional) "Pagos": `[S] admin-pair-payments`.
- **Happy path end:** `admin-user` with the link.
- **Errors:** `admin-user.link-error` (the trainer is not a trainer, or the athlete is a trainer). The reverse, "Quitar" (`admin-unlink-trainer-athlete`, no confirm), goes to `admin-error` on failure.
- **Could not tell from the map:**
  - Is the "offer" list every unlinked user, with no search? It could be long.
  - What billing start date does the new membership get?
  - Does linking change the athlete's Hoy right away (personal program with no weeks)?
- **Confidence:** high.

### 3.16 manage-a-user — Manage a user (`flows/manage-a-user.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-athletes` or `admin-trainers` (menu), or a count tile on Inicio.
- **Steps:**
  1. (optional) `[S] admin-home`, tile: `[S] admin-athletes` (server search with `?search=`).
  2. row: `[S] admin-user`.
  3. cta "Guardar" (Nombre, Email, Rol): `[A] admin-update-user` (server), then `[St] admin-user.saved` ("Guardado.", page data reloads, `in place`).
- **Happy path end:** `admin-user.saved`. This is the only action in the map with an explicit success arc to a "saved" state.
- **Errors:** `admin-user.form-error`: duplicate email; changing your own role; the last admin; a user with links. The Rol select is locked in the UI for the last two.
- **Could not tell from the map:**
  - Does an email change affect that user's live session?
  - What happens to the data of an athlete who becomes a trainer (no links)?
- **Confidence:** high.

### 3.17 manage-exercises — Add a global exercise (`flows/manage-exercises.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-exercises`, from the menu or from "Nuevo ejercicio global" on Inicio.
- **Steps:**
  1. (optional) `[S] admin-home`, "Nuevo ejercicio global": `[S] admin-exercises`. The arc lands on the default state, not on `create`, so the form is probably not open yet (inferred).
  2. "+ Nuevo": `[St] create` (form above the list, inline; "Crear" is off while the name is empty).
  3. cta "Crear" (Nombre, Tipo, Instrucciones, Grupos musculares, Tags, URL de video): `[A] admin-create-global-exercise`. `in place`: "The form closes and the list reloads in place".
- **Happy path end:** `admin-exercises`.
- **Errors:** `admin-exercises.error`: empty name, duplicate global name, invalid video URL.
- **Could not tell from the map:** Does the Inicio button open the form directly (for example with a query parameter)?
- **Confidence:** high.

### 3.18 onboarding — Athlete onboarding (`flows/onboarding.yaml`)
- **Who:** trainer, then the athlete (signed-out visitor).
- **Entry:** `[S] trainer-invites`.
- **Steps:**
  1. The trainer makes the invite (as in 3.12), then shares it (`[M] trainer-invite-message`, optional).
  2. The athlete opens `/invite/:token`: `[S] invite` ("<trainer> te invitó como atleta", picture `invite.png`).
  3. "Aceptar invitación" (Nombre, Contraseña): `[A] accept-invite`, which makes the account, links the athlete to the trainer and signs in. `redirect(server)` to `/`. Side effect: `trainer-athletes`.
  4. `[S] athlete-today`, whose `check-today` (with no followed program and no days) does `redirect(server)` to `/week`.
  5. (optional) `[St] athlete-week.no-workouts` ("Aún no tenés entrenamientos", with "Ver mis entrenadores" and, only if the gym has published programs, "Ver programas").
- **Happy path end:** `/week` empty state.
- **Errors:** as in 3.11 and 3.12.
- **Could not tell from the map:**
  - **Key domain gap:** `program-a-week` says "Each linked athlete has a personal program, made when the trainer and the athlete link". `admin-link-trainer-athlete` says it makes one. `accept-invite` does not say so. If the accept makes a personal-program enrollment, is that a "followed program" for `check-today`? If yes, the athlete would see Hoy, not `/week`, which would contradict this flow.
  - Is the trainer told about the new athlete?
- **Confidence:** medium.

### 3.19 program-a-week — Program a week (`flows/program-a-week.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-athletes`, then an athlete, then the "Programa" tab.
- **Steps:**
  1. `[S] trainer-athletes`, row: `[S] trainer-athlete-dashboard` (Panel opens first).
  2. tab "Programa" (plain): `[S] trainer-athlete` (`/trainer/athletes/:athleteId`, door `open-athlete-program`).
  3. cta "Nueva semana": `[St] trainer-athlete.new-week` (a window, inferred). With no weeks, the page shows `[St] first-week` instead.
  4. "Crear semana" (¿Cuántos días esta semana?): `[A] create-program-week`, then `nav(client)` to the template editor. The alternative "Crear semana" with a copy option (Semana fuente, Atleta) runs `[A] copy-program-week`.
  5. `[S] trainer-program-week` (the personal program's template week; "Volver" returns to the athlete page).
  6. "Agregar": `[A] add-exercise-to-block` (`in place` reload).
- **Happy path end:** the template week editor. The athlete gets a copy when they pick the day on Hoy. After that, the Programa header opens the athlete-week editor.
- **Errors:** `trainer-athlete.new-week-error`; `trainer-error`; `trainer-athlete.unlinked` ("Sin entrenamientos") from the door.
- **Could not tell from the map:**
  - How do template week numbers map to calendar dates?
  - The picture `trainer-athlete.png` shows weeks 7-8 dated in November with full data, and `athlete-week.png` shows the athlete's own "Semana 8" already prescribed (0/22 done). Are these template weeks or calendar weeks? No action creates a calendar week directly, so this table probably mixes the two (inferred).
  - If the trainer edits the template after the athlete has copied a day, does the copy change? (The banner "Los cambios se aplican cuando el atleta elige el día en Hoy" suggests it does not.)
  - Hoy says "Seguí donde dejaste when a day of the coach is open". What is "a day of the coach" if every day comes from a template?
- **Confidence:** medium (the domain model is fuzzy).

### 3.20 record-a-payment — Record a payment (`flows/record-a-payment.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-payments` (`/trainer/payments`), menu "Pagos".
- **Steps:**
  1. `[S] trainer-payments` (overdue athletes first), row "Atleta": `[S] trainer-payment` (`/trainer/payments/:athleteId`).
  2. cta "Agregar pago": `[St] add-payment` ("window").
  3. "Guardar pago" (Mes, Monto, Fecha de pago, Notas): browser validation, then `[A] add-payment`. `in place`: the window closes, and the list and status refresh. Side effects: `athlete-coach` and `athlete-day` (overdue banner).
- **Happy path end:** `trainer-payment` with the new row.
- **Errors:** `trainer-payment.form-error` (banner at the top, "also when the Agregar pago window is open"); `trainer-not-found` for an athlete the trainer does not bill (prose only; the door `check-trainer` has no such arc).
- **Could not tell from the map:**
  - Is the amount pre-filled with the fee? Which months can be chosen?
  - Is the user warned before a same-month payment replaces the earlier one?
- **Confidence:** high.

### 3.21 renew-an-invite — Renew an invite (`flows/renew-an-invite.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-invites`, the Pendientes chip, then a row with "· vencida".
- **Steps:**
  1. `[S] admin-invites`. The chips and the search filter **in the browser only**; they are not modeled as states.
  2. "Renovar": `[A] admin-extend-invite` (server; new expiry 7 days from now; no slot check). `in place`: "The row refreshes in place and shows 'Copiar link' again".
- **Happy path end:** `admin-invites`.
- **Errors:** `admin-invites.form-error`: the invite is missing, not pending, or not expired.
- **Could not tell from the map:**
  - Is the token the same? (Inferred yes.)
  - Renewing a trainer invite can push that trainer over 3 slots. Is that intended?
- **Confidence:** high.

### 3.22 reply-to-a-note — Reply to an athlete note (`flows/reply-to-a-note.yaml`)
- **Who:** trainer.
- **Entry:** `[S] trainer-athletes`, then an athlete row (Panel).
- **Steps:**
  1. `[S] trainer-athlete-dashboard` (`/trainer/athletes/:athleteId/dashboard`).
  2. "Responder" (only on a note with no reply): `[St] reply` (the form opens **inline** under the alert; Cancelar or Escape closes it).
  3. "Enviar" (Tu respuesta): `[A] update-set-coach-notes`. The form closes and the row shows "Respondido" (`in place`). Side effects: `athlete-day` and `athlete-stats` (the reply shows on the set and on Progreso).
- **Happy path end:** Panel.
- **Errors:** `trainer-athlete-dashboard.reply-error`.
- **Could not tell from the map:**
  - Can a reply be edited or deleted?
  - Does replying also mark the alert as seen?
  - Is the athlete notified? (No message node, so inferred no.)
- **Confidence:** high.

### 3.23 revoke-an-invite — Revoke an invite (`flows/revoke-an-invite.yaml`)
- **Who:** admin.
- **Entry:** `[S] admin-invites`.
- **Steps:**
  1. "Revocar" (no confirm): `[A] admin-revoke-invite`. `in place`: the row shows no buttons.
  2. (optional) The invite link now shows `[St] invite.revoked`.
- **Happy path end:** `admin-invites`.
- **Errors:** `admin-error` replaces the page. This is not the form banner (`admin-revoke-invite.yaml`).
- **Could not tell from the map:** Does revoking a trainer-made invite free that trainer's slot? (Inferred yes.)
- **Confidence:** high.

### 3.24 see-progress — See progress (`flows/see-progress.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-stats` (`/stats`), bottom-bar Progreso.
- **Steps:**
  1. `[S] athlete-stats` (Resumen).
  2. (optional) tab "Cuerpo": `[St] body`.
  3. tab "Calendario": `[St] calendar`.
  4. a day row: `[St] day-detail`, and "Cerrar" goes back to the calendar.
  - Each tab, toggle and month arrow "is a link on the same page, and the server draws the page again". The states are therefore URL-addressed server renders, not client tabs.
- **Happy path end:** the calendar or the day detail.
- **Errors:** none modeled (the root `app-error` applies, by `app-error.yaml`).
- **Could not tell from the map:**
  - What are the query parameter names?
  - The month arrows and the toggles are not arcs.
  - Is the day detail a card on the page or a sheet?
  - "Ver el día" on Resumen opens which day?
- **Confidence:** medium-high.

### 3.25 sign-in — Sign in (`flows/sign-in.yaml`)
- **Who:** signed-out visitor, any role.
- **Entry:** `[S] login` (`/login`, door `check-signed-out`); the app `start` node.
- **Steps:**
  1. "Ingresar" (Email, Password): `[A] log-in`. It sets a 7-day cookie, then `redirect(server)` by role: athlete to `/`, trainer to `/trainer/athletes`, admin to `/admin`.
  2. Athlete: `[S] athlete-today`, and `check-today` may `redirect(server)` on to the next open day (`athlete-day`) or to `/week`.
- **Happy path end:** the role home.
- **Errors:** `login.wrong-credentials` (one message for both cases); `login.rate-limited`.
- **Could not tell from the map:**
  - Is there a return-to after a deep link?
  - The flow steps show only the athlete landing; the trainer and admin landings are in prose and in the `log-in` arcs.
  - A signed-in admin who opens `/login` lands on the athlete home, not on `/admin` (`check-signed-out.yaml`). That is inconsistent with the `log-in` behavior; is it intended?
- **Confidence:** high.

### 3.26 sign-out — Sign out (`flows/sign-out.yaml`)
- **Who:** all.
- **Entry:** `[S] athlete-profile`, "Cerrar sesión".
- **Steps:**
  1. "Cerrar sesión": `[A] log-out` (no checks), then `redirect(server)` to `[S] login`.
- **Happy path end:** `/login`.
- **Errors:** none ("always works").
- **Could not tell from the map:**
  - The flow says an admin logs out from Perfil, but every admin screen has a `Cerrar sesión` menu arc, and `admin-home.png` shows it in the sidebar.
  - Is the admin sidebar there on a phone? (`admin-home.yaml` mentions a phone header with only the avatar.)
  - A trainer on a phone cannot log out (`trainer-athletes.yaml`). Is that a known bug?
- **Confidence:** high.

### 3.27 skip-a-day — Skip a day or a week (`flows/skip-a-day.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-day`, the "Día" button.
- **Steps:**
  1. "Día": `[St] day-picker` ("Elegir Dia"; addressable with `?picker=open` per `check-day.yaml`; a drawer per the component name `DayPickerDrawer`, inferred).
  2. Hold a day: `[St] skip-day` ("¿Saltar Día?").
  3. "Saltar Día" (Motivo, Nota para tu entrenador): `[A] skip-session` (server; **not optimistic**, **not offline-queued**; the reason is required only in the form). `in place`: "the day picker stays open and reloads". Side effect: an alert on the coach Panel.
  4. (optional) Hold a week: `[St] skip-week`, then `[A] skip-week` (no reason).
  - Recover: hold a skipped day or week, then `unskip-day` / `unskip-week`, then the same actions.
- **Happy path end:** the day picker, still open.
- **Errors:** `athlete-day.skip-error`.
- **Could not tell from the map:**
  - Does a tap on a day row in the picker navigate on the client or the server?
  - Can past or future weeks be skipped?
  - `skip-week` has no side-effect arc to the coach Panel, unlike `skip-session`. Does the coach see it?
- **Confidence:** high.

### 3.28 skip-a-program-day — Skip a program day (`flows/skip-a-program-day.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-today`, "Saltear" on a program day.
- **Steps:**
  1. "Saltear": `[St] athlete-today.skip-day` ("¿Saltar Día?").
  2. "Saltar Día" (Motivo, Nota): `[A] materialize-program-session` (server; adds the day with all sets skipped). `in place`: "Hoy reloads in place".
- **Happy path end:** Hoy.
- **Errors:** `athlete-today.pick-error`.
- **Could not tell from the map:**
  - The flow says "The coach sees the reason as an alert", but `materialize-program-session` has no side-effect arc to `trainer-athlete-dashboard`.
  - Does a skipped program day count as "done" for the "Completaste este programa" state?
- **Confidence:** high.

### 3.29 train-a-day — Train a day (`flows/train-a-day.yaml`)
- **Who:** athlete (and admin).
- **Entry:** `[S] athlete-today`, cta "Continuar" (or `check-today` redirects straight to the day).
- **Steps:**
  1. `[S] athlete-day`. The block tabs and a swipe change `?block=N` "with no server call" (client-only).
  2. Tap a set or an exercise: `[A] log-sets`, `optimistic`. Offline, the change waits in the queue (`outbox-pending`).
  3. (optional) Double tap a set: `[St] set-edit` ("Serie" drawer). "Guardar" (Repeticiones, Peso, Duración, RPE, Nota) runs `[A] log-set-completing-previous` (not optimistic; "the drawer closes and the day reloads its data"; offline it queues and closes). Side effect: an alert on the Panel.
  4. When every set is done or skipped (not all skipped): `[St] session-end` ("¡Listo!") opens by itself.
  5. "Guardar" (¿Cómo estuvo?, RPE de la sesión, Nota) or "Ahora no": `[A] submit-session-feedback`. Both "close the day"; the dialog does not open again. Not queued offline. Side effect: the note goes to the Panel.
- **Happy path end:** `athlete-day` with the dialog closed (inferred; the map does not say where the user goes next).
- **Errors:**
  - `save-error` (the pills go back and a banner shows).
  - `set-edit-error` (the drawer stays open).
  - `outbox-dropped` (from `sync-outbox`: the server refused, or 48 h passed).
  - `session-end-error`.
  - `app-error` when the EMOM "Completar"/"Desmarcar" fails.
- **Could not tell from the map:**
  - After the feedback, does the app stay on the day or go to Hoy?
  - What does "close the day" mean in data terms? Can a closed day be edited again?
  - If all sets are skipped the dialog does not open. How does such a day close?
  - The rest timer ("Descanso") and the set timer are states with no exit arcs.
- **Confidence:** medium-high.

### Reconstructed flows (not in `flows/`, built from nodes and arcs)

**R1. Publish or edit a program** — *reconstructed*
- **Who:** trainer.
- **Entry:** `[S] trainer-program`, "Editar".
- **Steps:**
  1. "Editar": `[St] trainer-program.edit` ("Editar programa" window).
  2. "Guardar" (Nombre, Notas, "Publicado para los atletas del gym", "Se repite al terminar (evergreen)"): `[A] update-program`. `in place`: the window closes and the page refreshes. Side effect: `athlete-programs`.
- **Errors:** `trainer-program.edit-error`.
- **Could not tell from the map:**
  - What does "evergreen" do at the end of the program?
  - Does unpublishing affect athletes who already follow the program?
  - This is the gate for the whole athlete Programas page, and **no flow covers it**.
- **Confidence:** medium.

**R2. Archive a program** — *reconstructed*
- **Who:** trainer.
- **Steps:**
  1. `trainer-program`, "Archivar": `[St] archive` (confirm window).
  2. "Archivar": `[A] archive-program`, then `nav(client)` to `trainer-programs`.
- **Errors:** `archive-error`.
- **Effects:** enrollments stay active and the copies stay. `materialize-program-session` then fails with "the program is archived", so followers can no longer start its days (inferred).
- **Confidence:** medium-high.

**R3. Remove an athlete from a program** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-program`, "Quitar" (only on an active enrollment; no confirm): `[A] cancel-enrollment` (cancels the enrollment and deletes copied days not started). `in place`.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R4. Unfollow a program** — *reconstructed*
- **Who:** athlete.
- **Steps:** `athlete-programs`, "Dejar de seguir" (no confirm): `[A] unfollow-program`. `in place`; the copied days stay.
- **Errors:** `athlete-programs.follow-error`.
- **Confidence:** high.

**R5. Delete an athlete week** — *reconstructed*
- **Who:** trainer.
- **Steps:**
  1. `trainer-athlete-week`, "Más opciones": `[St] week-menu`.
  2. "Eliminar semana": `[St] confirm-delete-week` (an inline menu item).
  3. "Confirmar eliminar": `[A] delete-week`. It deletes this trainer's sessions in that week, **including the athlete's logged sets**. Then `nav(client)` to the next week, else the previous week, else `trainer-athlete`.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R6. Delete a template week** — *reconstructed*
- **Who:** trainer.
- **Steps:** the same menu pattern on `trainer-program-week`, then `[A] delete-program-week`, which also deletes copies not started. Then `nav(client)` to the next week, the previous week, or the program; for a personal program, to `trainer-athlete`.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R7. Copy a week** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-program.new-week` / `no-weeks`, or `trainer-athlete.new-week` / `first-week`. "Crear semana" with a copy source (Semana fuente, Atleta) runs `[A] copy-program-week`, then `nav(client)` to `trainer-program-week`.
- **Errors:** `trainer-program.new-week-error` / `trainer-athlete.new-week-error`.
- **Could not tell from the map:** how one form decides between "empty" and "copy". (`trainer-athlete.yaml` hints at a "Semana vacía" option.)
- **Confidence:** medium.

**R8. Set the gym fee and export payments** — *reconstructed*
- **Who:** trainer.
- **Steps:**
  1. `trainer-payments`, "Guardar" (Cuota mensual, Moneda ARS/USD): browser check, then `[A] set-gym-billing`. "Guardado" shows and the list refreshes in place.
  2. "Exportar CSV": `[A] export-payments-csv`. This is a route (`/trainer/payments/export`) that downloads a file; the page stays. A non-trainer gets a 401.
- **Errors:** `trainer-payments.fee-error`.
- **Could not tell from the map:** With several gyms, are there several fee forms? ("the monthly fee of each gym".)
- **Confidence:** medium-high.

**R9. Delete a payment** — *reconstructed*
- **Who:** trainer or admin.
- **Steps:** `trainer-payment` / `admin-pair-payments`, "Opciones del pago": `[St] payment-menu`, then "Eliminar": `[St] confirm-delete` ("Confirmar eliminar"), then `[A] delete-payment`. `in place`.
- **Errors:** `trainer-error` / `admin-error`.
- **Confidence:** high.

**R10. Revoke a trainer invite** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-invites`, "Revocar" (no confirm): `[A] revoke-trainer-invite`, which frees the slot. `in place`.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R11. Edit a library exercise; change the type of many** — *reconstructed*
- **Who:** trainer.
- **Steps:**
  1. `trainer-exercises`, a row or "Editar": `[St] edit-exercise` (window), then "Guardar": `[A] update-exercise`. `in place`.
  2. "Seleccionar": `[St] selecting` (a row click selects; a bar shows Peso / Corporal / Tiempo), then `[A] bulk-update-exercise-type`. The selection clears, `in place`.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R12. Edit the athlete profile** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-athlete`, "Editar": `[St] edit-profile` (window), then "Guardar" (Duración de sesión 60/75, Lesiones, Notas): `[A] update-athlete-profile`. The window closes and the card updates. The profile shows as a hint in the week editor.
- **Errors:** `trainer-athlete.profile-error` ("Ese atleta no es tuyo").
- **Confidence:** high.

**R13. Triage alerts** — *reconstructed*
- **Who:** trainer.
- **Steps:**
  1. `trainer-athlete-dashboard`, "Marcar como visto": `[A] dismiss-alert` (**no arcs**, so it stays on the screen per SCHEMA line 164). The row moves to "Vistos".
  2. "Restaurar alerta": `[A] restore-alert` (no arcs).
- **Errors:** "nothing changes and no message shows".
- **Alert sources (side-effect arcs into the dashboard):** `skip-session`, `skip-sets`, `log-set-completing-previous`, `submit-session-feedback`.
- **Confidence:** high.

**R14. Trainer views athlete progress** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-athlete-dashboard` or `trainer-athlete`, tab "Progreso": `[S] trainer-athlete-stats` (door `check-coaches-athlete`). "Esta semana" / "Último mes" change the address and reload.
- **Known bug in the map:** the "Ir a entrenar" link leads to `athlete-today`, which sends a trainer back to Atletas (`trainer-athlete-stats.yaml`).
- **Confidence:** high.

**R15. Unlink a trainer and an athlete** — *reconstructed*
- **Who:** admin.
- **Steps:** `admin-user`, "Quitar" (no confirm): `[A] admin-unlink-trainer-athlete`. If it was the athlete's last link in the gym, the membership is suspended; sessions, payments and fee stay. The person moves to the "to link" list, `in place`.
- **Errors:** `admin-error`.
- **Confidence:** high.

**R16. Structure a week in the editor** — *reconstructed*
- **Who:** trainer, in either editor.
- **Steps (each is an immediate save, then the page reloads; failure goes to `trainer-error`):**
  - "Agregar entrada en calor" / "Agregar bloque" / "+ Vuelta a la calma": `create-block-on-day` (at most one warm-up and one cool-down).
  - "Eliminar bloque": `[St] delete-block` (confirm window), then `delete-block` (letters shift).
  - "Reps" / "EMOM" (with `[St] emom-confirm` when an exercise has more than one series) and the EMOM duration buttons (5-90 min, steps of 5): `set-block-type`.
  - Exercise "…": `[St] exercise-menu`, then:
    - "Mover arriba/abajo": `reorder-exercise`.
    - "Reemplazar ejercicio": `[St] picker`, then `replace-exercise`.
    - "Marcar c/lado": `update-exercise-per-side`.
    - "Descanso propio": `update-exercise-rest`.
    - "Eliminar": `[St] confirm-remove`, then `remove-exercise-from-block`.
  - "Agregar" with a typed name: `add-exercise-to-block` if the name matches, else `[St] picker` (own library first, then global):
    - "Ejercicio": add or replace.
    - "Global": `copy-global-exercise`, then add or replace.
    - "Crear": `[St] picker-type` (Peso / Corporal / Tiempo), then `create-exercise`, then add or replace.
  - "Quitar serie" / "Agregar serie": `update-exercise-series-count` (refused on EMOM).
- **Autosaved (status line, `save-error` with 2 retries):** `update-sets`, `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-block-rest`, `update-exercise-rest`.
- **Confidence:** medium-high. `update-exercise-rest` is listed as autosave, but it is reached from a menu link. Is it the same control as "Descanso de este ejercicio"?

**R17. Change a week start date** — *reconstructed*
- **Who:** trainer.
- **Steps:** `trainer-athlete-week`, the pencil (on the last week only): `[St] edit-week-start` (date window; the date snaps to Monday). "Guardar": `[A] update-week-start-date`. The window closes and the title updates.
- **Errors:** `trainer-error`.
- **Confidence:** high.

**R18. Offline sync** — *reconstructed*
- **Who:** athlete; system-started.
- **Trigger:** `[A] sync-outbox`, a browser job with a `schedule` door: on page open, when the phone is back online, when the tab is shown again, and every 30 s while changes wait.
- **Result:** after at least one success the page reloads its data. A refused change is dropped, and so is a change that cannot reach the server for 48 h; both lead to `athlete-day.outbox-dropped` (red banner).
- **Could not tell from the map:** "When an athlete page opens": does the job run on every athlete page, or only on the day page? The only error arc lands on `athlete-day`.
- **Confidence:** medium-high.

**R19. Browse my week** — *reconstructed*
- **Who:** athlete.
- **Steps:** `athlete-profile` "Ver semana", or `athlete-today.week-complete` "Ver la semana": `[S] athlete-week` (`/week`, `?week=N` arrows on the same page). A day row opens `athlete-day`.
- **Errors:** `athlete-week.not-found`.
- **Confidence:** high.

**R20. Admin sees the admins list** — *reconstructed*
- **Who:** admin.
- **Steps:** only the Inicio tile "Admins": `[S] admin-admins` (`/admin/users?role=admin`). There is no menu entry. Other `?role=` values redirect to the Atletas or Trainers lists.
- **Confidence:** high.

**R21. Use the overdue-payment link** — *reconstructed*
- **Who:** athlete.
- **Steps:** `athlete-day`, strong link "Tenés un pago vencido" (only when a payment is late): `athlete-coaches`.
- **Confidence:** high. The label is possibly stale: the picture says "Tenés pagos vencidos con …".

---

## 4. Screens, actions and states not in any flow

I computed this list by comparing the `node:` ids of every flow step against `nodes/` (I removed the state part of each step id). All of them sit in some feature. Most are now in a reconstructed flow above (R1–R21). This section lists the rest and says what each is probably for.

**Door checks (13): `check-admin`, `check-admin-pair`, `check-admin-user`, `check-athlete`, `check-coach`, `check-coaches-athlete`, `check-day`, `check-invite`, `check-session`, `check-signed-out`, `check-today`, `check-trainer`, `check-week`.** Also `open-athlete-program` and `open-trainer-program`, which are door checks with another name.
- No flow step names them, but each screen door runs through one of them (`door.action`).
- They hold all the routing logic:
  - role redirects (trainer → `/trainer/athletes`, non-admin → `/`, no session → `/login`);
  - not-found pages;
  - `check-today`'s start-page choice: with no followed program, go to the next day, else to `/week`, else to week-complete.
- They are the most informative nodes about redirects. Their arcs have no `name` and no `control` (SCHEMA line 156: "No control: the system starts the arc").

**Error screens: `admin-error`, `admin-not-found`, `trainer-error`, `trainer-not-found`, `app-error`.** These are framework error boundaries and not-found pages.
- `app-error` is the root boundary. It reports to Sentry and covers the athlete app, Hoy and sign-in (`app-error.yaml`).
- `admin-error` does not report to Sentry.
- `trainer-error` "shows no reason". It is the failure target for about 15 immediate trainer actions.
- No screen has an arc to the 404 pages for a typed bad URL. They are reached only from door checks, and for the trainer only from `open-trainer-program`.

**Previews (internal): `preview`, `preview-dashboard`, `preview-session-end-modal`, `preview-timer`, `preview-week-editor`; also `admin-design`.**
- These are developer showcases.
- `preview-week-editor` and `preview-dashboard` call real actions with fake ids, which fail on purpose.
- `admin-design` is typed-URL only.

**Trainer actions shown only inside screens (in R-flows above):**
- `archive-program`, `cancel-enrollment`, `copy-program-week`, `delete-program-week`, `update-program`
- `delete-week`, `update-week-start-date`, `update-athlete-profile`
- `create-block-on-day`, `delete-block`, `set-block-type`, `reorder-exercise`, `replace-exercise`, `remove-exercise-from-block`, `copy-global-exercise`
- `update-block-comment`, `update-block-rest`, `update-day-notes`, `update-exercise-comment`, `update-exercise-per-side`, `update-exercise-rest`, `update-exercise-series-count`
- `update-exercise`, `bulk-update-exercise-type`, `revoke-trainer-invite`, `set-gym-billing`, `export-payments-csv`, `delete-payment`, `dismiss-alert`, `restore-alert`

**Athlete actions:**
- `log-set`: the single-pill tap toggle and the timer "Completar". It is on the hot path of training, but `train-a-day` lists only `log-sets`.
- `skip-set`, `skip-sets`: long press.
- `unfollow-program`.
- `sync-outbox`.

**Screens:**
- `trainer-athlete-stats` is the trainer Progreso tab (R14).
- `admin-admins` (R20).

**Admin:** `admin-unlink-trainer-athlete` (R15).

**States that no flow names (sample):**
- `athlete-day.exercise-detail`: exercise info, reached from the "Ejercicio" link.
- `athlete-day.set-timer`, `athlete-day.rest-timer`: timers.
- `athlete-day.outbox-pending` / `outbox-dropped`: the offline queue.
- `athlete-today.week-complete`, `athlete-today.program-complete`.
- `athlete-week.not-found`.
- `trainer-athlete.unlinked`.
- `admin-exercises.filtered`, `admin-athletes.search`, `admin-trainers.search`: server-rendered filter states.
- Every `empty` state.

---

## 5. How well the map served you

### 5.1 Most useful and least useful
**Most useful**
- **`what` on action nodes** carried most of what I learned: failure conditions, "server redirect" vs "client navigation" vs "in place", optimistic or not, offline-queued or not, who may call it. Without it, the arcs alone would not say whether a page changes.
- **Door-check actions** (`check-*`, `open-*`): the only clear source for role routing and not-found behavior.
- **`kind: side-effect` arcs**: the only cross-role signal. For example, athlete actions create Panel alerts, and payments change the athlete coach page. They connect the athlete and trainer halves of the app.
- **`sources/database.yaml`**: the only domain glossary (personal vs gym program, enrollment, calendar vs template week, invite lifecycle). It is short but essential.
- **State titles that say the UI form**, such as "the row changes to an edit form", "the window is open", "the reply form is open under the alert". These answer "modal or inline?". Not every state title does this.
- **`inputs` on arcs**: a cheap and clear way to see a form.
- **Pictures**: they settled layout questions (desktop sidebar vs phone bottom bar, tabs, what "Panel / Programa / Progreso" look like). They also showed things the YAML does not say: RPE badges and the athlete's end-of-day note inside the trainer week editor, and an admin linked as an athlete in a trainer roster.

**Noise or confusing**
- **Menu arcs**: 6–8 `menu: true` arcs repeated on every screen. They are the majority of all arcs and add nothing after the first screen.
- **Zones**: only a title. They mix Spanish and English (`zones/admin-invites.yaml` "Invitaciones" vs `zones/admin-users.yaml` "Users") and add nothing that `feature` does not.
- **Modules**: globs only. They are useful for code ownership, not for behavior. `modules/athlete-app.yaml` admits its glob does not match `(athlete)`.
- **Duplicated editor nodes**: `trainer-athlete-week` and `trainer-program-week` have about 30 nearly identical arcs and states. The text says they are "the same editor".
- **`entry` lists** are long; they are labels I could not use.
- **The `Volver` arcs with several targets** (for example `admin-user` has 3 `Volver` arcs, `trainer-program-week` has 2). They read like branches but are really one control whose target depends on data. Nothing in the arc says which condition picks which target.

### 5.2 Contradictions and stale spots
1. **`flows/sign-out.yaml`** says an admin logs out on Perfil. Every admin node has a `Cerrar sesión` menu arc, and `admin-home.png` shows it in the sidebar.
2. **`flows/invite-a-user.yaml`** ends at `athlete-today` for both roles, but its own `what` says a trainer goes on to the trainer app.
3. **`flows/build-a-program.yaml`** says "The editor autosaves each change". `nodes/trainer-program-week.yaml` says only set values, notes and rest times autosave; the rest "save at once and reload the page".
4. **`flows/skip-a-program-day.yaml`** says "The coach sees the reason as an alert", but `materialize-program-session` has no side-effect arc. `skip-week` has none either, while `skip-session` has one.
5. **Side effects are uneven.** `add-payment` has side effects to `athlete-coach` and `athlete-day` (banner). `delete-payment` and `set-gym-billing`, which also change overdue status, point only to `athlete-coach`.
6. **Not-found exists in prose but not in arcs.** `trainer-athlete-week`, `trainer-program-week` and `trainer-payment` say bad ids show `trainer-not-found`, but their door is plain `check-trainer`, which has no such arc. Compare `admin-user`, whose door `check-admin-user` has an `admin-not-found` arc.
7. **`stop-impersonate`**: the prose says the "Salir" banner is "on every page", but the only arc is on `athlete-today`.
8. **Stale label**: the `athlete-day` arc "Tenés un pago vencido" vs the picture text "Tenés pagos vencidos con …".
9. **`trainer-athlete-dashboard` "Volver" goes to `trainer-athlete`** (the Programa tab). The roster row enters on Panel, so "back" goes sideways to a sibling tab. Is this a real bug or a stale arc?
10. **SCHEMA rule vs map.** SCHEMA line 164 says "an action … has one arc for each outcome", and only an action with **no** arcs stays on the screen.
    - Actions whose success *moves* the user do have success arcs: `log-in`, `create-program`, `archive-program`, `leave-trainer`, `delete-week`, `materialize-program-session`, `start-impersonate`, and all `check-*` nodes.
    - But actions whose success is "stay on the same screen" have only error (and side-effect) arcs: `add-payment`, `admin-create-invite`, `follow-program`, `skip-session`, `create-trainer-invite`, `set-membership-billing`, `assign-program-to-athlete`, `update-sets`, and others. Their success outcome is missing from the graph and lives only in `what`.
    - `admin-update-user → admin-user.saved` is the only stay-in-place action that models its success (as a state).
11. **Template vs calendar weeks.** `sources/database.yaml` says a day is copied into the calendar only when the athlete picks it. The pictures disagree:
    - `trainer-athlete.png` shows future calendar-dated weeks (Sem 7 · 16 nov, Sem 8 · 23 nov) full of data.
    - `athlete-week.png` (the athlete's own calendar) shows "Semana 8" with Día 1 "0/22 completados" and Día 2 "0/25 completados": future days, fully prescribed, that the athlete has not picked.
    - `athlete-today` speaks of "a day of the coach" that is open.

    So the athlete calendar does hold coach-made days in advance, but **no node or action in the map explains how they get there**. Is it legacy data, a seed, or a way of creating calendar weeks that the map is missing?
12. **Pictures disagree with each other on enrollment.**
    - `trainer-program.png` shows athlete "Amani" with an active enrollment in "Fuerza — meso 1".
    - `athlete-today.png` shows that program as a card.
    - But `athlete-programs.png` shows "Seguir" (not "Dejar de seguir") on the same program.

    Either the pictures come from different users or moments (pictures carry no metadata), or an *assigned* enrollment does not count as *followed* in Programas. The map cannot settle it.
13. **Personal program at link time.** `program-a-week` says every link makes one, and `admin-link-trainer-athlete` confirms it. `accept-invite` and `accept-pending-trainer-invite` are silent. `onboarding` says a new athlete lands on the empty `/week`, which only fits if a personal-program enrollment is not a "followed program" for `check-today`.
14. **`roles: [trainer, admin]` on `create-exercise` and `update-exercise`**, with no admin path to them.
15. **The node `what` field is used everywhere, but it is not in the SCHEMA Node table** (lines 132–148). This is minor, but `what` is the field I needed most.

### 5.3 How I built a mental model, and what the map gave for each part
- **Server actions.** The map gave me `kind: action` with `entry` paths under `src/lib/**/actions/*`, which is a clear signal (labels only). It did not give a type: server action vs route handler (`export-payments-csv` is a route; I learned that only from its `door.address`) vs browser job (`sync-outbox`: "runs in the browser, not on the server"; nothing structural says so). It also did not give the HTTP or auth contract. I needed a field such as `runs: server-action | route | client | job`.
- **Redirects.** The map gave me action arcs to screens with different addresses, and the words "server redirect" / "client navigation" in `what`. It did not give that distinction as a field. Arcs into a screen with a door: does the person pass the door check (for example `accept-invite → athlete-today → check-today → trainer-athletes`)? SCHEMA line 166 says this only for links in messages. I had to assume chained door checks to explain how a trainer reaches `/trainer/athletes` after accepting an invite.
- **Same-screen changes (SPA-like).** The map gave me states (`<screen>.<state>`) and phrases such as "in place", "optimistic", "?block=N with no server call", "the server draws the page again". It did not give a structural way to tell which of these the state is:
  - a client-only state (tab, drawer, modal);
  - a URL-addressed server re-render (Progreso tabs, admin filters);
  - an optimistic update.

  These are three very different things, and all three look the same in the graph.
- **Error flows.** The map gave me `error: true` states and nodes, arcs from actions to them, and three tiers I could see:
  - inline banner states;
  - full-page error boundaries (`trainer-error`, `admin-error`, `app-error`);
  - silent failure (`dismiss-alert`: "no message shows").

  It did not give retry semantics as structure (autosave "2 more tries" is prose), what happens after retries fail, or 404s on door checks for half the trainer screens.
- **Per-role permissions.** The map gave me `roles` on nodes, `audiences` on surfaces, and redirect behavior in `check-*`. It did not give:
  - whether `roles` on an action means server enforcement or UI reach;
  - the gym owner/coach sub-roles that payments depend on;
  - the impersonation mode as a structural concept;
  - flows with per-role branches (flows are linear lists with `optional`).

### 5.4 If this map were a zoomable diagram
- **Widest zoom (the app in one glance):**
  - Show 5 boxes (surfaces): Sign-in, Athlete, Trainer, Admin, Previews (greyed, internal).
  - Show each surface's main door with its URL and role badge.
  - Show the role-redirect edges between surfaces from the `check-*` nodes: no session → login; trainer → `/trainer/athletes`; admin → athlete home; impersonate → any surface.
  - Show **only the side-effect arcs** between surfaces, bundled and labeled: "alerts" (athlete → trainer Panel), "replies" (trainer → athlete day/Progreso), "payments status" (trainer/admin → athlete coach page/banner), "roster changes" (invite/leave → trainer list), and "assign/publish" (trainer → athlete Hoy/Programas).
  - Show the invite message as the single bridge from outside into Sign-in.
  - Hide all menu arcs, states and error nodes.
- **Middle zoom (features and screens):**
  - Group screens by zone or feature.
  - Draw only screen-to-screen move arcs with a `control`.
  - Collapse each surface's menu into one "nav hub" node. Draw it once, not 8 times per screen.
  - Merge `trainer-athlete-week` and `trainer-program-week` into one "Week editor" node with two doors.
  - Merge `trainer-payment` and `admin-pair-payments` into one node with two doors.
  - Collapse each action into its screen (a dot or count of actions) and its outcome type: stays, redirects, or navigates.
  - Show error screens as a single badge per surface ("→ error page").
  - Show the flows as highlighted paths on this level.
- **Closest zoom (one screen):**
  - Show the screen with its picture, its states as sub-panels labeled modal / inline / drawer / URL-state, its door check with each redirect, and its actions as tray dots with input lists.
  - Split the week editor's actions into the two bundles that the map already implies through their error targets: **autosave** (`→ save-error`, optimistic, retries) and **immediate** (`→ trainer-error`, reload).
  - Show side-effect arcs as small outbound pins with a target label, not as long lines.
  - Show "Volver" arcs with several targets as one arc with a condition label.

### 5.5 Top 10 changes to the map, so the next reader understands the app faster
1. **Model the success outcome of every action**, with an outcome field on each arc: `stay` / `redirect(server)` / `nav(client)` / `download`. Draw the success arc even when the result is "stay in place". Today it is prose in `what`, and it conflicts with the SCHEMA rule "one arc per outcome".
2. **Add a `runs:` field on action nodes** (`server-action` | `route` | `client` | `job`). Add `optimistic: true` and `offline: queued` as flags, not prose. These answer "does it hit the server?" at a glance (for example `log-set` vs `skip-session` vs `sync-outbox` vs `export-payments-csv`).
3. **Type the states:** `ui: modal | drawer | inline | menu | tab | url` (URL-addressed server re-render) | `auto` (opens by itself, like `session-end`). Half the titles say this in words; make it a field so a diagram can draw it.
4. **Make door checks complete and consistent.** Give every door that the prose says can 404 an arc to the not-found node (`trainer-athlete-week`, `trainer-program-week`, `trainer-payment`). State in SCHEMA whether an arc into a screen with a door passes that door's check (the redirect chain `accept-invite → / → /trainer/athletes` depends on it).
5. **Write a glossary node or file for the domain:** personal program vs gym program; followed vs assigned (both are enrollments?); template week vs calendar week; "materialize"; "a day of the coach"; gym owner vs coach; slot. Then say explicitly which link paths create a personal program (admin link, invite accept, coach-invite accept).
6. **Declare navigation once per surface** (for example `nav:` on the surface file, with a `wide-only: true` flag for the trainer sidebar). Remove the repeated `menu: true` arcs from every node. Model the impersonation banner the same way, as a global arc to `stop-impersonate` on every surface.
7. **Say what `roles` on an action means** (server-enforced vs UI-reachable), and add the gym sub-roles (owner, coach) where actions depend on them. Fix or explain `create-exercise` / `update-exercise` with `admin`.
8. **Give flows per-role branches or variants** (sign-in: athlete / trainer / admin landings; invite-a-user: athlete vs trainer end; impersonate: per role). Add the missing user-facing flows: publish a program, archive a program, remove an athlete from a program, delete a week, set the gym fee and export, triage alerts, trainer Progreso, offline sync.
9. **Add conditions to multi-target arcs.** For example, `Volver` on `admin-user` (by the user's role), on `trainer-program-week` (personal vs gym program), and the "Sem/Día" headers on `trainer-athlete` (calendar days < template days). Add a `when:` text on the arc.
10. **Make side effects complete and two-way readable.** Every action that changes what another role sees should have a side-effect arc: `delete-payment` and `set-gym-billing` to `athlete-day` (overdue banner); `materialize-program-session` (when it skips) and `skip-week` to `trainer-athlete-dashboard`; `leave-trainer` / `admin-unlink-trainer-athlete` to `trainer-invites` (slot freed). Also list incoming side effects on the target screen, so that `trainer-athlete-dashboard` says where its alerts come from.

Smaller items:
- Refresh the stale labels (the overdue banner).
- Picture the error screens and the previews (8 screens have no picture).
- Give each picture metadata: which user, which role, which date, which seed data. Without it, `athlete-programs.png` and `trainer-program.png` seem to contradict each other.
- Give `athlete-today` a zone (it is the athlete home and sits in no zone).
- Make zone titles one language.
- Add `what` to the SCHEMA Node table.
