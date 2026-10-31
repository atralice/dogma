# Bloc, read from the AppMap only (round 3)

Source: only files under `maponly-r3/.map/` (plus `docs/SCHEMA.md` for field meanings). All paths below are relative to `.map/`.
Short names used below:
- **SA** = server action. The map does not mark this. I infer it from the `entry` path shape: `src/lib/**/actions/*.ts` means a server action; `route.ts` means a route handler; `middleware.ts` means middleware; `.tsx` means client code. Each time I say "SA", that is **inferred from the entry path**.
- **Stays** = the action has no `move` arc to another screen. SCHEMA line 166 says this only for an action with no arcs at all. I extend it (inferred) to an action whose only arcs go to error states.
- I took the "how" of a navigation from the prose phrases in `what`: "server redirect", "client navigation", "reloads in place", "refreshes in place", "the window closes". I quote them.

## 1. The app in 5 lines

1. Bloc is a Spanish-language web app for workout coaching. "Trainers program weekly workouts, and athletes log them from their phone" (`appmap.yaml`). The trainer app is desktop-first (`surfaces/trainer.yaml` `view: desktop`) and the athlete app is phone-first (`surfaces/athlete.yaml` `view: phone`).
2. There are three roles: athlete, trainer and admin (`appmap.yaml` audiences, `sources/database.yaml`). Accounts come only from invite links that a person shares by hand. The app sends no email and takes no money (`features/invite-onboarding.yaml`, `sources/database.yaml`).
3. **The trainer side of the loop:** a trainer invites an athlete (3 slots), builds weeks in a spreadsheet-like week editor (a personal program for each athlete, or gym program templates), and assigns or publishes them (`features/week-programming.yaml`, `features/program-library.yaml`).
4. **The athlete side of the loop:** the athlete opens Hoy and picks a program day, which copies it into their calendar. They log sets with gestures (tap, double tap, hold), and this works offline. They skip days with a reason and give feedback at the end of the day (`nodes/athlete-today.yaml`, `nodes/materialize-program-session.yaml`, `nodes/athlete-day.yaml`).
5. **Back to the trainer:** skips, RPE of 9 or more, notes and missed days become alerts on the trainer's Panel. The trainer replies, then adjusts the plan. Around the loop, the trainer records monthly payments by hand and the athlete sees an overdue banner. Admins manage users, invites, the global exercise library and links between trainers and athletes, and can "see the app as a user" (impersonation). The 19 `kind: side-effect` arcs are the only cross-role edges in the map, and they draw this loop.

## 2. Users and what each can do

How I derived it:
- The `roles` list on each node. SCHEMA line 139 says it is "the only list of roles". A node with no `roles` belongs to everyone.
- The door `action` of each screen (the `check-*` nodes), which says where a wrong role goes.
- `surfaces/*.yaml` `audiences`.
- The prose in `features/*.yaml`.

### Signed-out visitor (not an audience in `appmap.yaml`; derived from nodes that have no `roles`)
- Open `/login` and log in (`nodes/login.yaml`, `nodes/log-in.yaml`). There is no sign-up and no password reset (`features/session-auth.yaml`).
- Open an invite link `/invite/:token`. Make an account with a name and a password (`nodes/invite.yaml`, `nodes/accept-invite.yaml`), or, with an existing athlete or admin account, add a trainer with only the password (`invite.existing-account`).
- Everything else: middleware sends the visitor to `/login` (each `check-*` node has an arc to `login`).
- Silent: the map has no audience for "visitor" or "developer". `surfaces/auth.yaml` lists `audiences: [athlete, trainer, admin]` although the person on that surface is, by definition, not yet signed in.

### Athlete (`roles: [athlete, admin]` on every athlete-surface node)
- Hoy: continue the current day, start ("Entrenar") or skip ("Saltear") a day of a followed program (`nodes/athlete-today.yaml`, `nodes/materialize-program-session.yaml`).
- On a day: log sets one by one or many at once, edit the real values of a set, skip sets or exercises, use set, rest and EMOM timers, substitute an exercise, skip or recover a day or a week, and give feedback at the end of the day (`nodes/athlete-day.yaml` and the actions it links to).
- See the week (`athlete-week`) and progress in three tabs (`athlete-stats`).
- Perfil: read-only account data, Mis entrenadores (coach list with payment status, accept pending coach invites), one coach page (fee and payments, read-only; leave the coach), Programas (follow or unfollow published gym programs), log out (`athlete-profile`, `athlete-coaches`, `athlete-coach`, `athlete-programs`).
- An athlete cannot: change the profile, pay, decline an invite (there is no control for it), or stop the personal program (`nodes/unfollow-program.yaml`).
- If a trainer opens athlete URLs, `check-athlete` sends them to `/trainer/athletes` (`nodes/check-athlete.yaml`).

### Trainer (`roles: [trainer]`)
- Atletas: a weekly digest and a list of linked athletes with a name search (`trainer-athletes`).
- Each athlete has three tabs: Panel (alerts, calendar, body map; reply to notes; mark alerts as seen and restore them), Programa (weeks overview; edit the athlete profile; add or copy weeks), and Progreso (`trainer-athlete-dashboard`, `trainer-athlete`, `trainer-athlete-stats`). From these, the trainer opens the athlete week editor (`trainer-athlete-week`).
- Programas: make, edit, publish, archive and assign program templates, edit template weeks, and remove enrollments (`trainer-programs`, `trainer-program-new`, `trainer-program`, `trainer-program-week`).
- Biblioteca: own exercise library (create, edit, change the type of many at once; no delete) (`trainer-exercises`).
- Pagos: gym fee, per-athlete fee, record or delete payments, export CSV (`trainer-payments`, `trainer-payment`, `export-payments-csv`).
- Invitaciones: invite athletes (3 slots), copy or share the link, revoke (`trainer-invites`, `trainer-invite-message`). A trainer cannot renew an expired invite: only an admin can (`nodes/trainer-invites.yaml`).
- If a trainer opens athlete URLs, they are sent back to `/trainer/athletes`. If they open admin URLs, `check-admin` sends them to `/` and then on to `/trainer/athletes` (`nodes/check-admin.yaml`).
- Logging out on a phone is impossible: Cerrar sesión is only in the desktop sidebar (`nodes/trainer-athletes.yaml`, `flows/sign-out.yaml`).

### Admin (`roles: [admin]` on the admin surface, **and** `[athlete, admin]` on the athlete surface)
- Inicio: user counts and pending invites (`admin-home`).
- Users: lists of Trainers, Atletas and Admins. The Admins list is reachable from the Inicio tile, or from "Volver" on the user page of an admin. On a user page: edit name, email and role; link and unlink trainer–athlete pairs; open the payments of a pair; impersonate (`admin-*`, `admin-user`).
- Invitations: create invites for athletes and trainers (not for admins), copy the link, renew expired invites, revoke invites, also the invites that trainers made (`admin-invites`).
- Global exercise library: create, edit, delete (`admin-exercises`).
- Pair payments: the same controls as the trainer's page (`admin-pair-payments`).
- Design system page, by typing the URL (`admin-design`).
- **An admin can use the athlete app** (every athlete node lists `admin` in `roles`; "Mi perfil" in the admin menu goes to `athlete-profile`; `athlete-profile` shows "Panel de admin" only to admins). An admin can also be linked to a trainer as if they were an athlete (`nodes/admin-link-trainer-athlete.yaml`: "Links a trainer to an athlete or an admin").
- **An admin cannot enter the trainer app**, except by impersonation (`nodes/check-trainer.yaml`).
- An admin who opens `/login` while signed in goes to the athlete home, not `/admin` (`nodes/check-signed-out.yaml`). Login itself sends the admin to `/admin` (`nodes/log-in.yaml`).

### Impersonating admin (a mode, not a role)
- The session becomes the user's. "All checks then see the role of the user." Changes are saved as the user, so no audit trail goes to the database. A red banner with "Salir" shows on every page (`nodes/start-impersonate.yaml`, `nodes/stop-impersonate.yaml`).

### Developer (not an audience)
- Anyone signed in can open `/preview/*`: `check-session` checks the session only, not the role (`surfaces/previews.yaml`, `nodes/check-session.yaml`). Admins can open `/admin/design` (`nodes/admin-design.yaml`).

### Where the map is silent or ambiguous about who can do what
- `surfaces/athlete.yaml` says `audiences: [athlete]`, but every node in it says `roles: [athlete, admin]`. `surfaces/trainer.yaml` says `[trainer]`, but an impersonating admin also uses it. The two fields disagree.
- Several actions list `admin` in `roles`, but no admin screen has an arc to them: `update-exercise` (`roles: [trainer, admin]`) and `create-exercise` (`roles: [trainer, admin]`, and "The admin global create also uses this action"). I cannot tell if admin reaches them directly, only through `admin-create-global-exercise`, or only while impersonating.
- Payments: an "active owner or coach of the gym" may change fees and payments (`nodes/add-payment.yaml`). The map never explains how a second trainer becomes a coach of another trainer's gym. "Each trainer gets a gym of their own" (`sources/database.yaml`). So I cannot tell whether trainers ever share a gym.
- Which actions are unavailable while impersonating, if any, is not stated (only "fails when you already see the app as a user" for nesting).
- Payments of an athlete with 2 trainers: "the oldest membership wins" (`nodes/add-payment.yaml`). Who sees which payments in that case is unclear.
- Seed data in the pictures (an observation, not evidence against the map): the user "Toni" (atralice@gmail.com) is a trainer of Amani (`pictures/admin-user.desktop.png`, `pictures/admin-trainers.desktop.png`). A user named "Toni" also appears as an athlete of Solange (`pictures/trainer-athletes.phone.png`, `pictures/trainer-payments.desktop.png`). The map says a trainer account cannot be linked as an athlete (`nodes/admin-link-trainer-athlete.yaml`, `nodes/accept-invite.yaml`). These are probably two users with the same name, but the map cannot confirm it.

