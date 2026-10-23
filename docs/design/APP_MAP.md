# Design: the app map

> The technical layer, the modules inside an open action and the files and modules in the details left the app map with #177 (D-177-1: the map shows no code). This document is design history: it still describes them.

**Status:** built on branch `claude/appmap-map-feature-eac942`, steps 1 to 8, one commit each. Antonio answered the five decisions on 2026-10-10 (section 9). There is no ticket.

What the build changed from this plan:
- Step 1 came first: with D-40 answered, the later steps use the final words.
- The E2E review flow starts on Implementation now. Its first step was the Map, and the e2e summary of the lanes moved there with the lanes.
- A feature step of a flow is an error in v5 (D-42). The loader still reads a v4 flow, for old commits.
- Pictures stay empty: no node has one yet.
- A zone is not a decision scope. Nothing asks for it yet.
**Spec:** [`app-map/app-map-design-brief.md`](app-map/app-map-design-brief.md) (Antonio, 2026-10-10) and its eight sheets. The brief holds the product rules and the rejected ideas. This file is the technical plan: the files, the checks, the page, the drafting method and the order of the work. The brief says the data format is not part of the spec, so the format here is a proposal.

## What it is

The app map is a 2D graph of an app: places (nodes) and the ways between them (arcs). A person enters by a door and walks a few steps at a time. AppMap draws it on the Map page, from files in `.map/` that an agent drafts from the code. The goal is the one of AppMap: a person understands an app that agents built faster than they can follow, without reading code.

Two things make it an AppMap feature and not a drawing:

- **It is drafted from code, on any project.** The onboarding skill gets a step that reads routes, controls, redirects, forms, emails, webhooks and schedules, and writes the nodes, arcs and doors. The developer answers what the agent guessed.
- **It links to what AppMap has.** A node links to its code (`entry`), to its feature (so control, decisions and packs still apply), to its roles (the `audiences`) and to the modules that build it. Flows and surfaces are the same things, with the same names.

## How it fits what AppMap has

The brief's table "AppMap and this map" decides the words. In short:

| In the brief | In AppMap today | Plan |
|---|---|---|
| Surface | Surface (`.map/surfaces/`) | Same files. A node names its surface. |
| Role | `audiences` in `appmap.yaml` | Same list. A node names its roles. |
| Flow | Flow (`.map/flows/`) | Same files. A step names a node (D-42). |
| Link to code | `entry` | Same field, on a node. |
| Module | Zone (`.map/zones/`, an area of the code) | The same thing. Step 1 renames it to module (D-40). A node lists its `modules:`, as a feature does. |
| Zone (an area of the map) | Nothing yet | New, with the rename (step 1). |
| Screen, state, error, message, third-party page, CLI, action | Nothing | New: `.map/nodes/`. |
| Data source, third-party service | A requirement of kind database or service | New: `.map/sources/`. A source can link to its requirement. |
| Feature | Feature | Stays. Not drawn. A node can link to one, so control, decision scopes, e2e coverage and `map check` keep working. |
| Control, decisions, owners, what changed, trust | Control, decisions, owners | Not on the map in this round (the brief says later). The details of a node show them through its feature. |

The map stores no work status, and it holds no values of a screen (brief, node rule 4).

## 1. The files

New directories under `.map/`, read like the others: a missing directory reads as empty. They come with schema v5 (D-40), so the words are module and zone from the start.

### 1a. Nodes: `.map/nodes/<id>.yaml`

One file for each place or action, one id namespace, and `kind` tells them apart. Arcs sit on the node they leave from, because the control that starts an arc is on that node. States sit inside their screen.

