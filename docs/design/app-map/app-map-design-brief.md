# App map: design brief

> The technical layer, the modules inside an open action and the files and modules in the details left the app map with #177 (D-177-1: the map shows no code). This document is design history: it still describes them.

Oct 10, 2026 · Antonio Tralice · source: https://claude.ai/code/artifact/7c7b05c1-78d4-4421-9979-e50e34c07f1d

## Goal

The map lets a person understand an app that agents built faster than he could follow, by looking at it instead of reading code.

- The map is a 2D graph: places (nodes) and the ways between them (arcs).
- You enter by a door and walk a few steps at a time. The whole map is there, but it is not the default view.
- The interface has little text. It is visual and interactive, and it shows more only on click or zoom.

This spec is not tied to one app. It is the base to build the map from scratch.

## Nodes

A node is a place where a person sees something or where something happens.

| Node | What it is | Example |
| --- | --- | --- |
| Screen | A page with an address | Billing, `/app/settings/billing` |
| State | One condition of a screen: a step, a variant by data, or an error. A screen with three states is three nodes that share the screen. One state is the default: the door opens it, and it alone has the address. The default is a good state, never an error. The states are drawn as a stack | Step 2 of a form; "check your email"; an empty list |
| Error | A state that shows a failure. Every node is good or an error | "Card declined"; a 404 page |
| Message | Something the app sends that leads back in: an email, a Slack message, a push, an SMS. It sits outside the app | The invitation email |
| Third-party page | A page that another company owns and the user passes through | Stripe Checkout; Google sign-in |
| CLI | A terminal surface. Each command is a control, so each command is an arc | `acme login`; `acme open` |
| Action | A group: all that runs when a control is used. Open, it shows the modules that it runs through and the data sources that they touch. Closed, it is one dot on the arc. A branch that the server decides leaves from here. A webhook receiver and a scheduled job are actions too | Log in; Create account; the payment webhook |
| Data source | Where data lives, with its owner: ours or a third party. Actions link to it. It shows only in the technical layer | Our database; the Stripe API |

Every node carries the same few facts:

- name
- address, if it has one
- roles: the users that have this node. No roles: everyone has it. This is the only list of roles. Doors and arcs read their lock from it
- good or error
- a picture: a screenshot
- the code that builds it: a link that shows in the technical layer

Rules for nodes:

1. A screen that differs by user is two screens, each with its own arcs. It is not a state.
2. A node that holds other nodes is a group. A screen groups its states, and an action groups technical nodes. A group is closed until a double-click opens it.
3. A screen of a mobile app is a screen. An API endpoint is an action.
4. The map does not hold the values of a screen. A complete map would be the app itself.
5. A role is a layer, not a node.
6. The technical layer is behind the map. There, the nodes are modules, data sources and third-party services. Each place and each action links to the modules that build it.
7. An arc names the node that it lands on, and a state is a node. An arc that names only the screen lands on the default state.

## Arcs

An arc joins exactly two nodes. A door is the one exception: it starts outside the map.

| An arc has | What it is | Example |
| --- | --- | --- |
| Name | A short label, to read the arc and to select it. By default, the text of the control | "Start free"; "sends the confirm email" |
| From | A node | The landing page |
| To | A node | Sign up; an action |
| Control | The component on the "from" node that holds the action. The control has the weight. No control: the system starts the arc | The "Start free" button, weight 10 |
| Kind | Move: it takes the user to the node. Side effect: it causes something at the node, and the user does not go there. A side effect leaves from an action | Move: "Log in" to the dashboard. Side effect: the action sends the confirm email |
| Inputs | What the arc needs, with no values. This is how the map shows a form. A click lists the inputs. A double-click opens the technical side, such as the module that validates them | "Create account" needs a name, an email and a password |
| Lock | Read from the roles of the node that the arc lands on. A role that does not have that node cannot use the arc | Only the owner can use "Upgrade" |
| Menu mark | Set by hand on the component. Every arc from a marked component is a menu arc. Most of the time the map shows only a faint menu line with the menu icon, for the selected place and for a place with no other line. A menu line that would cross a card is not drawn; the details of the place say where its menu goes | "Projects" in the sidebar |
| Data | Open space for facts that come later | How often people use the arc |

A control has a weight, from how prominent it is. The width of the arc follows the weight. A first scale:

| Control | Weight |
| --- | --- |
| Filled button (CTA) | 10 |
| Button | 6 |
| Row or card | 5 |
| Plain control | 4 |
| Strong link | 3 |
| Text link | 2 |
| Faint link | 1.5 |