## 3. Flows

Confidence rubric:
- **High**: every step pair is joined by an arc, a door or the "stays" rule, and the prose says clearly whether the user moves or stays.
- **Medium**: the prose says it, but the arcs do not show it.
- **Low**: only the step order implies it.

A connectivity check over all 29 flows found 12 step pairs with no direct arc. Most of them are fine under the "stays" rule. The real breaks are listed in the flow where they occur.

### 3.1 Sign-in and accounts

#### Sign in (`flows/sign-in.yaml`)
- **Who:** a signed-out person of any role.
- **Entry:** `login` at `/login`. This is the app start (`appmap.yaml start: login`) and the main door of the auth surface. If a signed-in person opens it, `check-signed-out` sends them to `/` (`nodes/check-signed-out.yaml`).
- **Steps:**
  1. `login`. Form with Email and Password. No server call until submit.
  2. `log-in`. SA (`src/lib/auth/actions/login.ts`). It sets a session cookie for 7 days. A **server redirect** sends each role to its home: athlete to `/`, trainer to `/trainer/athletes`, admin to `/admin` (`nodes/log-in.yaml`, three move arcs).
  3. `athlete-today` at `/`. Its door `check-today` may **server-redirect** again: to the next open day (`athlete-day`) or to `/week` (`athlete-week`), or it may render Hoy or "No te quedan entrenamientos" (`nodes/check-today.yaml`).
  4. (optional) `athlete-day`.
- **Happy path end:** the home of the role. The flow models only the athlete branch.
- **Errors:**
  - `login.wrong-credentials`: one message for a bad email and for a bad password.
  - `login.rate-limited`: after 10 tries in 15 minutes for one email, the form refuses, even with the correct password.
  - Both are states of the same screen.
- **Could not tell:**
  - The flow text says the form refuses the email "for some minutes", while `nodes/log-in.yaml` gives only the counting window (10 tries in 15 minutes). How long does the lock last?
  - Is the limit per email only, or also per IP?
  - Does the form keep the typed email after an error?
  - Does a trainer or an admin also pass through `/` (as with accept-invite), or go directly to their home? The `log-in` arcs say directly. The `accept-invite` prose says through `/`.
  - Login never returns to the address the person first opened (stated). Is a deep link lost entirely, or kept somewhere?
- **Confidence:** high.

#### Sign out (`flows/sign-out.yaml`)
- **Who:** all roles.
- **Entry:** athlete or admin: `athlete-profile`, "Cerrar sesión". Trainer or admin: sidebar menu arc "Cerrar sesión" on every trainer and admin screen (`menu: true`).
- **Steps:**
  1. `athlete-profile`.
  2. `log-out`. SA. It deletes the cookie, then a **server redirect** opens `/login`. "It has no checks and it always works."
  3. `login`.
- **Happy path end:** `/login`.
- **Errors:** none modeled.
- **Could not tell:**
  - The graph gives every trainer screen a "Cerrar sesión" arc. The prose says a trainer on a phone cannot log out (`nodes/trainer-athletes.yaml`). Nothing on the arc says "desktop only".
  - Is the session invalidated on the server, or is only the cookie deleted?
  - Logging out while impersonating ends the admin session too (stated). Is the admin warned first?
- **Confidence:** high.

#### Athlete onboarding: a trainer invites a new athlete (`flows/onboarding.yaml`)
- **Who:** a trainer, then a signed-out new person who becomes an athlete.
- **Entry:** `trainer-invites` (`/trainer/invites`, from the Invitaciones menu).
- **Steps:**
  1. `trainer-invites`. The trainer types an email and presses "Invitar".
  2. `create-trainer-invite`. SA. The user **stays** on the page: "The list shows the new invite and the slot count goes up".
  3. (optional) `trainer-invite-message`. A message node with `channel: other`. "Copiar link" copies to the clipboard, and "Compartir" opens the phone share sheet, or WhatsApp. This is client only, with no server call (inferred: no action node). Break: `create-trainer-invite` has no arc to the message. The trainer reaches it with the Copiar link or Compartir arcs on `trainer-invites`.
  4. `invite` at `/invite/:token` (`single_use: true`). On page load, the door `check-invite` picks the state. The default state shows the form with Nombre and Contraseña, and "<trainer> te invitó como atleta".
  5. `accept-invite`. SA. It makes the account, the gym membership, the coach link and the personal program. It signs the person in, then a **server redirect** opens `/`.
  6. `athlete-today`. The personal program has no week yet, so `check-today` sends a **server redirect** to `/week`.
  7. (optional) `athlete-week.no-workouts` ("Aún no tenés entrenamientos", with "Ver mis entrenadores" and "Ver programas").
- **Happy path end:** `/week` with the empty state. The athlete shows in the trainer's list (side-effect arc to `trainer-athletes`).
- **Errors:**
  - Create the invite → `trainer-invites.form-error`, when:
    - the trainer has no free slot (the button already reads "Sin slots disponibles", `pictures/trainer-invites.phone.png`);
    - any trainer already has an open invite for that email;
    - the email belongs to a trainer account;
    - the email belongs to an athlete of this trainer.
  - Open the link → a state of `invite`:
    - `invite.invalid`, `invite.revoked` and `invite.expired` have **no arcs**, so they are dead ends;
    - `invite.used` has a link to `login`.
  - Accept → `invite.form-error`, when:
    - the person is signed in;
    - the invite is already used, revoked or expired;
    - the trainer already has 3 linked athletes;
    - the name or the password fails validation (name of at most 100 characters, password of 8 to 72).
- **Could not tell:**
  - Can the person change the email on the invite page? The picture shows "Invitado como <email>" as plain text, so probably not.
  - Is the new athlete told anything about the trainer's next step?
  - What does the trainer see while the invite is pending, other than the row?
  - Does an expired-invite page tell the person to ask for a new link?
  - The door has `single_use: true`. Does a second open of a used link show `invite.used` even before the account is complete?
- **Confidence:** high. Every step is connected by an arc, a door or the stays rule, except the message hop.

#### Invite an athlete (`flows/invite-an-athlete.yaml`)
- **Who:** trainer. **Entry:** `trainer-invites`.
- **Steps:**
  1. `trainer-invites`.
  2. `create-trainer-invite`. SA. The user stays, and the list refreshes.
  3. `trainer-invite-message` (client share).
- **Happy path end:** the trainer is still on `/trainer/invites`, and a pending row shows Copiar link, Compartir and Revocar.
- **Errors:** `trainer-invites.form-error` (see onboarding).
- **Could not tell:**
  - Does "Compartir" with no share sheet open WhatsApp web or the app?
  - Is an expired invite still shown with "expirada", and does it still count toward the slots? It does not count (stated). How long does it stay in the list?
- **Confidence:** high.

#### Add a coach to an existing account (`flows/join-with-an-account.yaml`)
- **Who:** a person who already has an athlete or admin account, signed out, and who opens a trainer invite.
- **Entry:** the invite link. `check-invite` → `invite.existing-account` ("Confirmá tu cuenta", password only).
- **Steps:**
  1. `invite.existing-account`.
  2. `accept-invite`. SA. It checks the password, links the person to the trainer, and makes the membership and the personal program. It signs the person in, and a **server redirect** opens `/`.
  3. `athlete-today`.
- **Happy path end:** `/`, or wherever `check-today` sends the person.
- **Errors:** `invite.form-error`, when:
  - the password is wrong;
  - the account is a trainer account;
  - the invite is an admin invite;
  - the person is signed in;
  - the invite has a state error, or the trainer has no free slot.
- **Could not tell:**
  - The flow says a signed-in person "uses Mis entrenadores". The error text that `accept-invite` shows tells them to log out ("Cerrá sesión antes de aceptar una invitación."). Which path does the app really suggest?
  - What does an admin account see after accepting? It is inferred to be the athlete home, because admins pass `check-athlete`.
  - Does the page tell an existing trainer account that it cannot accept, before the person types the password?
- **Confidence:** medium-high.

#### Invite a user, by an admin (`flows/invite-a-user.yaml`)
- **Who:** admin, then a new person (athlete or trainer).
- **Entry:** `admin-invites` (menu Invitaciones, or "Crear invitación" on `admin-home`).
- **Steps:**
  1. (optional) `admin-home`.
  2. `admin-invites`. Form with Email and Rol (Atleta or Trainer).
  3. `admin-create-invite`. SA. The user **stays**: "The email field clears, and the list refreshes in place".
  4. (not in the map) "Copiar link" puts `/invite/<token>` on the clipboard, with no server call (`nodes/admin-invites.yaml` prose). There is **no arc** for it and no message node. The admin sends the link outside the app.
  5. `invite`. An admin invite shows the email and the role.
  6. `accept-invite`. SA, then a **server redirect** to `/`.
  7. `athlete-today`. Inferred: for a trainer invite, `check-today` then server-redirects to `/trainer/athletes` (the `check-today` → `trainer-athletes` arc).