```yaml
# .map/nodes/sign-up.yaml
id: sign-up
kind: screen                      # screen | message | third-party | cli | action
surface: mission-control
title: Sign up
roles: [member]                   # audience ids. None: everyone has it. The only list of roles: doors and arcs read their lock from it
entry: [web/src/app/auth/signin]  # the code that builds it. Each path must exist
feature: sign-in                  # optional: its feature. Control, decisions and e2e coverage come from it
modules: [web-auth]               # the modules that build it. Default: the feature's
picture: docs/screenshots/sign-up.png   # optional
door:
  address: /signup                # the URL. For a CLI, the command. A `:id` in it is the data the door needs
  main: true                      # an entry the product wants. The quick move lists main doors
  single_use: false
  action: open-sign-up            # optional: the dot of the door (the check, the fetch, where a failed check goes)
arcs:
  - name: Create account          # the text of the control
    to: create-account            # a node id. `<screen>.<state>` for a state. A screen alone lands on its default state
    control: cta                  # cta 10 | button 6 | row 5 | plain 4 | strong-link 3 | link 2 | faint-link 1.5. Or `weight: 8`
    inputs: [Name, Work email, Password]
  - name: Log in
    to: log-in
    control: link
    menu: true                    # a menu arc: set by hand. The map draws a faint menu line, never the arc
states:                           # the screen itself is the default state: good, with the door. A state has no door
  - id: check-your-email          # its node id is sign-up.check-your-email
    title: check your email
  - id: email-in-use
    title: Email already in use
    error: true
```

```yaml
# .map/nodes/create-account.yaml
id: create-account
kind: action
title: Create account
modules: [accounts, email]        # the modules it runs through. Its data sources come from the modules
arcs:                             # a branch leaves from here. An arc from an action needs no name and no control
  - to: sign-up.check-your-email
  - to: sign-up.email-in-use
  - name: sends the confirm email
    to: confirm-email
    kind: side-effect             # move (default) | side-effect. A side effect leaves from an action only
```

```yaml
# .map/nodes/confirm-email.yaml
id: confirm-email
kind: message
channel: email                    # email | slack | push | sms | github | other
title: "Email: confirm"
modules: [email]                  # the module that sends it
arcs:
  - name: Confirm
    to: dashboard                 # a link in a message goes through the dot of the door of that node
    control: cta
```

```yaml
# .map/nodes/daily-digest-job.yaml
id: daily-digest-job
kind: action
title: Daily digest
modules: [digest]
door: { schedule: "every day, 08:00" }   # a clock door: time opens it. Actions only. A webhook receiver has an address instead
arcs:
  - { to: daily-digest, kind: side-effect }
```

```yaml
# .map/nodes/map-cli.yaml
id: map-cli
kind: cli
surface: cli
title: map (CLI)
door: { address: "npx -y github:atralice/appmap", main: true }
arcs:                             # each command is an arc, to the action that runs it
  - { name: map validate, to: validate, control: plain }
  - { name: map pack, to: pack, control: plain }
```

A third-party page is `kind: third-party` with `owner: GitHub` (the company). A 404 page is a screen with `error: true` and a door. A screen with states cannot be an error itself: the default state is good (brief, node table).

Derived, never stored: the kind of an arc (good or error, from the node it lands on), its lock (the roles of the node it lands on), the lock of a door, the width of an arc (from its control), and the default main door of a surface (its first main door by title). `start: <node id>` in `appmap.yaml` names the door the map opens at. Without it, the first main door by title.

### 1b. Sources: `.map/sources/<id>.yaml`

The two technical nodes that are not code. They show only in the technical layer.

```yaml
id: database
kind: data                        # data (a module reads or writes it) | service (a module calls it)
title: Our database
what: users · sessions
owner: ours                       # ours | third-party. Default: data is ours, a service is third-party
requirement: postgres             # optional: the item in requirements.yaml
```

### 1c. Technical arcs, on the modules