Rules for arcs:

1. Each control makes its own arc. Arcs are never merged, because a merge hides information. If two arcs do the same thing, the map can flag it.
2. A branch happens at a node, not on an arc. "Pay" goes to the third-party page, and from there one arc goes to the next screen and one arc goes to the error. When our own server decides, the node is an action: "Create account" goes to the action, and from there one arc goes to "check your email" and one arc goes to "email already in use".
3. An arc takes the kind of the node it lands on. An arc to a good node is a good arc. An arc to an error node is an error arc.
4. The states of one screen are joined by arcs, like any other nodes.
5. When a shared screen leads to screens by user, the arc goes to an action that checks the user. The map shows one role at a time, so this fork is closed and the check is inside the dot.
6. Back belongs to the browser. The map draws no Back arc for now: the trail goes back to a place that you selected.
7. The menu mark is set by hand, because the map cannot infer it.
8. A link in a message is one arc from the message to the node. It goes through the dot of the door of that node, so the check is drawn one time.

## Doors

A door is an arc that starts outside the map. It is the way to arrive at a node with no arc inside the app. A node with no door (a state) is reached only by walking.

| A door has | What it is | Example |
| --- | --- | --- |
| Address | The URL that opens the node. For a CLI, the command. The address shows the data that the door needs | `/login`; `/app/billing/invoices/:id` |
| Main | Yes or no. A main door is an entry that the product wants. One main door is the default: the map starts there | Yes: the landing page, the log-in page, the CLI. No: Billing by bookmark |
| Lock | Read from the roles of the node. No roles: the door is open. With roles: only those roles can go in. The door stores no list of its own | Billing: owner |
| Single use | Yes or no. It can go with any of the others | The reset link; the invite link |

A door that is locked, or that needs data, has a dot. The dot is a group and is closed at first sight. A double-click opens it and shows the check for the lock, how the data is fetched and from where, and where the user goes when the check fails.

The map does not draw what is obvious. With no session you go to the log-in page. With an id that does not exist you get the 404 screen. Both are inside the dot.

An action that no person starts has a clock door: a door that time opens. It is a special arc from outside, with a clock icon. Its address is the schedule.

Back and refresh are not doors:

- **Back** is an arc. It belongs to the browser and it is always there.
- **Refresh** is a test of the door. A screen with an address stays. A state has no address, so refresh drops you somewhere else, and the map must say where.

## Surfaces and zones

A surface is a product that a person enters, such as the web app or the CLI. It is the surface of AppMap, with the same name. A main door opens into a surface, and each surface has its default main door. Zones are inside a surface.

A zone is a part of the map: a named group of nodes about one subject. A tickets zone holds all the screens that are about tickets. Zones are not fixed. They are found in each app.

A node is in one zone or in no zone. A screen that leads into many zones, such as a search, is in no zone. It is in the surface, between the zones, and it is a way into them.

The map can draw a node that is in no zone more than one time, so that the layout does not turn around it. It stays one node: each copy is the same node drawn again. A copy is smaller than a node and it has a mark. A click on one copy selects all the copies. Far, the map draws the node one time, between the zones. Close, each zone that it connects to shows a copy at its edge. In a flow, the node shows one time, at its step.

A zone is not a group. A group is one node that opens, such as a stack or an action. A zone is an area with a name, and it does not close. A zone is not code: code is in modules.

## Navigation

The map is always the same graph. A view is a way to display it: a view hides, groups, highlights and moves nodes and arcs. It does not change them.

| View | What it does |
| --- | --- |
| Lantern (default) | Starts at a main door. Shows the selected node, its arcs and the nodes that they reach: one hop. The other nodes keep their place, dark. Their lines are hidden; the layer "Lines of other places" shows them, dark |
| Whole map | Shows every node, lit |
| Flow | Shows one named flow: its nodes in order, as a line |

In the lantern and in the whole map, the nodes are ordered around the main doors: each node sits by how it connects to them. A flow puts its nodes in a line, in order. The lantern starts at the default main door, and the interface gives a quick move to any main door.

A flow is an ordered list of nodes, of any length. It is the flow of AppMap, with the same name. When several arcs join two nodes of a flow, the flow shows the heaviest arc.

A view selector changes the view. It lists the lantern, the whole map and every flow. You can always go back to the lantern or to the whole map. No icon on a node marks a flow, because a node can be on several flows.