- **Happy path end:** athlete: `/week` empty state, because the athlete has no trainer, so `check-today` redirects (inferred). Trainer: `/trainer/athletes` empty ("No tenés atletas asignados").
- **Errors:**
  - `admin-invites.form-error`, when a pending invite that did not expire has the same email and role, or when a user already has that email.
  - The invite-page and accept errors listed above.
- **Could not tell:**
  - The graph is **broken** between `admin-create-invite` and `invite`. Nothing in nodes/ connects the admin to the invite page. The trainer side has `trainer-invite-message`.
  - The flow models only the athlete landing. Where exactly does a new trainer land?
  - The trainer's gym is made "the first time the trainer app needs it". Which page or action makes it?
  - Can an admin re-send an accepted invite? No buttons show on an accepted invite (stated), so no.
- **Confidence:** medium.

### 3.2 Athlete flows

#### Accept a coach invite in the app (`flows/accept-a-coach-invite.yaml`)
- **Who:** a signed-in athlete (or admin) whose email has a pending trainer invite.
- **Entry:** `athlete-profile` → Mis entrenadores.
- **Steps:**
  1. `athlete-profile`.
  2. `athlete-coaches` (`/me/coaches`, door `check-athlete`). Pending invite cards show on top.
  3. `accept-pending-trainer-invite`. SA. No password and no confirm step. The user **stays**: "The page reloads in place, and the coach moves to 'Vinculados'".
- **Happy path end:** `/me/coaches` with the new coach linked. Side effect: the athlete shows in `trainer-athletes`.
- **Errors:** `athlete-coaches.invite-error`, when the invite is for another email, is not pending or has expired, or when the coach already has 3 linked athletes.
- **Could not tell:**
  - Is there a way to decline the invite? No control exists.
  - Is the athlete told about pending invites anywhere else, such as Hoy or a badge?
  - Is "reloads in place" a router refresh or a full page reload?
- **Confidence:** high.

#### Leave a coach (`flows/leave-a-coach.yaml`)
- **Who:** athlete or admin.
- **Entry:** Perfil → Mis entrenadores → a coach.
- **Steps:**
  1. `athlete-profile`.
  2. `athlete-coaches`.
  3. `athlete-coach` (`/me/coaches/:trainerId`, door `check-coach`).
  4. `athlete-coach.leave-confirm`. A confirm with the title "¿Dejar de seguir a este entrenador?". It is probably a dialog (inferred: a state, with no presentation field).
  5. `leave-trainer`. SA. It removes the link. If this was the last link in that gym, the membership is suspended. History, the personal program and its enrollment stay. Then a **client navigation** opens `/me/coaches`.
- **Happy path end:** `/me/coaches` without that coach. Side effect: the athlete leaves `trainer-athletes`, and the trainer gets the slot back.
- **Errors:**
  - `app-error` (the root error page) when the call fails.
  - `athlete-coach.not-found` for an unknown or unlinked coach (from the door).
- **Could not tell:**
  - Is the trainer notified? Probably not, but this is not stated for this action.
  - What happens to the fee and the unpaid months?
  - Hoy keeps showing the personal program "when it has weeks". Can the ex-trainer still edit that program?
  - What does the trainer see if they open that athlete? Inferred: the Programa tab shows "Sin entrenamientos" (`nodes/open-athlete-program.yaml`), and Panel shows `trainer-error` (`nodes/check-coaches-athlete.yaml`).
- **Confidence:** high.

#### Follow a program (`flows/follow-a-program.yaml`)
- **Who:** an athlete or admin who is a member of a gym that has published programs.
- **Entry:** Perfil → Programas.
- **Steps:**
  1. `athlete-profile`.
  2. `athlete-programs` (`/me/programas`).
  3. `follow-program`. SA. The user **stays**: "The list reloads in place, and the button changes to 'Dejar de seguir'".
  4. `athlete-today`. Break: no arc goes from the action or from `athlete-programs` to Hoy, except the bottom-nav menu arc "Entrenar". So the user navigates there.
  5. `materialize-program-session`. SA, from "Entrenar" on a program day. It copies the day into the calendar week of today.
  6. `athlete-day`, through a **client navigation** ("After the copy, 'Entrenar' opens the new day with a client navigation").
- **Happy path end:** the new day at `/:week/:day`.
- **Errors:**
  - `athlete-programs.follow-error`: the program is gone, or the athlete is not a member.
  - `athlete-today.pick-error`: the athlete does not follow the program; the program is archived; the day is already done ("Ese día ya lo hiciste"); this week already has 7 days.
- **Could not tell:**
  - The picture `pictures/athlete-programs.phone.png` shows "Fuerza — meso 1" with **"Seguir"**. But `pictures/trainer-program.desktop.png` shows Amani enrolled ("Activa"), and Hoy shows that program card. Do assigned enrollments show "Seguir" in Programas, or were the pictures taken in different states?
  - Can the athlete follow many programs at once? Inferred yes: Hoy shows "a card for each followed program".
  - Which week/day URL does the copied day get? The prose says "next day number" or "next week number", with no example.
- **Confidence:** medium-high.

#### Skip a program day (`flows/skip-a-program-day.yaml`)
- **Who:** athlete or admin.
- **Entry:** Hoy → "Saltear" on a program day.
- **Steps:**
  1. `athlete-today`.
  2. `athlete-today.skip-day`. A dialog titled "¿Saltar Día?" with Motivo and Nota para tu entrenador.
  3. `materialize-program-session`. SA. It adds the day with all sets skipped. "Hoy reloads in place".
- **Happy path end:** Hoy, with the day shown as done.
- **Errors:** `athlete-today.pick-error`.
- **Side effect:** the trainer's Panel shows "Salteó el día" with the reason.
- **Could not tell:**
  - `materialize-program-session` has one move arc, to `athlete-day`. That arc belongs only to "Entrenar", but the map cannot say so. Read alone, the arc says a skip also opens the day.
  - Is the reason required on the server? `skip-session` says the form asks for it and the server does not; this action does not say.
  - Can this skip be undone? Inferred: open the copied day, then the day picker, then "Recuperar" (`athlete-day.unskip-day`). Not stated.
- **Confidence:** medium.

#### Train a day (`flows/train-a-day.yaml`)
- **Who:** athlete or admin.
- **Entry:** `athlete-today` "Continuar", "Entrenar" on a program day, a day row in `athlete-week`, or a direct redirect from `check-today`.
- **Steps:**
  1. (optional) `athlete-today`.
  2. `athlete-day` (`/:week/:day`, door `check-day`; it reads `?block=N` and `?picker=open`). The block tabs and a swipe change the block in place, with no server call.
  3. `log-sets`. SA. A tap on an open set marks it and the open sets before it as done. A tap on the exercise marks all its sets done, or clears them all. This is **optimistic**: "The pills change at once, before the server answers". Offline, the change waits in a queue (`sync-outbox`).
  4. (optional) `athlete-day.set-edit` (a double tap opens the "Serie" form: Repeticiones, Peso, Duración, RPE, Nota). It is a drawer (inferred from the `SetEditDrawer.tsx` entry). Break: it opens from the day screen, not from `log-sets`. This is fine under the stays rule.
  5. (optional) `log-set-completing-previous`. SA. On success, "the drawer closes and the day reloads its data". On failure the drawer stays open with an error. Offline, the change is queued and the drawer closes.
  6. `athlete-day.session-end` ("¡Listo!"). It opens by itself when each set is done or skipped, but not when all are skipped. Arcs to it come from `log-set`, `log-sets`, `skip-set`, `skip-sets` and `log-set-completing-previous`.
  7. `submit-session-feedback`. SA. "Guardar" sends ¿Cómo estuvo? (1–5), RPE (6–10) and a note. "Ahora no" sends no values but "also closes the day". The dialog closes and does not open again. The user **stays** on the day, and the sets stay editable. This action is not queued offline.
- **Other controls:** the set timer ("Iniciar timer" → Completar → `log-set`); a "Descanso" rest clock after each done set; EMOM "Completar" and "Desmarcar" → `log-sets` without the queue (a failure opens `app-error`); the exercise detail (`athlete-day.exercise-detail`); the overdue banner → `athlete-coaches`.
- **Happy path end:** the same day screen, closed.
- **Errors:**
  - `athlete-day.save-error`: banner, and the pill goes back.
  - `athlete-day.outbox-pending`: "Cambios sin sincronizar".
  - `athlete-day.outbox-dropped`: the server refused an offline change, or the change waited more than 48 hours. Red banner.
  - `athlete-day.set-edit-error` and `athlete-day.session-end-error`: errors inside the form.
  - `athlete-day.not-found`: bad week or day, from the door.
  - `app-error`: EMOM failures.
