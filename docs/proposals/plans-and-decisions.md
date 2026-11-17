# Proposal: plans and decisions on the `blueprint` branch

Status: built, 2026-11-17. Toni selected the direction (option C) on 2026-11-15. Pull requests #216 to #220 and
the local view build it. The decisions of this repo are on the `blueprint` branch (D-78 to D-87).

Source: the use of plans and decisions in Bloc (`/Users/atralice/Projects/gb`, 85 plan files, 64 decisions), and a
count of the 132 decisions of AppMap on `origin/main`.

## The model in six lines

1. Plans and decisions live together on one branch with the fixed name `blueprint`. The code branch has no plan and
   no decision file.
2. A decision has one type: a product rule (D-77, "Which calls an agent records as decisions": product calls only).
3. An agent can raise a question at any time: in the plan, during the build, or in review.
4. Every proposal and every answer is a commit on the `blueprint` branch. This includes a question from the build.
5. The link between a decision and the code is the decision id in a code comment.
6. No merge gate. An open proposal is an item in a list, and it stops no merge.

## What Toni said

- On the merge gate (D-72-1 and D-39): "I dont quite like the merge gate really. Its too much friction."
- On stakeholders (D-96-2): "I think the stake holders can work on the plan and decisions branch only".
- On the three options: "ok lets go with C".
- On a decision from the build: "we should make sure to commit the answer in the plan branch".
- On the name of the branch: "I really like blueprint."
- On design: "I think we can leave design outside of this."

## Why this option

Three options were compared:

- **A. All on main.** It changes nothing. It keeps the gate, the "mark plans done" pull requests and the id clash.
- **B. Plans apart, decisions with the code.** It divides a plan from its decisions.
- **C. Plans and decisions together on the `blueprint` branch.** Selected.

| Question | A. All on main | B. Plans apart | C. Both apart |
|---|---|---|---|
| A decision and its code in one diff | Yes | Yes | No |
| The id comment links code to a decision | Yes | Yes | Yes |
| A plan and its decisions in one commit | Yes | No | Yes |
| A planning decision has a home before code exists | No | No | Yes |
| Two branches can take the same decision id | Yes | Yes | No |
| "Mark plans done" pull requests | Yes | No | No |
| A plan or decision change starts CI and a deploy | Yes | Decisions only | No |
| A code change can also change a decision or an answer | Yes | Yes | No |
| The merge gate is necessary to protect answers | Yes | Yes | No |
| Stakeholders work in one place, with no code | No | No | Yes |
| Changes to AppMap | None | Small | Large |

## What the use shows

"Measured" means that a script counted it. "Reading" means that Claude sorted the items by hand.

| Fact | Bloc | AppMap | Kind |
|---|---|---|---|
| Decisions | 64 | 132 | Measured |
| Decisions that a code comment names | 57 (89%) | 80 (61%) | Measured |
| The owner changed the proposal of the agent | 8 of 53 | 9 of 109 | Measured |
| Two decisions with the same id | D-59, D-60 | none | Measured |
| Decisions that a later plan names again | 16 | no plans | Measured |
| Started in planning / during the build or review | 35 / 29 | not sorted | Reading |
| Purely technical decisions | 2 | not sorted | Reading |

- **Planning finds most questions, not all.** After plans drove the work in Bloc, 30 of 41 decisions started in a plan.
  The other 11 started during the build or in review.
- **The owner changes about 1 proposal in 10.** The gate stops every merge to find that one.
- **A decision has a longer life than its plan.** Sixteen Bloc decisions are named in a plan that came later.
- **Plan status goes out of date when a person writes it.** In Bloc, plan 064 says "in progress" and it shipped.

## How it works

### The two branches

- **The code branch (main):** the code and the map (surfaces, flows, modules). The map describes the code, so it
  changes with the code.
- **The `blueprint` branch:** `plans/` and `decisions/`. It has its own history. A change there starts no CI and no deploy.

An agent reads the `blueprint` branch with no checkout (`git show blueprint:<path>`), or as a folder (a second worktree).

The name is the same in every repo, so no setting is necessary. The name states the aim: the branch holds what the
product does, apart from the technology that builds it.

### Design is not in `blueprint`