Layers do not depend on the view. A layer shows or hides one kind of thing: errors, menu lines, side effects, the technical layer. The role is a choice, not a switch: the map shows one role at a time.

The map opens with the selected place in the middle of the screen. A click selects and highlights. The selection moves no place, and the map moves only to bring the selection on the screen:

- **a node**: the node, all arcs from it, and the nodes that they reach
- **an arc**: the arc and the two nodes that it joins

A double-click opens:

- **a dot** (an action on an arc or on a door): the group opens in place, and the view grows to include that part of the map
- **a screen with states**: the stack opens in place

An open group stays where it opens, and so does the camera. The places that the group covers move down, with the places under them in the same columns. When the surface grows, the surfaces under it move down too. An open box of an action shows the first sentence of what the action does. The details show all of it.

Far out, the line between two surfaces has a name: the controls that go from one surface to the other, and the actions that change places in the other surface. When there is no room for a name, the name shows when the pointer is on the line.
- **an arc with no dot**: a modal with the details of the arc
- **a screen with no states**: Try it opens at that screen. The details icon on a selected card shows its facts

With no place in the address, the map opens far out, on the apps and their screens; a name there goes to its screen. A link to a place opens at the screens.

Far out is the farthest zoom: the grid of the apps does not change with the zoom, so one zoom in goes to the zones. The grid fills the window, up to half again as large. Far out, two apps that lead to each other have one line, with an arrow at each end that a way goes to. The line goes from the box of one app to the box of the other: side to side between two apps next to each other, else through the gap between the rows. Each line has its own place on a box and its own track in a gap. Each line has a name on it: its first two ways, and how many more. All the ways show when the pointer is on the line. A person can drag the box of an app; a click on it zooms in. Open groups wait closed in while the map is far out.

Until the person picks a place (or the address names one), every place is lit, no lines draw, and no panel opens: the map shows what the apps hold. At the zones, the names of the places are drawn at a size to read. Action dots and copies show only with a lit line. The zoom buttons zoom on the middle of what the person sees. With a role chosen, an app is the role's when its home is: the far view and the zones dim the same apps.

In Try it, the controls on the screenshot are buttons: a click there takes the way, as in the app. The map finds each control picture on the screenshot, so a control that the screenshot does not show has no button; its way is in the list. The controls show while the pointer is on the screen, and a way in the list shows its control. The phone fits the window.

The role is the first choice: it sits in the bar (As Everyone, Athletes, Trainers, Admins), not in a menu.

A selected place has a panel on the right: its purpose in one line, the journeys (flows) that pass through it for the chosen role, which open on the map step by step; a small screenshot, what a person can do there and where each thing leads. A row lights its line on the map; a click goes there. The panel floats over the map, so the map does not move when it opens or closes. On a busy place (more than 6 named ways), the map draws its lines without names while the panel is open: the panel names them, and a row that the pointer is on names its line.

**Try it** shows one screen as a person uses it: its screenshot in the device it is made for, what the person can do on it, and where each thing leads. For an action, it says what the app runs, where the person goes when it works and when it fails, and what it changes for other roles. A click goes there, as in the app, and Back goes back. The role is a choice here too: a way that the role cannot take is locked. A screen with states has a picker for what the screen shows. Try it can also follow a flow: it starts at the first step, says which step the person is at, and marks the way to the next step. An action in a flow is not a step of its own here: it runs inside the way that starts it.

Zoom shows what a thing is made of. It has four steps:

| Step | What the map shows |
| --- | --- |
| Far | The surfaces and their main doors; each surface lists its screens by name, its home first |
| Closer | The zones of one surface, and the screens that are in no zone |
| Closer again | The screens of one zone, with their arcs |
| Closest | The inside of one screen: its states. With the technical switch on, the modules under it |

A zoom in on a group opens it, as a double-click does. Modules are under a screen, not in it, because other screens use them too.

A selected node or arc shows a small details icon. A click on the icon opens the details.

Also in the lantern:

- **Back arc**: removed for now.
- **Trail**: the places that you selected. A step of the trail selects that place again.
- **Pointer**: removed from the lantern and the whole map: a second mark next to the selection was hard to follow. The role is a choice in Layers, so each lock is open or closed for it. In a flow, a walk has a pointer: it goes step by step, and where the road forks (the outcomes of an action, an error, a way off the flow) the map asks which way. A way off the flow shows as a detour under the line.
- **Search** finds places, flows and doors by name.

## The technical layer