The module files (today's zone files) get three optional lists. `deps` is the arc "uses" (the brief: close, same shape). One arc for each pair of nodes, however many calls are behind it.

```yaml
id: accounts
title: Accounts
paths: [web/src/lib/auth.ts, web/src/lib/invites.ts]
deps: [email]                     # uses
reads: [database]
writes: [database]
calls: [github-api]
```

### 1d. Flows

A step names a node: `- node: sign-up` (D-42). Feature steps go away: step 3 rewrites AppMap's flows with nodes, once the nodes exist. A feature is a step of a flow when a node that links to it is a step. So the flow-or-internal rule (D-145-4), the packs and the control of a flow (D-37) read the features through their nodes. The six flows of #148 come after step 3. The Flow view draws the steps in order. Between two steps it shows the heaviest arc.

### 1e. Zones as areas of the map

```yaml
# .map/zones/tickets.yaml   (after step 1, the areas of the code are modules)
id: tickets
title: Tickets
surface: mission-control
```

A node names its zone with `zone: tickets`, or none. A node in no zone sits in the surface, between the zones, and the map can draw it more than once (brief, "Surfaces and zones").

## 2. Rules and where they live

| Rule (from the brief) | Where |
|---|---|
| An arc joins exactly two nodes: `to` names a node, or a `<screen>.<state>`, that exists | validator (error) |
| A door is the only arc from outside. A state has no door | validator (error) |
| The default state is good and alone has the address. A screen with states is not an error | validator (error) |
| Roles live on the node only. `roles` are audience ids | validator (error). The lock is derived |
| Each control makes its own arc. Arcs are never merged | by construction (a list of arcs). The renderer draws every one |
| A branch happens at a node. An arc from a screen has one `to` | by construction |
| A side effect leaves from an action | validator (error) |
| An arc from a screen has a name (the text of the control). From an action it can have none | validator (error) |
| A control is one of the scale, or a `weight` above 0 | validator (error) |
| A clock door (`schedule`) is on an action. A door has `address` or `schedule`, not both | validator (error) |
| A node is in one zone or none. The zone is in the node's surface | validator (error) |
| One technical arc for each pair: `deps`, `reads`, `writes` and `calls` list each id once | validator (warning) |
| `entry`, `picture`, `feature`, `surface` and `modules` exist | validator (error; drift, as for a feature) |
| `start` names a node with a main door | validator (error) |
| A step of a flow names a node that exists | validator (error) |
| The menu mark is set by hand | the skill proposes it, the developer confirms it (checked versus guessed) |
| The map does not draw what is obvious (no session: log in; no such id: 404) | inside the action of the door. The skill puts them there |
| The map shows one role at a time. A locked arc is dashed and grey | renderer |
| A door with a check (`door.action`) has a dot on its door icon. Each door draws its own copy of the check. A double-click opens it in the place of the card, which moves right: one arc to the place (the door opens) and one to each outcome of the check, with its name. An arc out of a check is never locked: the check decides. A link in a message goes in through the check. A walk of a flow whose first place has a check starts with what the check decides | renderer |
| A menu arc is never drawn as an arc. It is a faint menu line with the menu icon: one line for two places, half seen, with no arrow and no name, lit or not. Only the lines from the selected place (where its menus lead) show, and one line for a place that has no other line. A place that a drawn arc joins gets no menu line. A line with an arc that is locked for the role is dashed. The menu layer shows or hides the lines | renderer |
| Back is always an arc | removed for now: the map draws no Back arc. The trail goes back to a place that you selected |
| Dead ends, orphans, arcs that do the same thing | later (brief) |

Everything that the map derives (the kind of an arc, the lock, the weight, the default doors, the stack of a screen, the technical arcs of an action from its modules) lives in one pure function in core, so the CLI, the web app and the preview agree.

## 3. Core

- **Types:** `Node` (one interface with `kind`), `State`, `Arc`, `Door`, `Source`, the three lists on `Module`, `node` in the place of `feature` on `FlowStep`, `start` on `AppMapConfig`. `featureFlows` and `flowFeatures` read the features through the nodes. `AppMap` gets `nodes` and `sources`. The field lists for the unknown-field warning.
- **Loader:** two more `loadYamlDir` calls. Nothing else changes.
- **Validator:** the error and warning rows of the table above. The drift checks use the same file list as the features.
- **`graph.ts`, new:** `buildGraph(map)` returns the normalized graph: every node (a state as a node with its `screen`), every arc with its derived facts, each door as an arc from outside, the technical nodes and arcs, the main doors and the start. `flowLine(graph, steps)`; the lantern (what one hop lights) is in the design system (`lanternLight`). Pure, no layout.
- **`map check`:** names the nodes whose `entry` holds the file, next to the features (`screen sign-up`). A node carries no marks of its own: its control comes from its feature.
- **`map pack`:** no change in this round. A `node:<id>` target can come when an agent needs it.
- **Tests:** in `cli/src/test/cli.test.ts`, on a temp repo, as today: one valid map with every kind, then one case for each error row.
- **Docs:** `docs/SCHEMA.md` gets the three new sections and the node steps of a flow.

## 4. Drafting the map on any project

A new step in `skills/appmap-onboard/SKILL.md`, "Draft the app map", after the parts and before validation. The same step runs alone on a repo that already has a map. The method, in the order the agent reads the code:

1. **Doors, from the routes.** Each route file or handler with an address is a screen, with the address on its door. A dynamic segment (`[id]`, `:id`) is data the door needs. Mark `main: true` on the landing page, the sign-in page and the CLI. A reset link or an invitation link is `single_use: true`.
2. **Screens, from what a user sees.** The page component is the screen. A conditional render, an empty state, a step of a form and an error state are its states. An error state has `error: true`. A screen that differs by role is two screens.
3. **Arcs, from the controls.** Read each screen for links, buttons and forms (`Link`, `router.push`, form actions, server actions). The name is the text of the control. The control kind comes from the component: a filled button is `cta`, a text link is `link`, a table row is `row`. The fields of a form are the `inputs`. A control in a navigation component gets `menu: true`: the agent proposes it, the developer confirms it.
4. **Actions, from what runs.** A server action, an API handler or a mutation is an action node, with the modules it runs through (`modules`, by file path) and its outcomes as arcs: a redirect is a good arc, a thrown or returned error is an error arc to an error state. A webhook handler is an action with an address door. A scheduled job is an action with a clock door.
5. **Messages.** Each email template, bot comment or push payload is a message node, with the module that sends it and an arc for each link in it.
6. **Third-party pages.** An OAuth redirect, a checkout page or an external form is a `third-party` node with its owner, with the arcs back (good and error).
7. **Roles.** The auth checks in layouts, middleware and handlers put the audience on the node.
8. **Sources.** The database (from the schema, or the requirement of kind database), and each external API client (kind service). Then `reads`, `writes` and `calls` on the modules, from the imports.
9. **Modules.** The brief wants smaller modules than today's zones: one for each app section, each domain library and the schema. The agent proposes the split. A control mark on a split module needs the stakeholder again (D-96-1), and the skill says so.
10. **Validate, then checked versus guessed.** The guesses go in the same list as today: the menu marks, a state that can be a screen, the roles of a node, the zone of a node.

Pictures are optional in this round. Later, the screenshot tool can take them from the door addresses on the preview.

## 5. UI pieces

In `ui/`, with StyleX (`.claude/skills/stylex` has the rules), one gallery page for each of the eight sheets, in both themes. The tokens exist: `accent` is the chartreuse, `crit` the orange, `fonts.sans` and `fonts.mono` are Geist.

| Piece | Components | Sheet |
|---|---|---|
| A screen card with a wireframe, the error frame, the envelope, the dashed third-party frame, the terminal card, the action dot, the module and source boxes | `MapScreen`, `MapMessage`, `MapThirdParty`, `MapCli`, `MapDot`, `MapModule`, `MapSource` | 1 |
| A stack closed (a deck with a count) and open (a dashed outline) | `MapStack` | 2 |
| An arc: the width from the weight, the name in the look of the control, the input squares, locked (dashed, grey), the menu line (faint, with the menu icon), side effect (dotted) | `MapArc`, `MapArcLabel` | 3 |
| An action dot closed, forked (error layer on) and open (modules, sources and the arcs between them) | `MapDot`, `MapGroup` | 4 |
| The door icon: open or locked glyph, accent for a main door, a dashed ring for single use, a clock | `DoorIcon` | 5 |
| Lit and dark, the selection ring with the details icon, the pointer of a walk with the role | states of the node components, `MapPointer`, `DetailsIcon` | 6 |
| The view selector (lantern, whole map, flows), the layers control with its samples and switches, the role switch | `ViewSelector`, `LayersControl`, `RoleSwitch` | 6 |
| The technical lanes (client, server, data, third parties) and the dotted link from a screen to its module | `MapLanes`, `MapArc` | 7 |
| The surface frame, the zone frame, and the small copy of a node with its mark | `MapFrame`, `MapCopy` | 8 |

Today's `MapCanvas`, `MapNode`, `MapEdges` and `MapLane` stay, for the lanes view.

## 6. The web page

The same pattern as `web/src/lib/map-graph.ts`: pure functions, unit tests, and a client component that gets JSON. The view model and the layout are in the design system, in the entry `@appmap/ui/app-map`. That entry has no `'use client'`, so the Map page calls them on the server; the components entry is a client module, and Next.js cannot call a function from it on the server. The canvas is React Flow (`@xyflow/react`): it pans, zooms and drags, and the placement stays ours. The preview, the screenshot tool and the e2e tests all read that JSON, so the proof loop works with no server.

- **`app-map.ts`:** `buildAppMapView(map)` gives the graph from core, the layouts (one for each zoom step), the flows as lines, the roles, the start and the details of each node. It is sent once to the client.
- **Layout:** hand written, no dependency. For each container (the map, a surface, a zone, a screen): layers by distance from the main doors (longest path from the doors, a main door first), order in a layer by the barycenter of the nodes before it, x by layer, y by order. An action is a small node between two layers. An arc is a cubic curve between ports, and a closed dot sits on its line. The layout comes from the doors once and never changes with the selection (brief: "the map has one shape"). If a real map comes out ugly, the fallback is elkjs for the layered step, and nothing else changes.
- **Views:** lantern (the selection and one hop lit, the rest dark and in place), whole map (all lit) and flow (a line). Layers: errors (on), side effects (on), menu lines (on), technical (off). The role is a choice. These are view state on the client. Nothing in the JSON changes.
- **Zoom:** four semantic steps, not a continuous scale. Each step shows more detail:
  - The surfaces: the surfaces are one width, one under the other. Each lists its parts in rows: a tile for each place in no zone, then a tile for each zone with how many places it holds. The names read at this zoom. A tile zooms in to what it stands for. One line joins two surfaces: it bows out on the right, with how many ways it holds.
  - The zones of a surface: the names of the zones are large and their places show. A place that you can see at a zoom does not go away at it. A line joins a place to the zone of another place, or two zones. In one zone, a line joins two places.
  - The screens: one line joins two places for all the ways between them, in both directions. A line that goes both ways has no arrow. Arcs show no names and no menu lines.
  - The inside of a screen, close to the largest zoom: each way is its own line, with its name, its lane and the menu lines. A flow shows this step.

  Far out, every open group draws closed. When you zoom in, it opens again. The wheel moves between the steps and pans. A zoom in on a group opens it, like a double-click. Steps 2 and 3 need the zones of the map, which step 7 adds.
- **Interactions:** a click selects. A selection moves no place, and the map moves only to bring the selection on the screen: a little when it is partly off, centred when it is off (search, the trail, a link). A double-click opens a dot, a stack, or the modal of an arc or of a plain screen. The details icon opens the details. Escape clears. The trail (the places that you selected) is client state. The map has no pointer in the lantern or the whole map: the role is a choice in Layers. A flow can be walked: a pointer starts at its first step, and a card under it lists the ways out (an arc into an action is a way to each of its outcomes; side effects, menu arcs and doors are not ways). The way of the flow is first, a way locked for the role is shown and closed, and a step with no arc to the next still goes on, as a gap. A way off the flow lands in a row under the line. Back and the steps of the walk undo; Stop ends it. The pointer goes along the arc of each step, and the camera goes with it, at a scale to read; a detour grows out of the place before it. When the person moves the map, the camera stops following until Follow. Keys: → or Enter the way of the flow, 1 to 9 a way, ← back, Escape stop.
- **Search:** the `CommandPalette` that exists, over the nodes, the flows and the doors.
- **Details:** the facts of the node: name, address, roles, good or error, picture, code, its feature with the control and the decisions, and "Open feature page". The brief leaves the rest open.
- **Proof:** the preview gets the page, `scripts/screenshots` adds it, and `web/e2e/app-map.test.ts` walks it: the lantern opens at the start door, a click lights one hop, the view selector lists the flows, the error layer hides an error state, and the role switch locks an arc.

## 7. The route and the Map tab

The brief says this map is the map. Recommendation (decision 4): the Map tab shows the app map when the repo has nodes, and today's lanes when it has none. The lanes (features, zones, control, edit as prompt) move to the Implementation page, where the code view already is. The e2e-review flow starts on the Map page today, where the e2e summary of the lanes is. Which page is its first step after the move is open: step 8 settles it. No new tab, no new route, no setting.

The other way is a second page during the build. It keeps the critical flow untouched until the end, at the cost of a temporary route and two maps at the same time.

## 8. Dogfood: the app map of AppMap

A first draft, from `map pack` and the route tree. The skill makes the real one. This list is the target to check it against.

- **Surfaces:** Mission Control (the web app), Map CLI, Coding Agent (the plugin: the hook, the MCP server, the skills), UI Gallery.
- **Coding Agent:** the shape of this surface on the map is open, for the skill step. A first idea: the MCP server is a node like the CLI, with one arc for each tool. The control hook is an action with a door that an edit opens. A skill is a door into the agent, and the pasted prompt is its address.
- **Mission Control, screens with doors:** Sign in `/auth/signin` (main; states: GitHub, invitation), Repositories `/`, Product `/r/:owner/:repo` (states: the map status screens, no map, v3, broken), Map, Implementation, Decisions, Tickets, Control and E2E tests `/control/e2e`, Measure, Overseer, Feature `/f/:id` with its e2e tab, Surface `/s/:id`, Module (today `/z/:id`), Flow `/fl/:id`, Role `/ro/:id`, and the error page.
- **Third-party pages:** Sign in with GitHub (OAuth). GitHub itself: the pull request and the issue.
- **Messages:** the invitation link (the developer sends it), the review comment AppMap posts on a pull request with an answer, and the issue AppMap opens for a control change (D-95-1).
- **Actions:** sign in, the preview sign-in handoff, answer on a branch, grant a tool, hand to an agent (a deep link into Claude Code), the GitHub webhook receiver `/api/github/webhook` (an address door), the usage receiver `/api/usage`, and the database rebuild.
- **CLI:** one node, one arc for each command: validate, pack, check, doctor, decisions, gate, proof, agents, mcp, connect, usage and hook. Each lands on the action that runs it.
- **Roles:** developer, stakeholder and agent (the audiences).
- **Sources:** the AppMap database (ours), the GitHub API (a service) and Railway (a service).
- **Modules, finer than today's ten zones:** core loader and validator, control and check, decisions, packs and proof; web auth and invites, GitHub App and sync, database, the map pages, the decisions page, the control page, tickets, measure, overseer, the preview script; CLI adapter, MCP server, connect, usage; UI components. `core` stays one module in the first pass: its control mark is the stakeholder's.
- **Zones of Mission Control (areas of the map):** sign-in, repositories, product, map, decisions, tickets, control, measure and overseer.

## 9. Decisions to record

Calls that a person owns. Antonio answered all five on 2026-10-10. The answers are in `.map/decisions/` as D-40, D-41, D-42 and D-43. Decision 4 is the developer's, so it stays here (D-145-3). The recommendation is in bold, the answer after it.

| # | Question | Options | Recommendation |
|---|---|---|---|
| 1 | What are the words for an area of the code and for an area of the map? | (a) An area of the code is a module: `.map/modules/`, `module:<id>` in marks and scopes, `modules:` on features and nodes. A zone is an area of the map. Schema v5. (b) The code keeps zone, and an area of the map gets another word. (c) The files and the CLI keep zone, and only the map page says module. | **(a)**, as the brief says. (b) and (c) are in the brief's "Decided against". It supersedes D-1 (D-34). About 150 files and the committed CLI bundle change. AppMap's own map migrates in the same pull request, and the onboarding skill migrates v3 and v4 maps. **Answer: (a), D-40.** |
| 2 | Where do the nodes live? | (a) `.map/nodes/<id>.yaml` with `kind`, arcs on the node they leave from, states inside their screen, and `.map/sources/`. (b) One directory for each kind, and `.map/arcs/`. (c) One file, `.map/app.yaml`. | **(a)**: one id namespace, one file to read for one place, and a review reads a screen with its ways out. **Answer: (a), D-41.** |
| 3 | How does a flow name its steps? | (a) A step names a node or a feature. A node step counts for the feature of the node. (b) Nodes only. (c) Features only, and the map draws the nodes of each feature. | **(a)**: the flows that exist keep working, and the map gets the line it needs. **Answer: (b), nodes only, D-42.** |
| 4 | Where does the map show? | (a) The Map tab, when the repo has nodes. The lanes go to Implementation. (b) A second page during the build, with a swap at the end. | **(a)**. The developer decides this one: the page is not critical. **Answer: (a).** |
| 5 | Which modules does AppMap have? | The split in section 8, or another one. | A control mark on a split module needs the stakeholder (D-96-1). **Keep `core` whole in the first pass.** **Answer: (a), D-43.** |

Developer calls that go in the pull request description only: the layout engine (hand written first, elkjs as the fallback), the id of a state (`<screen>.<state>`), the control scale as an enum with a `weight` override, and the defaults of the layers.

## 10. Steps

Each step is one ticket and one pull request with a proof bundle. The order keeps every pull request green on its own.

| Step | What | Size | Needs |
|---|---|---|---|
| 1 | Words: zone to module, and zone as an area of the map (D-40). Schema v5, the migration of AppMap's map, the skill, the docs, the CLI bundle. | L | — |
| 2 | Core: the kinds, the loader, the validator, `graph.ts`, flow steps as nodes (D-41, D-42), `map check` names nodes, SCHEMA.md, tests. | M | 1 |
| 3 | Skill: "Draft the app map" in `appmap-onboard`. Then run it on AppMap: `.map/nodes/`, `.map/sources/`, the technical arcs on the modules, the flows rewritten with node steps, `start`. Checked versus guessed, for Antonio. | M | 2 |
| 4 | UI: the pieces of the eight sheets, in the gallery, in both themes. | M | 1 |
| 5 | Web: `app-map.ts` (graph, layout, lantern, whole map, flow), the Map tab (decision 4), the lanes on Implementation, the preview, the screenshots, the e2e test. | L | 2, 3, 4 |
| 6 | Web: double-click groups (the stack, the dot), the technical switch with its lanes, the details, search, the back arc, the trail, the pointer, pull. | M | 5 |
| 7 | Web: the four zoom steps, the zones of a surface, the screens of a zone, the copies of a node in no zone. The zones of AppMap's map. | M | 6 |
| 8 | The dogfood log and the handoff: DOGFOOD.md entries, HANDOFF.md, the e2e-review flow. | S | 7 |

Step 4 can run beside steps 2 and 3. The rename goes first because D-40 is answered: every later step then uses the final words.

## Later

From the brief's "What is missing", in its order: a technical map as a view (today's lanes are its seed), the jump between the two maps, the what-changed layer (from the pull request index that exists), trust and fog, dead ends and orphans (cheap validator warnings once the map is stable), usage on the arcs, a second hop, levels of detail, arcs that do the same thing, the details, and touch. Also: a picture of each node from the screenshot tool, and `map pack node:<id>`.