- The product is what the app does. The design is how the app looks. `blueprint` holds the product only.
- A design call that changes what a person can do is a product decision. It goes in `blueprint`, in product words.
- Pictures stay on the code branch. The running code makes them, so they are a result and not a source.
- The design system stays with the code.
- There is no design branch. A new branch is worth its cost only when its content passes three tests: a different
  person writes it, it exists before the code, and it is a source. Design does not pass these tests today.

### Planning

1. The agent writes the plan file on the `blueprint` branch.
2. In the same commit, the agent records each question of the plan as a proposal.
3. The owner or the stakeholder answers on the `blueprint` branch. An answer is a commit there.
4. No code exists yet, and no pull request is necessary.

### A decision during the build

The agent finds a question that the plan did not see. Then:

1. The agent makes its best call and continues the build.
2. The agent commits the proposal to the `blueprint` branch and pushes it.
3. The agent adds the decision id to the plan file, under "Found during the build". This keeps the plan and its
   decisions together.
4. The agent writes the id comment in the code, for example `// A coach sees only assigned athletes (D-37)`.
5. The person answers on the `blueprint` branch. The answer is never a file on the code branch.

One order rule: the proposal is on the `blueprint` branch before the code that names its id merges. Then no comment names a
decision that does not exist. `map validate` can read the `blueprint` branch and report an id that it does not find.

### After the answer

- **The answer is the same as the proposal:** nothing more occurs.
- **The answer is different:** the answer starts follow-up work. The `follow_up` field of a decision already links
  that work. Until it ships, the code does not obey the answer, and AppMap shows this.

### Ids

One branch gives all the ids. If two agents take the same number, the second push fails, because the branch moved.
The second agent gets the new history and takes the next number. The clash becomes an error at push time, not a
silent duplicate. A decision on a ticket keeps its `D-<ticket>-<n>` id.

### Stakeholders

- A stakeholder reads plans and answers decisions on the `blueprint` branch. She opens no code pull request.
- Her answers are her approval. They stop no merge.
- AppMap shows a list: changes to her parts that have no decision of hers. The list informs, and it blocks nothing.
- `map check` still tells the agent who decides a file, and when to record a proposal.

### The plan index

AppMap builds the index from data that exists. No person writes a status.

- **Status:** from the pull requests that name the plan. See "Plan status" in "The local view".
- **Decisions:** the ids that the plan names, each with its title and its answer, or "waits for an answer".
- **Order:** the "Depends on" line of the plan file.

AppMap adds no plan states, no steps of a process, and no groups of plans.

## What this costs

- **The shared diff goes.** A reviewer of code does not see the decision in the same pull request. The id comment
  stays.
- **A build decision needs two writes:** the code on one branch, the proposal on the other.
- **Code can ship on a call that the owner later changes.** The cost is the rework for about 1 proposal in 10.
- **Every reader of decisions changes:** the CLI, the edit hook, `map validate`, the web app. `map gate` and the
  "Open proposals" workflow go.
- **The branch alone stops no write.** A rule must protect answers: only a person writes an answer.

## Answered decisions that this changes

A repo with a blueprint has no merge gate (D-80). A repo with no blueprint keeps the gate, so these six answered
decisions stay in force there:

- D-72-1, "Which proposals fail the merge gate": every decision in the map of the branch.
- D-39, "When the merge gate runs": on every push to a pull request, and main does not require it.
- D-96-2, "How the stakeholder approves a pull request": she answers the decisions on the branch, and her answers are
  her approval.
- D-96-1, "Which map changes need the approval of the stakeholder": each of them.
- D-96-3, "What a new commit does to the approval of the stakeholder": her answers stay.
- D-60, "Does onboarding add the merge gate to CI": onboarding offers it.

When every repo has a blueprint, the gate code goes, and one decision supersedes the six. Toni named the first three.
The last three need his yes at that time.

## Answers from Toni, 2026-11-15

1. **A proposal that is hard to reverse waits for an answer before the merge.** Toni: "1: B." The agent does not merge
   that one change until the answer is there. All other proposals ship with no wait. The rule is in the agent
   instructions, not in CI. In Bloc, 5 of 64 decisions have an option with reverse cost "hard".