**The System page (D-68).** The technical map is a page of its own, the System tab, not a layer of the app map. It shows the apps of the repo, the modules that they use, and the data sources and services. The apps are in the first column. A module is one column after the nearest box that uses it. The data sources and services are in the last column. By default, only the lines from the apps and the lines to the data sources and services show; a line between two modules shows when the pointer is on one of them. A click on a box opens its panel: what it uses, what uses it, and the data and services that it reaches. Modules show by title, with no file paths (D-69, proposed). Later, a product with more than one repo shows each repo on this page.

The rest of this section is the layer that D-177-1 removed from the app map.

Nothing technical shows by default. The technical switch shows the technical side of what is lit, and no more. The map never shows more of the code than of the app.

| Where | What you see |
| --- | --- |
| A dot | A double-click opens it: the modules that the action runs through, and the data sources that they touch. This works with the switch off too |
| A flow | With the switch on: only the modules that the flow runs through. Client above the flow. Server, data and third parties under it |
| The lantern | With the switch on: the modules of the selected node and of its one hop. Dark nodes show no technical side |
| A screen | Its details show the module that builds it |

The technical nodes and arcs:

- **Module**: a named unit of code with one job. An agent reads the code of each app and decides its modules. This spec gives no rule for the unit or for its size. The map does not show functions, files or calls: code has many trees of dependencies and many calls, and a map cannot hold them.
- **Data source** and **third-party service**: the other two technical nodes.
- **One arc for each pair of nodes**, however many calls are behind it. A module uses a module. A module reads or writes a data source. A module calls a third-party service.
- **Links to the map**: a screen links to the module that builds it, and its states share that link. An action runs through one or more modules. A message links to the module that sends it.
- **The map stops at the module.** What is inside is one click further, in the details: its files and a link to the code.

## Building pieces

These eight sheets show each piece of the map, in the light theme. The look is a first design, to react to.

Style: a light canvas with a dot grid, and a dark theme too. One accent colour, chartreuse (`#cdf162` dark, `#4a6800` light). Orange for errors (`#ff8a4c` dark, `#b33b0a` light). Type: Geist and Geist Mono. The controls float on the map and stay small.

**1. Nodes.** Each kind of node has its own shape. A screen is a card with a wireframe. An error has an orange frame. A message is an envelope. A third-party page has a dashed frame. A CLI is a terminal card, and each command is an arc. An action is a dot on the arc. A module and a data source are small tagged boxes, and they show only in the technical layer.

![The node kinds: screen, error, message, third-party page, CLI, action, data source, module](sheets/pieces-1-nodes.png)
**2. A screen and its states.** Closed, the states are a deck behind the screen, with a count. Open, the states sit side by side in a dashed outline. Arcs join them through the action dot. The error state shows because the error layer is on.

![A stack of states, closed and open](sheets/pieces-2-states.png)
**3. Arcs.** The width comes from the control, and the name has the look of the control. A side effect is dotted and leaves from an action. The small squares on a name are the inputs: this is how the map shows a form. A locked arc is dashed and grey. Two controls to one place make two arcs.

![Arcs: weight, move, side effect, inputs, lock, menu, Back, two arcs to one place](sheets/pieces-3-arcs.png)
**4. The action dot.** With the error layer off, the line goes through the dot. With the error layer on, the line forks at the dot. A double-click opens the group: the modules, the data source and the arcs between them.

![The action dot: closed, with errors, and open on its modules and data source](sheets/pieces-4-action.png)
**5. Doors.** A door is one icon on the node, and the icon shows the state of the door. Open door: an empty arch. Locked door: a filled arch with a keyhole. Single use is a modifier: a dashed ring on any of these icons. A main door has the same icon on the accent colour. A state has no door. An action that time starts has a clock door. The last piece shows the door as what it is: an arc from outside, with a dot that holds the check and the fetch.

![Doors: one icon. The glyph is open or locked, the accent colour is a main door, a dashed ring is single use. A clock door is for an action that time starts](sheets/pieces-5-doors.png)
**6. Light, selection, pointer and controls.** A node is lit or dark. A click on a node lights its arcs and the nodes they reach. A click on an arc lights the arc and its two nodes. The selection shows a small details icon. On a walk of a flow, the pointer is a small dot with the role. It sits under the screen, on the line of the name. The view selector lists the lantern, the whole map and the flows. Layers are a separate control. Closed, it is a button with a count. Open, each layer has a small sample of how the map draws it, and a switch. The roles have icons, and one role shows at a time.