- **Side effect:** the trainer's Panel alerts (RPE of 9 or more, notes, skipped exercises).
- **Could not tell:**
  - What does "closes the day" store? A completed flag, a timestamp? The dialog says "closes", but the sets stay editable.
  - After the day, nothing leads back to Hoy except the bottom nav. Is there a "next day" prompt?
  - Is `exercise-detail` a sheet, a modal or an expanded card?
  - Does the "¡Listo!" dialog open while changes still wait in the offline queue?
  - Two descriptions overlap. `log-sets` says a tap on the exercise "clears them all when some are done". `skip-sets` says "The tap that clears an exercise also uses it". Which action really runs on that tap?
  - The picture shows the banner text "Tenés pagos vencidos con Solange, Toni". The arc name is "Tenés un pago vencido".
- **Confidence:** high for structure, medium for the end state.

#### Skip a day or a week (`flows/skip-a-day.yaml`)
- **Who:** athlete or admin.
- **Entry:** `athlete-day` → the "Día" button.
- **Steps:**
  1. `athlete-day`.
  2. `athlete-day.day-picker` ("Elegir Dia". Inferred to be a drawer from `DayPickerDrawer.tsx`; `?picker=open` opens it).
  3. A hold on a day → `athlete-day.skip-day` (a dialog titled "¿Saltar Día?" with Motivo and Nota).
  4. `skip-session`. SA. It is **not optimistic** and not queued offline. "The day picker stays open and reloads".
  5. (optional) A hold on a week → `athlete-day.skip-week` ("¿Saltar Semana?", no reason).
  6. (optional) `skip-week`. SA. Same behavior.
  - Recover: a hold on a skipped day or week → `unskip-day` or `unskip-week` → the same actions.
- **Happy path end:** the picker is still open, and the day shows as skipped.
- **Errors:** `athlete-day.skip-error`.
- **Side effect:** Panel alerts. A day skip shows the reason. A week skip shows "Salteado" for days up to today.
- **Could not tell:**
  - Can the athlete skip future weeks or past days? There is no rule.
  - Does skipping the day the athlete is viewing change that screen behind the picker?
  - Is the Motivo a fixed list or free text? The Panel picture shows "Lesión o dolor", which looks like a fixed option.
- **Confidence:** high.

#### Change an exercise (`flows/change-an-exercise.yaml`)
- **Who:** athlete or admin.
- **Entry:** `athlete-day` → the "…" menu of an exercise. The menu is not modeled as a state: "Hice otro ejercicio…" is a top-level arc.
- **Steps:**
  1. `athlete-day`.
  2. `athlete-day.substitute` ("¿Qué hiciste en su lugar?", a list of exercises from the coach library, the gym library and the global library).
  3. `substitute-exercise`. SA. Not optimistic, and not queued offline. "The day reloads its data and the card shows 'en vez de …'". "Volver al prescrito" uses the same action to undo.
- **Happy path end:** the same day, with the card renamed.
- **Errors:** `athlete-day.save-error`. The action fails when the exercise is not in those libraries.
- **Side effect:** the trainer's week editor row shows "Hizo: …".
- **Could not tell:**
  - Does the list have a search? Inferred yes from `searchExercisesForAthlete.ts` in `entry`.
  - Is the trainer alerted on the Panel? The alert list in `trainer-athlete-dashboard` does not mention substitutions.
- **Confidence:** medium-high.

#### See progress (`flows/see-progress.yaml`)
- **Who:** athlete or admin.
- **Entry:** the "Progreso" bottom-nav tab → `athlete-stats` (`/stats`).
- **Steps:**
  1. `athlete-stats` (Resumen).
  2. (optional) `athlete-stats.body` (Cuerpo).
  3. `athlete-stats.calendar`.
  4. `athlete-stats.day-detail`.
  - Each tab, toggle and arrow "is a link on the same page, and the server draws the page again". The address keeps the view: `?tab=`, `?cuerpo=`, `?month=`, `?day=`, `?range=`. The day detail "is a card on the page". The page is read-only.
- **Happy path end:** a day detail card on the Calendario tab.
- **Errors:** none modeled. A server failure goes to `app-error` (inferred from `nodes/app-error.yaml`).
- **Could not tell:**
  - Does "Ver el día" on the coach reply card open the stats day detail or the workout day? The arc says the stats detail.
  - Can the athlete answer the coach reply? There is no control.
- **Confidence:** high.

### 3.3 Trainer flows

#### Build a program (`flows/build-a-program.yaml`)
- **Who:** trainer.
- **Entry:** `trainer-programs` → "Nuevo".
- **Steps:**
  1. `trainer-programs`.
  2. `trainer-program-new` (`/trainer/programs/new`). Inputs: Nombre, Mesociclo or Continuo, Duración, Notas.
  3. `create-program`. SA. "Then the client opens the program page" (a client navigation).
  4. `trainer-program.no-weeks` ("Armá la primera semana"). The page data selects this state.
  5. `create-program-week`. SA. "Then the client opens the template week editor".
  6. `trainer-program-week` (`/trainer/programs/:programId/week/:weekNumber`).
  7. (optional) `add-exercise-to-block`. SA. "The page reloads its data".
- **Happy path end:** the template week editor.
- **Errors:**
  - `trainer-program-new.form-error`: the name is empty or too long; a mesocycle has no week count.
  - `trainer-program.new-week-error`.
  - `trainer-error`: replaces the page, with no reason, when an add fails.
- **Could not tell:**
  - The new program is unpublished, and "Only 'Editar' publishes it". The flow stops before publishing. See R2.
  - The flow says "The editor autosaves each change". `nodes/trainer-program-week.yaml` says only set values, notes and rest times autosave, and the other controls "save at once and reload the page". The difference is small.
  - Nothing stops a 4-week mesocycle from getting a 5th week (stated). Does any UI warn?
- **Confidence:** high.

#### Assign a program (`flows/assign-a-program.yaml`)
- **Who:** trainer.
- **Entry:** Programas → a program.
- **Steps:**
  1. `trainer-programs`.
  2. `trainer-program` (door `open-trainer-program`: an archived program or one from another gym gives a 404; a personal program redirects to the athlete page).
  3. `trainer-program.enroll` ("Asignar programa", a window with an Atleta select of linked athletes who do not follow the program).
  4. `assign-program-to-athlete`. SA. "The window closes and the list shows the athlete" (the user stays).
- **Happy path end:** the program page, with the athlete in the Atletas section.
- **Errors:** `trainer-program.enroll-error`, when the athlete already has the program or is not linked.
- **Side effect:** `athlete-today` shows the program.
- **Could not tell:**
  - The flow says "The program must have weeks". The action "does not check that the program is published or has weeks". The UI hides the Atletas section when there are no weeks, so the UI enforces it and the server does not. Is that intended?
  - The start date is always the Monday of this week. Can it be changed later? There is no control.
- **Confidence:** high.

#### Program a week for one athlete (`flows/program-a-week.yaml`)
- **Who:** trainer.
- **Entry:** Atletas → an athlete → the Programa tab.
- **Steps:**
  1. `trainer-athletes`.
  2. `trainer-athlete-dashboard`. A row opens the Panel tab.
  3. `trainer-athlete` (the Programa tab, `/trainer/athletes/:athleteId`, door `open-athlete-program`).
  4. `trainer-athlete.new-week` ("Nueva semana"). For the first week, the state is `first-week` ("Armá la primera semana").
  5. `create-program-week` (or `copy-program-week`). SA. "The client opens the template week editor".
  6. `trainer-program-week`.
  7. `add-exercise-to-block`.
- **Happy path end:** the template week editor of the athlete's personal program. "Volver" goes back to the athlete page.
- **Errors:** `trainer-athlete.new-week-error`; `trainer-error`.
- **Could not tell:**
  - A week header opens the template editor "while the athlete calendar has fewer days than the template", else the athlete week editor. How does the trainer know which one they are in? Inferred: the "Copia de" banner and the program-week banner.
  - Week numbers: "highest calendar or template week + 1". This can collide with copies. Not explained.
- **Confidence:** high.

#### Edit an athlete week (`flows/edit-an-athlete-week.yaml`)
- **Who:** trainer.
- **Entry:** Atletas → an athlete. An alert row on Panel opens the week directly.
- **Steps:**
  1. `trainer-athletes`.
  2. `trainer-athlete-dashboard` (an "Atención" row or "Abrir sesión" → week).
  3. (optional) `trainer-athlete`.
  4. `trainer-athlete-week` (`/trainer/athletes/:athleteId/week/:weekNumber`, door `check-trainer`).
  5. `update-sets`. SA. "The editor shows the change at once and saves it 0.8 s after the last change". It also saves on tab hide or close. On failure it retries after 2 s and 5 s, then stops; the next change tries again. It changes only the planned values.
- **Happy path end:** the same editor, with the status "Guardado".
- **Errors:**
  - `trainer-athlete-week.save-error` ("Error al guardar — reintentando").
  - `trainer-error` for the immediate controls.
  - The trainer 404 page for a bad week, an unlinked athlete or an empty week (prose only).
- **Could not tell:**
  - The door is `check-trainer`, which has **no arc to `trainer-not-found`**. The node prose says a 404 shows. So the error path is missing from the graph.
  - If the athlete already logged a set, does the trainer see the logged values next to the plan?
  - The node itself documents a known bug: "Copia de" says a template change copies into a copy that did not start, "But no code copies a template change into a copy".