2. **The decisions of today all move to the `blueprint` branch in one step.** Toni: "3- A". The ids do not change.
3. **The name of the branch is `blueprint`.** Toni: "I really like blueprint."
4. **Design stays out, and there is no design branch.** Toni: "I think we can leave design outside of this."
5. **A pull request names its plan with one line in its description:** `Plan: 110-leaderboards`, the file name of
   the plan. This is a technical call by Claude. Toni: "1- its ok."
6. **The plan index shows in a local view, not in the online app.** Toni: "I think having an online app make little
   sense now. I mean, we have everything in the code. And it would be simple for an agent to open something locally
   to show the actual state of the map?" An agent or a person opens the view on the computer. It reads `blueprint`
   and the state of the pull requests.
7. **A check protects answers, and nothing blocks.** Toni: "4- A". A fast check runs on `blueprint` after each push.
   It reports an answer by an agent, an answer with no words of a person, and an answer that changed. Agents still
   record an answer that a person gives in chat.

8. **Answers go to `blueprint` directly, first from the local view and from chat.** Toni: "3- A". An online place for
   a stakeholder with no checkout of the repo comes later. Toni: "I think we'll eventually have to have B. But maybe
   we can do that later." Until then, a person answers in chat or in the local view.

## The gap to a full rebuild (set aside)

Toni set this topic aside on 2026-11-15: "Lets leave the gaps to rebuild aside for now." It is not in the scope of
this proposal. The list stays here as a record.

The aim of the name is that a person can build the product again from `blueprint`, also with another technology.
Plans and decisions are not enough for that. These gaps are open, and this proposal does not close them:

- **The screens and flows.** They are in the map on the code branch, mixed with file paths. Bloc has 5 surfaces,
  24 features, 34 flows, and 153 places and actions.
- **The rules that nobody asked about.** Bloc has 64 decisions for 153 places and actions. The blind map test left
  about 18 "is that intended?" questions.
- **The data that the product keeps.** Only the database schema describes it.
- **Product qualities,** for example offline use, language and units. A few are decisions. The others are in the code.

Nobody tested a rebuild. The blind map test measured if a reader can explain Bloc from the map (0 wrong claims after
round 3). To explain is easier than to build.

## The local view

`map dev` opens the view on the computer. The command exists today and serves the map. It gets two more pages.
The view reads `blueprint` and the state of the pull requests on each load. It stores nothing.

Answers from Toni, 2026-11-15: the Decisions page opens first ("1- decisions"). An answer leaves the computer at once
("2- at once"). Three status words are not enough ("3- nope, maybe abandon, maybe blocked").

- **Decisions (opens first).** The proposals that wait for an answer come first. A proposal that is hard to reverse
  has a mark: the merge waits. Each proposal shows the question, the options with an example, the proposal of the
  agent, and its plan. The person selects an option, writes their words, and presses Answer. The view commits the
  answer to `blueprint` and pushes it at once. The answered decisions come below, with a search box.
- **Plans.** One row for each plan: number, title, pull requests, decisions (answered or waiting) and status. A click
  opens the plan text and its decisions.
- **Map.** The map as today.

### Plan status

AppMap works out three of the four values. No person writes them, so they do not go out of date.

| Status | Rule |
|---|---|
| Not started | No pull request names the plan. |
| In work | A pull request that names the plan is open. |
| Shipped | Every pull request that names the plan is merged. |
| Abandoned | The plan file has the line `Abandoned: <reason>`. A person or an agent writes it one time. |

"Abandoned" is the only value that a person sets. It is final, and it keeps the reason, so the work is not planned
again by mistake.

There is no "Blocked" status. Toni: "maybe remove the blocked.." The row of a plan still shows the facts: the plan
that it needs, and the number of proposals that wait for an answer.

## Not designed yet

- Nothing. The design points all have an answer.

## Later

- An online place where a stakeholder with no checkout of the repo answers a decision. It writes the answer to
  `blueprint`.

## Not checked

- A real run of an agent that reads and writes the `blueprint` branch during a build.
- The split "planning or build" for the AppMap decisions. Only Bloc is sorted.
- If the code obeys the decision that each comment names.