![Lit and dark, selection of a node and of an arc with the details icon, the pointer under the screen, the view selector with its flows, and the layers control with one role at a time](sheets/pieces-6-selection.png)
**7. The technical side follows what is lit.** In the first picture a flow is open and the technical switch is on. Only the modules of that flow show: client above, then server, data and third parties under it. A dotted line links a screen to the module that builds it. The action runs through a module, and that module uses another module, reads and writes data, and calls a third party. In the second picture the lantern is on a selected node. The modules of that node and of its one hop show, and the dark nodes show no technical side.

![The technical switch on a flow, and on the lantern: only the modules of what is lit](sheets/pieces-7-technical.png)
The four lanes in this picture are only layout. They are not zones.

**8. Zoom: what a thing is made of.** Four steps, from far to close. Far, the map shows the surfaces and their main doors. Closer, it shows the zones of one surface with their names large, and a screen that is in no zone sits between them. The screens of a zone stay, small. Closer again, it shows the screens of one zone: this is the map of sheets 1 to 7. Closest, it shows the inside of one screen: its states and, with the technical switch on, the modules under it. The last picture shows a node that is in no zone: each zone shows a copy at its edge, and a click on one copy selects them all.

![Four steps of zoom: surfaces, the zones of a surface, the screens of a zone, the inside of a screen. Then a node in no zone, with a copy at the edge of each zone](sheets/pieces-8-zoom.png)
## AppMap and this map

AppMap knows what an app has and where its code is. This map adds how a person moves. Four AppMap concepts go in as they are: the flow, the role, the link to code and what changed. The AppMap zone is the module of this spec, and AppMap will use the word module. A thing has the same name in the two places.

| AppMap | What it is there | In this map | Fit |
| --- | --- | --- | --- |
| Flow | An ordered list of features that a user follows to a goal. It can cross surfaces | Flow | Same, with the same name |
| Role (`audiences`) | A kind of user. The app lists its roles one time, and each part names the roles that use it | The roles of a node, and the role layer | Same |
| `entry` | The files or folders where a part starts in the code | The link to code of a node | Same |
| What changed, in flight | The parts and zones that a pull request touched | What changed (for later) | Same |
| Zone | An area of the code: path patterns, the zones that it depends on, owners. An agent drafts the zones of each app. Zones can overlap | Module | Same. AppMap will call it a module. In this spec, a zone is a part of the map |
| `deps` of a zone | A zone depends on a zone | The arc "uses" between two modules | Close. Same shape |
| `zones` of a feature | The zones that a feature uses | A screen links to the module that builds it. An action runs through modules | Close. Same shape |
| Requirement of kind database or service | A thing that a working setup needs | Data source, third-party service | Close |
| Internal feature | A feature that is not a step of a user flow, such as the database | A technical node | Close |
| `reach` | How a user gets there, in plain words | A door, and the arcs from it | Close. A reach is a flow in words |
| Surface | A place of the product that groups features, such as the web app or the CLI | Surface. A main door opens into it | Same |
| Groupings of the Map page | The same features grouped by surface, flow, role or app, with the zones in the right lane | Views and layers | Close |
| Drift, not mapped yet, checked or guessed | Where the map and the code do not agree, and what the agent assumed | Trust or fog, dead ends and orphans (for later) | Close |
| Feature | The building block: a thing that a user sees or uses | No single equal: a flow, a zone or a surface, a control or a state, or a module | Part. Not a level of this map |
| `what` | A plain description of a part | The details of a node | Part. The details are not decided |
| App | A client of the product: web, admin, mobile, CLI | None. A mobile screen is a screen, and a CLI is a node kind | None. It can be a layer, as the role is |
| Tests | The e2e tests of a feature or of a flow | None | None. A flow can show that a test walks it |
| Control | Critical marks, who decides, the always-ask list | None | None. It can be a layer |
| Decision | A question with the answer of a person, for a part, a zone, a flow or a role | None | None. It can show in the details |
| Owner | The person who answers for a part or a zone | None | None |
| Tools, other requirements | What agents can connect to, and what a setup needs | None | None. Not about the shape of the app |
| Usage | Tokens and agent time for a change | None | None. The usage in the data slot of an arc is a different thing: how much people use the arc |

This map has, and AppMap does not: the screen, the state, the error, the message, the third-party page and the action. It also has each arc with its control, weight and inputs, each door with its address, lock and single use, and the pointer. In AppMap, the order of a flow is the only link between two features.