- **Confidence:** medium-high.

#### Reply to an athlete note (`flows/reply-to-a-note.yaml`)
- **Who:** trainer.
- **Entry:** Atletas → an athlete (the Panel tab opens).
- **Steps:**
  1. `trainer-athletes`.
  2. `trainer-athlete-dashboard`.
  3. `trainer-athlete-dashboard.reply` (an inline form "under the alert"; Cancelar or Escape closes it).
  4. `update-set-coach-notes`. SA. "The form closes and the row shows 'Respondido'" (the user stays).
- **Happy path end:** Panel, with the row marked "Respondido". The reply does not mark the alert as seen.
- **Errors:** `trainer-athlete-dashboard.reply-error`.
- **Side effects:** `athlete-day` (on the set) and `athlete-stats` (the coach reply card).
- **Could not tell:**
  - Can the trainer reply to a day note or end-of-day feedback, or only to set notes? The action name suggests set notes only.
  - The reply "cannot be changed here". Can it be changed anywhere?
- **Confidence:** high.

#### Add an exercise to the trainer library (`flows/add-an-exercise.yaml`)
- **Who:** trainer.
- **Entry:** Biblioteca → Nuevo.
- **Steps:**
  1. `trainer-exercises`.
  2. `trainer-exercises.new-exercise` (an editor window).
  3. `create-exercise`. SA. "The window closes and the list refreshes in place".
- **Happy path end:** Biblioteca, with the new row.
- **Errors:** `trainer-error`, with no reason. A duplicate name also lands here.
- **Could not tell:**
  - Is the typed form lost when the error page replaces the screen?
  - The picture shows "0 ejercicios" in Biblioteca, but the week editor uses many exercises. So weeks can hold global exercises that were not copied, or copies are hidden. The map says a global exercise "comes in only as a copy" (`nodes/trainer-exercises.yaml`). This does not fit the picture.
- **Confidence:** high.

#### Record a payment (`flows/record-a-payment.yaml`)
- **Who:** trainer.
- **Entry:** Pagos → an athlete.
- **Steps:**
  1. `trainer-payments`.
  2. `trainer-payment` (`/trainer/payments/:athleteId`).
  3. `trainer-payment.add-payment` (the "Agregar pago" window, with browser-side checks).
  4. `add-payment`. SA. "The window closes and the list refreshes in place".
- **Happy path end:** the athlete payment page, with the new row and status.
- **Errors:**
  - `trainer-payment.form-error`: a banner at the top of the page, also while the window is open. It covers the browser checks, an athlete who is not in the gym, and a month before the start.
  - A trainer 404 for an athlete the trainer does not bill (prose only; the door `check-trainer` has no such arc).
- **Side effects:** `athlete-coach` (status) and `athlete-day` (overdue banner).
- **Could not tell:**
  - A second payment for the same month "replaces the first, with no other warning". Is that shown anywhere?
  - Partial payments? Refunds?
  - The overdue rule appears only in a picture ("más de 5 días después del vencimiento", `pictures/trainer-payments.desktop.png`), not in the YAML.
- **Confidence:** high.

### 3.4 Admin flows

#### Edit the payments of a pair (`flows/edit-pair-payments.yaml`)
- **Who:** admin.
- **Entry:** `admin-user` → "Pagos" on a linked row.
- **Steps:**
  1. `admin-user`.
  2. `admin-pair-payments` (door `check-admin-pair`).
  3. (optional) `edit-billing` (an inline card form).
  4. (optional) `set-membership-billing`. SA. "The card goes back to view mode".
  5. `add-payment` window.
  6. `add-payment`. SA, which refreshes the page in place.
- **Happy path end:** the same page. "Volver" always goes to the trainer's user page.
- **Errors:**
  - `admin-pair-payments.form-error`.
  - `admin-not-found`: a user is missing, or there is no active membership in a gym of the trainer.
  - `admin-error` when a delete fails.
- **Could not tell:**
  - Admins cannot set the gym fee here. `set-gym-billing` lists `admin` in `roles`, but no admin screen has an arc to it.
- **Confidence:** high.

#### Link a trainer and an athlete (`flows/link-a-trainer-and-athlete.yaml`)
- **Who:** admin.
- **Entry:** Trainers → a trainer (or an athlete page, which offers trainers).
- **Steps:**
  1. `admin-trainers`.
  2. `admin-user`.
  3. `admin-link-trainer-athlete`. SA. It makes the gym (if missing), an active membership, the coach link and a personal program. "The person moves to the linked list in place".
  4. (optional) `admin-pair-payments`, reached by "Pagos" on the row.
- **Happy path end:** the user page, with the new link.
- **Errors:** `admin-user.link-error`, when the "trainer" is not a trainer or the "athlete" is a trainer.
- **Could not tell:**
  - The link skips the 3-slot limit. What does the trainer's slot card then show ("4 / 3")?
  - The list has no search and offers every unlinked person. How does it scale?
- **Confidence:** high.

#### Manage a user (`flows/manage-a-user.yaml`)
- **Who:** admin.
- **Entry:** Atletas or Trainers in the menu, or a count on Inicio.
- **Steps:**
  1. (optional) `admin-home`.
  2. `admin-athletes` (Buscar reloads the page with `?search=`; this is a server search).
  3. `admin-user` (door `check-admin-user`).
  4. `admin-update-user`. SA.
  5. `admin-user.saved` ("Guardado."; "the page data reloads").
- **Happy path end:** the same page with "Guardado.".
- **Errors:**
  - `admin-user.form-error`: duplicate email; a role change for yourself, for the last admin (which cannot happen from the UI), or for a user with links. The Rol select is locked in those cases.
  - `admin-not-found` for an unknown id.
- **Could not tell:**
  - What happens to the data of a user whose role changes from athlete to trainer (sessions, enrollments)?
  - An email change does not end that user's sessions (stated). Is that intended?
  - Admins cannot reset passwords. Can anyone?
- **Confidence:** high.

#### See the app as a user (`flows/impersonate-a-user.yaml`)
- **Who:** admin.
- **Entry:** open a user who is not you → "Ver como este usuario".
- **Steps:**
  1. `admin-athletes`.
  2. `admin-user`.
  3. `start-impersonate`. SA, with no confirm step. A **server redirect** goes to the user's home. The arcs go directly to `athlete-today`, `trainer-athletes` and `admin-home`, while the prose says "/ (the athlete start check)".
  4. `athlete-today`.
  5. `stop-impersonate`. SA, from "Salir" in the red banner. It restores the admin session, then a **server redirect** to `/admin`.
  6. `admin-home`.
- **Happy path end:** `/admin`.
- **Errors:** `admin-user.form-error` when the target is yourself, or when you already see the app as a user.
- **Could not tell:**
  - The banner shows "on every page", but only `athlete-today` has a "Salir" arc. On trainer screens there is no modeled way out except log-out, which also ends the admin session.
  - Does the impersonation session expire before 7 days? "The new session cookie lasts 7 days".
  - No picture shows the banner.
  - Is impersonation blocked for destructive actions? Not stated, so I assume not.
- **Confidence:** medium.

#### Add a global exercise (`flows/manage-exercises.yaml`)
- **Who:** admin.
- **Entry:** Ejercicios, or "Nuevo ejercicio global" on Inicio.
- **Steps:**
  1. (optional) `admin-home`.
  2. `admin-exercises` (search and chips are links that reload with `?search=`, `?type=`, `?muscle=`).
  3. `admin-exercises.create` (a form above the list; Crear stays off while the name is empty).
  4. `admin-create-global-exercise`. SA. "The form closes and the list reloads in place".
- **Happy path end:** the list with the new exercise.
- **Errors:** `admin-exercises.error` (a banner): the name is empty or a duplicate, or the video URL is invalid.
- **Could not tell:**
  - `create-exercise` claims "The admin global create also uses this action", and its failure shows the **trainer** error screen. Which error UI does an admin really see?
- **Confidence:** high (medium for the error path).

#### Edit or delete a global exercise (`flows/edit-a-global-exercise.yaml`)
- **Who:** admin.
- **Entry:** Ejercicios.
- **Steps:**
  1. `admin-exercises`.
  2. `admin-exercises.edit` (the row changes to a form).
  3. `admin-update-exercise`. SA. The row closes and the list reloads.
  4. (optional) `admin-exercises.confirm-delete` (inline Confirmar or No).
  5. (optional) `admin-delete-exercise`. SA. The list reloads.
- **Happy path end:** the list.
- **Errors:** `admin-exercises.error`. The delete fails when a workout uses the exercise or a trainer has a copy. The update fails when the exercise is missing.
- **Could not tell:**
  - The server accepts any exercise id, also a trainer-owned one, and does not check for duplicate names on update. The map flags this, but does not say whether it is a known risk or intended.
- **Confidence:** high.

#### Renew an invite (`flows/renew-an-invite.yaml`)
- **Who:** admin.
- **Entry:** Invitaciones → the "Pendientes" chip → a row with "· vencida" (the chips filter in the browser only).
- **Steps:**
  1. `admin-invites`.
  2. `admin-extend-invite`. SA, which gives 7 more days with the same token. "The row refreshes in place and shows 'Copiar link' again".