**Zone and module.** The AppMap zone is code, so it is the module of this spec. An agent reads the code and drafts the zones of each app, and the developer answers what the agent guessed. Each one has its paths and the zones that it depends on. The guidance is one for each app section, one for each domain library and one for the database schema. On the AppMap repo, that gives ten for 36 features, and the full web app is one. That is too large to show what runs behind one action. This map needs smaller modules than the zones that AppMap has now. AppMap will change its word zone to module.

**Feature.** This map has no feature level, because the word is broad. A thing that people call a feature is one of four things on the map. A path that a person follows is a flow. A place is a zone or a surface. A thing on one screen is a control or a state. A thing with no place of its own is a module.

## What is missing

Nothing is open now. Eleven things can wait. The data format and other matters of implementation are not part of this spec.

**For later**

| Gap | Why it matters |
| --- | --- |
| A technical map as a view | The map for technical people. The nodes are modules, data sources and third parties. Screens are not drawn. Each module shows how many places depend on it |
| A jump between the two maps | From a module: show on the app map, with the places that depend on it lit. From a place or a dot: show on the technical map. The selection carries over |
| What changed | The reason for the map: agents build faster than a person can follow. A layer for nodes and arcs that are new or changed since the last visit |
| Trust | A node or an arc is read from code, or guessed. Parts that are not mapped are fog |
| Dead ends and orphans | A place with no way out, or no way in, is usually a bug. The map can find them |
| Usage | The data slot on an arc holds it. The map can then show the intended weight against real use |
| Reach of the lantern | One hop now. Later, one more hop along a heavy arc |
| Levels of detail | What a node shows at each step of zoom |
| Arcs that do the same thing | How the map flags them |
| The details | What the details of a node and of an arc show |
| Touch | A double-click and a hover need a form for a phone |

## Decided against

These ideas were tried and rejected. A new build must not bring them back.

| Idea | Why not |
| --- | --- |
| A toolbar with many controls | Too much. The controls float and stay small |
| A map that rearranges itself around the selection | The map has one shape |
| Opacity by distance from the selection | Confusing. A node is lit or dark |
| A label of the code area on each screen | Code belongs to the technical layer |
| An invented name for an arc | The name is the real text of the control |
| One arc for two controls that lead to the same place | It hides information. One arc for each control |
| A "same as" field on the arc | The map can flag it. How: later |
| Outcome, condition, effect and timing as fields of the arc | Too much on the arc. They live on the nodes |
| Two arcs from one control | A branch leaves from a node: a third-party page or an action |
| Detours | A node is good or an error |
| The happy path as a fact of an arc or of a flow | An arc takes the kind of the node it lands on |
| Screens by user as variants in one stack | They are different screens with their own arcs |
| The values of a screen as states | The map would be the app |
| A form as states of the screen | The arc lists the inputs it needs |
| Menu arcs found by a rule | The map cannot infer them. Marked by hand on the component |
| A list of roles on each door and arc | One list, on the node |
| "How you arrive", "when locked" and "needs" as facts of the door | A door has an address. The check and the fetch are inside its dot |
| The server code and the database always on the map | Too much to show. They are inside an action, closed |
| A mark on a node for each flow | A node can be on several flows. The view selector lists the flows |
| The flows of the selected node listed first | Nothing on a node relates to a flow. A flow is found by its name |
| Two hops ahead of the selection | One hop for now |
| Two icons on a node for the state of a door | One icon: glyph, colour and ring |
| A pin above the screen for the pointer | A small dot under the screen |
| "Other surface" as a node type | A CLI is its own type |
| A flow as a list of arcs | A list of nodes is enough. When several arcs join two nodes, the flow shows the heaviest |
| A data format in the spec | Implementation is not part of the spec |
| All roles on the map at one time | Two screens can share one address. The map shows one role at a time, at first |
| All modules on the whole map at one time | Too much on a real app. The technical side shows only for what is lit |
| Functions, files and calls as technical nodes | Code is too complex to draw. The technical node is the module |
| Four fixed zones: client, server, data, third parties | Zones are not the same in each app. They are found in the app |
| One rule for what a module is, such as a feature or a folder | It depends on the codebase. An agent reads the code and decides |
| The word zone for code, and no word module | A module is code. A zone is a part of the map |
| The word route | The flow of AppMap is the same thing. A thing has one name |
| A feature as a level of the map, or features in classes by size | The word is broad. A feature is a flow, a zone or a surface, a control or a state, or a module. Its size is the level of zoom |
| A node in two zones | A zone is one area of the map. A screen that leads into many zones is in no zone |
| Modules in a screen | Other screens use the same modules. Modules are under a screen |