- **Happy path end:** the same page.
- **Errors:** `admin-invites.form-error`, when the invite does not exist, is not pending, or did not expire yet.
- **Could not tell:**
  - "Copiar link" has no arc.
  - "The page reads the expiry when it loads". Can a page left open show a stale "vencida" state?
  - The renew does not check the trainer's slots. Does the trainer's slot count then go over 3?
- **Confidence:** high.

#### Revoke an invite (`flows/revoke-an-invite.yaml`)
- **Who:** admin.
- **Entry:** Invitaciones.
- **Steps:**
  1. `admin-invites`.
  2. `admin-revoke-invite`. SA, with no confirm step. "The row refreshes in place and shows no buttons".
  3. (optional, another person later) `invite.revoked`.
- **Happy path end:** the same page.
- **Errors:** the call fails → **`admin-error` page**, not the banner. Revoking an invite that is not pending is a silent no-op.
- **Could not tell:**
  - Why is this error a full error page, when renew uses the banner?
- **Confidence:** high.

### 3.5 Reconstructed flows (not in flows/, built from nodes and arcs)

- **R1 Trainer onboarding (reconstructed).**
  - Steps: `admin-invites` (Rol = Trainer) → `admin-create-invite` → [link sent outside the app] → `invite` → `accept-invite` (**server redirect** to `/`) → `check-today` → **server redirect** to `trainer-athletes` → `trainer-athletes.empty` ("No tenés atletas asignados").
  - The gym is made lazily.
  - Errors: as in invite-a-user.
  - Could not tell: the first-run experience; which page makes the gym.
  - Confidence: medium.
- **R2 Edit or publish a program (reconstructed).**
  - Steps: `trainer-program` → `trainer-program.edit` (a window with Nombre, Notas, "Publicado para los atletas del gym", "Se repite al terminar") → `update-program` (SA; "The window closes and the page refreshes in place").
  - Errors: `trainer-program.edit-error`.
  - Side effect: `athlete-programs`.
  - Could not tell: does unpublishing remove the program from followers?
  - Confidence: high.
- **R3 Archive a program (reconstructed).**
  - Steps: `trainer-program` → `trainer-program.archive` (a confirm, "¿Archivar?") → `archive-program` (SA; then "the client opens the program list").
  - Errors: `trainer-program.archive-error`.
  - Athletes keep their copy, and their enrollments stay active. Does Hoy still show an archived program? `check-today` says a followed program "is not archived", so the card disappears (inferred).
  - Confidence: high.
- **R4 Remove an athlete from a program (reconstructed).**
  - Steps: `trainer-program` "Quitar" (shown only on an active enrollment) → `cancel-enrollment` (SA, no confirm). It deletes the copied days that were not started. "The list refreshes in place".
  - Errors: `trainer-error`.
  - Confidence: high.
- **R5 Edit week content (reconstructed; one editor, two screens).**
  - `trainer-athlete-week` and `trainer-program-week` share the same arcs.
  - Blocks: "Agregar entrada en calor", "Agregar bloque" and "+ Vuelta a la calma" → `create-block-on-day`. "Eliminar bloque" → confirm window → `delete-block` (the letters shift). Reps or EMOM → `set-block-type`; EMOM asks to confirm when an exercise has more than 1 series; the minutes go from 5 to 90 in steps of 5.
  - Exercises: "Agregar" (typed name) → `add-exercise-to-block`, or the picker window → pick (`add-exercise-to-block` or `replace-exercise`), "Global" (`copy-global-exercise`, then add or replace), or "Crear" → type → `create-exercise`, then add or replace. The exercise menu: Mover arriba/abajo → `reorder-exercise`; Marcar c/lado → `update-exercise-per-side`; Descanso propio → `update-exercise-rest`; Eliminar → confirm → `remove-exercise-from-block`. ± series → `update-exercise-series-count` (refused on EMOM).
  - Autosaved, optimistic edits: `update-sets`, `update-day-notes`, `update-block-comment`, `update-exercise-comment`, `update-block-rest`, `update-exercise-rest` → `save-error`.
  - Immediate edits: everything else. They save, then "reload the page". Errors go to `trainer-error`.
  - Week menu: "Más opciones" → "Eliminar semana" → "Confirmar eliminar" → `delete-week` (athlete; also deletes logged sets!) or `delete-program-week` (template). Then a client navigation to the next week, else the previous week, else the athlete or program page.
  - Athlete week only: "Editar fecha de inicio" (last week only) → `update-week-start-date`.
  - Confidence: high for structure. Could not tell: whether "reload" means `router.refresh` or a full reload, and how undo works (there is none).
- **R6 Edit the athlete profile (reconstructed).** `trainer-athlete` "Editar" → `edit-profile` window (session length 60 or 75, injuries, notes) → `update-athlete-profile` (SA; "The window closes and the card shows the change"). Errors: `profile-error` ("Ese atleta no es tuyo"). Confidence: high.
- **R7 Copy a week (reconstructed).** `trainer-athlete.new-week`, `first-week` or `trainer-program.new-week` → `copy-program-week` (Semana fuente, Atleta) → client opens `trainer-program-week`. Errors: `new-week-error`. Could not tell: which error state shows depends on the origin screen, and the arcs list both. Confidence: medium.
- **R8 Dismiss or restore an alert (reconstructed).** `trainer-athlete-dashboard` "Marcar como visto" → `dismiss-alert` (the action has no arcs, so the user stays; "The page refreshes and the row moves to 'Vistos'"). "Restaurar alerta" → `restore-alert`. "When it fails, nothing changes and no message shows." Confidence: high.
- **R9 Trainer views athlete progress (reconstructed).** `trainer-athlete-dashboard` → the Progreso tab → `trainer-athlete-stats` (Esta semana or Último mes change the URL and reload). `trainer-athlete-stats.no-records` "Ir a entrenar" → `/` → bounced to Atletas: a documented bug. Confidence: high.
- **R10 Set the gym fee (reconstructed).** `trainer-payments` "Guardar" (Cuota mensual, Moneda ARS or USD) → `set-gym-billing` ("The form shows 'Guardado' and the list refreshes in place"). Errors: `fee-error` ("Monto inválido" comes from the browser). The fee form is hidden when there are no athletes. Confidence: high.
- **R11 Set an athlete fee, as a trainer (reconstructed).** `trainer-payment.edit-billing` → `set-membership-billing`. Confidence: high.
- **R12 Delete a payment (reconstructed).** `trainer-payment` or `admin-pair-payments` "Opciones del pago" → menu → Eliminar → "Confirmar eliminar" (the menu item changes) → `delete-payment` (SA; "The list refreshes in place"). Errors: `trainer-error` or `admin-error`, with no reason. Confidence: high.
- **R13 Export the payments (reconstructed).** `trainer-payments` "Exportar CSV" → `export-payments-csv`, a **route handler** (`door: /trainer/payments/export`, `route.ts`). It downloads a CSV and the page stays. A user who is not a trainer gets a 401. Confidence: high.
- **R14 Revoke a trainer invite (reconstructed).** `trainer-invites` "Revocar" → `revoke-trainer-invite` (no confirm; the list refreshes; the slot is freed). Errors: `trainer-error`. Confidence: high.
- **R15 Edit or bulk-retype library exercises (reconstructed).** `trainer-exercises` row or "Editar" → `edit-exercise` window → `update-exercise`. "Seleccionar" → `selecting` → Peso, Corporal or Tiempo → `bulk-update-exercise-type`. Errors: `trainer-error`. Confidence: high.
- **R16 Unfollow a program (reconstructed).** `athlete-programs` "Dejar de seguir" → `unfollow-program` (no confirm; "The list reloads in place"). The added days stay. Errors: `follow-error`. Confidence: high.
- **R17 Browse past weeks (reconstructed).** `athlete-profile` "Ver semana" → `athlete-week` (`?week=N`, arrows on the same page) → a day row → `athlete-day`. Error: `athlete-week.not-found`. Confidence: high.
- **R18 Unlink a trainer and an athlete, as an admin (reconstructed).** `admin-user` "Quitar" → `admin-unlink-trainer-athlete` (no confirm; the person moves in place; the membership is suspended if this was the last link). Errors: `admin-error`. Confidence: high.
- **R19 Admin uses the athlete app (reconstructed).** Any admin screen "Mi perfil" → `athlete-profile` → the athlete pages; "Panel de admin" → `admin-home`. Confidence: high.
- **R20 Overdue payment (reconstructed).** `athlete-day` banner "Tenés un pago vencido" (strong-link) → `athlete-coaches` (VENCIDO badges) → `athlete-coach` (read-only). The athlete cannot pay in the app. Confidence: high.
- **R21 Offline sync (reconstructed, system).** `sync-outbox` runs in the browser on a schedule door ("When an athlete page opens, when the phone is online again, when the tab shows again, and every 30 seconds while changes wait"). It holds at most 200 changes and sends them in order. When the server refuses a change, or after 48 hours, it goes to `athlete-day.outbox-dropped`. Confidence: high.
- **R22 Developer previews (reconstructed, internal).** Signed in → type `/preview` → `preview` → one of 4 previews. "Volver" returns. The week editor and dashboard previews call real actions with fake ids, which fail. `/admin/design` is the same idea for admins. Confidence: high.

## 4. Screens, actions and states not in any flow

I computed these by script: 64 nodes and about 100 states appear in no `flows/*.yaml` step. Grouped:

### Door checks (13 actions, no incoming arcs by design)
- The nodes: `check-admin`, `check-admin-user`, `check-admin-pair`, `check-athlete`, `check-coach`, `check-coaches-athlete`, `check-day`, `check-invite`, `check-session`, `check-signed-out`, `check-today`, `check-trainer`, `check-week`, plus `open-athlete-program` and `open-trainer-program`.
- What they are for: the server-side guard and loader of each URL (middleware, layout, then page). Each one lists where a failed check goes.
- They are the best source for per-role redirects. They are reached only through `door.action`, never through arcs.

### Error and not-found screens
- `app-error` is the root error page. It reports to Sentry. It belongs to the athlete surface, but it also covers the sign-in pages.
- `admin-error`: this one does **not** report to Sentry.
- `admin-not-found`, `trainer-error`, `trainer-not-found`.
- What they are for: the catch-all landing for failed loads and for the many actions that "replace the page" on failure.
- The athlete "Página no encontrada" pages are states (`athlete-day.not-found`, `athlete-week.not-found`, `athlete-coach.not-found`), not screens.
- `nodes/trainer-athletes.yaml` mentions a root 404 ("/trainer has no page and shows the 404 page of the app"), but there is no node for it.

### Trainer actions not in flows
- Week editor: `create-block-on-day`, `delete-block`, `set-block-type`, `reorder-exercise`, `replace-exercise`, `remove-exercise-from-block`, `copy-global-exercise`, `update-exercise-per-side`, `update-exercise-series-count`, `update-exercise-rest`, `update-block-rest`, `update-block-comment`, `update-day-notes`, `update-exercise-comment`, `update-week-start-date`, `delete-week`, `delete-program-week`, `copy-program-week`.
- Programs: `update-program` (publish), `archive-program`, `cancel-enrollment`.
- Athletes, library, invites and payments: `update-athlete-profile`, `dismiss-alert`, `restore-alert`, `update-exercise`, `bulk-update-exercise-type`, `revoke-trainer-invite`, `set-gym-billing`, `delete-payment`, `export-payments-csv`.
- All of these are covered by R2–R15 above. Main gap: **publishing a program**, the step that makes the athlete "Follow a program" flow possible, is in no flow.

### Athlete actions not in flows
- `log-set` (toggle one set), `skip-set` and `skip-sets` (long-press skip), `unfollow-program`, `sync-outbox` (the offline job).
- They are part of training and following programs. They are used in every real session.

### Admin nodes not in flows
- `admin-admins`: the list of admins. You reach it from the Inicio tile, or from "Volver" on the user page of an admin.
- `admin-unlink-trainer-athlete`: covered in R18.
- `admin-design`: the developer reference page. It has no incoming arc ("you type /admin/design").

### Trainer screens not in flows
- `trainer-athlete-stats` (the Progreso tab). See R9.

### Previews (internal)
- `preview`, `preview-dashboard`, `preview-session-end-modal`, `preview-timer`, `preview-week-editor`.
- What they are for: developers see components with mock data.

### States not in flows, by type
- **Error states (about 35)**, for example `login.wrong-credentials`, `login.rate-limited`, `invite.invalid`, `invite.expired`, `athlete-day.save-error`, `athlete-day.outbox-dropped`, `trainer-program.archive-error`, `admin-user.link-error`, `trainer-payments.fee-error`. Each one is an inline banner or a form error on its own screen. Only the flows' prose mentions them; no flow lists one as a step.
- **Empty states (about 15)**, for example `trainer-athletes.empty` ("No tenés atletas asignados"), `trainer-programs.empty`, `trainer-exercises.empty`, `athlete-coaches.no-coaches`, `athlete-programs.no-programs`, `admin-home.empty`, `trainer-invites.empty`, `trainer-payments.empty` ("Sin membresías"). They are first-run screens. Several have a call-to-action arc, for example `trainer-programs.empty` → Crear programa.
- **Confirm and menu states (about 15)**:
  - `*.confirm-delete`, `*.confirm-remove`, `*.confirm-delete-week`: inline "Confirmar eliminar" swaps;
  - `*.payment-menu`, `*.exercise-menu`, `*.week-menu`: menus;
  - `delete-block` and `emom-confirm`: confirm windows;
  - `trainer-program.archive`: a dialog.
- **Editing windows and drawers**: `trainer-program.edit`, `trainer-athlete.edit-profile`, `trainer-exercises.edit-exercise`, `*.set-drawer`, `*.picker`, `*.picker-type`, `trainer-athlete-week.edit-week-start`, `trainer-payment.edit-billing`.
- **Athlete-day sub-states**: `set-timer`, `rest-timer` (Descanso), `exercise-detail`, `unskip-day`, `unskip-week`, `outbox-pending`. These are timer overlays and recover dialogs.
- **Hoy outcomes**: `athlete-today.week-complete` ("No te quedan entrenamientos") and `athlete-today.program-complete` ("Completaste este programa"). These are end-of-program and end-of-week screens.
- **Filter or search views**: `admin-athletes.search`, `admin-trainers.search`, `admin-exercises.filtered`, `preview-dashboard.changed`. They are the same page with query parameters.
- **Data-driven variants of the trainer athlete page**: `trainer-athlete.unlinked` ("Sin entrenamientos") and `trainer-athlete.first-week`.

## 5. How well the map served you

### Most useful
- **Node `what` prose.** It is dense and specific. It says what moves, what stays, which fields, which limits (3 slots, 7 days, 10 tries in 15 minutes, 0.8 s debounce, 200-item queue, 48 hours) and even **known bugs** (`trainer-athlete-stats`, `trainer-athlete-week` "Copia de", `features/component-previews.yaml`). About 80% of what I know came from here.
- **`states` with their own arcs.** They let me see dialogs, menus, pickers and confirms as places, and reconstruct same-screen interactions.
- **`door` + `check-*` actions.** These give the per-URL guard and every redirect for a wrong role. They are the best permission source.
- **`kind: side-effect` arcs** (19 of them). They are the only cross-role links, and they gave me the main loop.
- **`sources/database.yaml`.** It is a compact domain glossary (gym, membership, coach link, personal program vs gym program, template week vs calendar copy, invite lifecycle, payments). Without it, "materialize" and "personal program" would be opaque.
- **Pictures.** They confirmed layout (trainer sidebar vs phone bottom bar, no phone logout), copy text, and the data model (slots 3/3, "Mesociclo de 4 semanas", "Los cambios se aplican cuando el atleta elige el día en Hoy"). They also exposed 3 mismatches (see below).
- **`control` on arcs** (cta, button, row, link). It helped me tell primary actions from navigation.

### Noise or confusing
- **Menu arcs:** 178 of 669 arcs (27%) are `menu: true` repeats of the same 5–7 nav items on every screen. They dominate the arc lists and hide the real arcs.
- **`modules/*.yaml`:** path globs only, with no `what`. They were almost no help for behavior. `modules/athlete-app.yaml` even carries a glob workaround comment.
- **`zones/*.yaml`:** title only. The language is mixed ("Perfil", "Progreso" vs "Users", "Payments"), and two zones are both called "Invitaciones". The home screens `athlete-today` and `trainer-athletes` have no zone.
- **`appmap.yaml people` and `control.yaml`:** these are about who maintains the map, not about app users. I briefly confused `people` with app users.
- **Spanish control names with no English gloss.** "Saltear", "Dejar de seguir", "Vincular" and "Quitar" are fine for me, but a reader who does not speak Spanish would struggle.
- **Duplicate arcs for viewport variants** (two "Crear invitación" arcs on `admin-home`, one `cta` and one `button`) with no field that says why.

### Contradictions and signs of stale content
1. `surfaces/athlete.yaml` `audiences: [athlete]` vs `roles: [athlete, admin]` on all of its nodes. `surfaces/auth.yaml` lists all three roles for a signed-out surface.
2. `create-exercise` says "The admin global create also uses this action", and its failure shows `trainer-error`. But `admin-create-global-exercise` is its own action, with banner errors. `update-exercise` and `set-gym-billing` list `admin` in `roles`, and no admin arc reaches them.
3. `features/trainer-panel.yaml` says "two tabs" (Panel, Progreso). The pictures show three (Panel, Programa, Progreso), and the Programa tab belongs to `week-programming`.
4. The arc name "Tenés un pago vencido" (`nodes/athlete-day.yaml`) vs the picture "Tenés pagos vencidos con Solange, Toni".
5. `pictures/athlete-programs.phone.png` shows "Seguir" on a program that `pictures/trainer-program.desktop.png` shows as assigned and active to the same athlete.
6. `pictures/trainer-exercises.desktop.png` shows "0 ejercicios", while the week editor pictures use many exercises. The node says a global exercise enters only as a copy.
7. Redirects are modeled in two ways:
   - `log-in` and `start-impersonate` arcs go **directly** to each role's home;
   - `accept-invite` has only an arc to `athlete-today`, and the trainer's onward redirect is in prose ("A new trainer then goes on to /trainer/athletes");
   - `start-impersonate` prose says "/ (the athlete start check)", but its arcs skip `/`.
8. Missing door-failure arcs:
   - `trainer-athlete-week`, `trainer-program-week` and `trainer-payment` all use the door `check-trainer`, which has no arc to `trainer-not-found`, but their prose says a 404 shows;
   - unlinked access gives three different outcomes, which the map documents only in prose: Panel shows `trainer-error`, the week editor shows a 404, and the Programa tab shows "Sin entrenamientos".
9. `flows/build-a-program.yaml` says "The editor autosaves each change". The node says only set values, notes and rest times autosave.
10. `flows/assign-a-program.yaml` says "The program must have weeks". The action does not check it; only the UI hides the control.
11. `flows/join-with-an-account.yaml` says a signed-in person "uses Mis entrenadores". The action's error text tells them to log out.
12. `trainer-athlete-dashboard` and `trainer-athlete-stats` "Volver" both go to `trainer-athlete` (the Programa tab), not to Atletas. This may be right if the athlete root URL is the Programa tab, but it reads like an error.
13. The impersonation banner is "on every page", but the only "Salir" arc is on `athlete-today`.

### How I represented things in my head, what the map gave, and what was missing
- **Server actions.**
  - Given: `kind: action` + an `entry` path. I inferred server action vs route handler vs middleware vs client job from the path shape (`actions/*.ts`, `route.ts`, `middleware.ts`, `OutboxSync.tsx`). Only `export-payments-csv` has a door address, which marks it as an HTTP endpoint. `sync-outbox` says "runs in the browser".
  - Missing: an explicit `runs: server-action | route | middleware | client | job` field.
- **Redirects vs navigation.**
  - Given: move arcs from an action to a screen, plus prose phrases ("server redirect" 10 times, "client navigation" or "the client opens" about 8 times).
  - Missing: the arc does not say *which* (server 3xx vs client router push). With an action that has several move arcs (`materialize-program-session`, `delete-week`, `delete-program-week`, `copy-program-week`), the arc does not say which control or which condition picks the branch.
- **Same-screen changes (SPA-like).**
  - Given: the SCHEMA rule "no move arc = stays", and prose such as "refreshes in place", "reloads in place", "the window closes", "optimistic: the pill changes at once, before the server answers", "not optimistic", "queued offline". States carry the dialogs, drawers, menus and inline forms.
  - Missing: a `presentation` field on states (modal, drawer, inline, menu, banner) and an `update` field on actions (optimistic, refresh-in-place, full reload, none). Today, I must parse English to know whether the URL changes. Query-string views (`?tab=`, `?block=`, `?picker=open`, `?week=`, `?search=`) exist only in prose.
- **Error flows.**
  - Given: `error: true` on nodes and states, and about 100 arcs into error targets (20 of them to `trainer-error`). This works well. I could see clearly that the trainer app mostly fails to a full-page error with no reason, while athlete and admin forms fail inline.
  - Missing:
    - which errors are the browser's and which are the server's (only `fee-error` says so);
    - the error messages, which appear only sometimes;
    - door-level 404 arcs (item 8);
    - "Reintentar" on the error pages, which is prose and has no arc;
    - that `invite.invalid`, `invite.revoked` and `invite.expired` are dead ends: I could only see it from the absence of arcs.
- **Per-role permissions.**
  - Given: `roles` on nodes, plus the `check-*` door actions with their redirect arcs. Combined, they gave a good matrix. Fine-grained server rules (owner or coach of a gym, linked athlete, 3 slots) are only in prose.
  - Missing:
    - a role matrix in one place;
    - agreement between `surfaces.audiences` and `nodes.roles`;
    - an explicit statement that "admin is also an athlete";
    - what impersonation changes.

### As a zoomable diagram
- **Widest zoom (the whole app, about 6 boxes).**
  - Show:
    - the signed-out entry (login, invite link);
    - the three apps (Athlete phone, Trainer desktop, Admin desktop);
    - a small "Developer" box, collapsed;
    - the database.
  - Edges, aggregated with counts:
    - login and invite → each home;
    - **trainer → athlete** (assign, publish, reply, fee and payments: side effects to `athlete-today`, `athlete-programs`, `athlete-day`, `athlete-stats`, `athlete-coach`);
    - **athlete → trainer** (skips, RPE, notes, feedback, substitution, accept or leave coach: side effects to `trainer-athlete-dashboard`, `trainer-athlete-week`, `trainer-athletes`);
    - admin → trainer and athlete (impersonate, link).
  - Hide: all menu arcs, all error arcs, door checks, states and actions.
- **Middle zoom (one app).**
  - Show zones as regions and screens as nodes.
  - Collapse the 178 menu arcs into one nav bar per surface.
  - Fold each `screen → action → screen` into a single labeled edge. Draw it solid for a navigation, as a self-loop for "stays", and dashed for side effects.
  - Bundle error arcs into a badge per screen ("→ trainer-error ×N").
  - Show the door lock as a role chip, plus the redirect target for other roles.
  - Highlight flows as paths when one is selected.
  - Merge `trainer-athlete-week` and `trainer-program-week` into one "Week editor" node with a toggle, since their arcs are the same.
  - Merge the Panel, Programa and Progreso tabs into one "Athlete detail" cluster.
- **Closest zoom (one screen).**
  - The screen picture, with every control as an arc (its picture or label).
  - The states as a tray: dialogs, drawers, menus, confirms.
  - Each action as a dot, with its outcome branches labeled by condition (success → where, and how: redirect, client navigation or refresh; failure → which error state), badges for optimistic and offline-queued, and the server rules ("fails when …").
  - Side effects to other roles' screens as dashed stubs.
  - Combine:
    - Restar, Sumar, a cell edit and Listo → `update-sets`;
    - the 3 "Agregar …" block buttons;
    - the `Volver` variants;
    - the desktop and phone duplicate controls (one arc with a viewport tag).

### Top 10 things to add or change
1. **Action outcome fields.** On each action's move arc, add `via: server-redirect | client-nav`. On the action, add `update: optimistic | refresh-in-place | none` and `offline: queued | no`. Today, this lives only in prose phrases.
2. **Condition or trigger on branch arcs:** `when:` or `from_control:`. Examples: `materialize-program-session` → `athlete-day` only for "Entrenar"; `delete-week` → next week / previous week / athlete page; `copy-program-week` → `trainer-athlete.new-week-error` only from the athlete page.
3. **Complete the door-failure arcs**, and model redirects one way:
   - Give `trainer-athlete-week`, `trainer-program-week` and `trainer-payment` door actions with a `trainer-not-found` arc.
   - Either every role redirect goes through `/` (`check-today`) or none does. Make `accept-invite`, `log-in` and `start-impersonate` agree.
4. **Viewport tag on arcs** (`only: desktop | phone`). The trainer's logout, the admin-home duplicate buttons, and the trainer phone bottom bar need it. Without it, the graph says something false: that a trainer can log out on a phone.
5. **`presentation` on states:** `modal | drawer | inline | menu | confirm | banner | tab | query-view`. Add `address` for query-string views (`?tab=`, `?picker=open`, `?block=`).
6. **Global layout elements** as their own nodes with `on: every page of <surface>`: the impersonation banner with "Salir", the athlete overdue banner, the offline banners, the sidebar or bottom nav. This would also replace the 178 repeated menu arcs.
7. **A role matrix** in `appmap.yaml` or the surfaces: who passes each surface door, and where others go. State that an admin acts as an athlete. Make `surfaces.audiences` match `nodes.roles`. List the server-side permission rules (gym owner or coach, linked athlete, slots) as structured `requires:` on actions.
8. **Close the graph gaps:**
   - add a message node for the admin invite link, and "Copiar link" arcs on `admin-invites`;
   - add an arc from Hoy to the week view;
   - add "Reintentar" arcs on the error pages;
   - add a root not-found node.
9. **Flows for the missing journeys:**
   - publish a program (the precondition of "Follow a program");
   - trainer onboarding;
   - archive or remove enrollment;
   - delete a payment;
   - set the gym fee and export;
   - dismiss or restore alerts;
   - unlink;
   - unfollow;
   - edit the week content (one flow for the editor).
   
   Also give each flow an explicit `end:` (where the user is left) and `errors:` (the error states it can hit).
10. **`known_issues:` and `glossary:`:**
    - Move the bugs in prose ("This is a bug in the app", "no code copies a template change", previews calling real actions, the server accepting any exercise id) to a structured field, so readers do not take them as intended behavior.
    - Add an English gloss for the Spanish control names.
    - Link `sources/database.yaml` terms (personal program, template week, calendar copy, slot, membership) from the nodes that use them.

### Pictures not viewed
I viewed 27 pictures:
- athlete: today, day, profile, coaches, coach, programs, week, stats (all phone);
- trainer: athletes (phone), athlete-dashboard, athlete-week, athlete, athlete-stats, program, program-week, programs, program-new, exercises, payments, payment (desktop);
- invites: trainer-invites (phone), invite (phone);
- admin: home (desktop and phone), invites, user, exercises, pair-payments, trainers (desktop);
- error and auth: trainer-not-found (desktop), login (phone).

**Not viewed:** admin-athletes, admin-admins, admin-design, admin-not-found (both sizes), the desktop versions of the athlete screens, and most phone versions of the trainer and admin screens.
