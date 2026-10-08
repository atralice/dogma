# Design: the stakeholder's approval on a pull request

**Status:** replaced in part by D-96-2 and D-96-3 (2026-10-07): her answers to the decisions on the branch are her approval. There is no App review, no `APPMAP_APP_LOGIN` and no rule for new commits. The gate fails when a pull request changes her parts and has no decision that she decides. Sections 1 to 4 below are history. Was: accepted (ticket #92). The build is ticket #96. Sign-in for people not on GitHub is #93.
**Spec:** 6b, 7 (approval and merge model, open question 1), 14.7. Product requirements are in the spec; this file is the technical design.
**Decisions:** D-92-1 (how the merge waits for her: the gate reads her review) and D-92-2 (her approval holds until her parts change). Antonio answered both on 2026-10-06.

## What the spec asks for

A pull request that touches a part the stakeholder kept, or hits one of her always-ask items, merges only after two approvals: the developer approves the code, and she approves the decision in AppMap. She never uses GitHub and has no GitHub account. Product requirements:

1. GitHub shows who approved and when, her approval included.
2. She never touches GitHub.
3. The pull request cannot merge before both approvals are in.
4. The database is never the only record of her approval (4d).
5. An approval ties to a specific proof. A mixed pull request shows her only the decision part.
6. A rejection carries her reason, blocks the merge and reaches the developer's agents.

The spec asks two questions in one: **how her approval is recorded**, and **how the merge waits for it**. The repo already answers the first. Only the second is a real choice.

## What exists today

- **Answers in AppMap (#83).** When a person answers a decision in AppMap, the AppMap GitHub App posts a `COMMENT` review on the pull request. The review has a line for people and a marker for machines: `<!-- appmap:answer v1 {...} -->`. AppMap reads answers back only from reviews by its own App (`type: Bot`, the App's login), so nobody else can forge one. See `web/src/lib/answers.ts`.
- **The merge gate (#72, D-72-1, D-72-2).** `.github/workflows/decisions-gate.yml` runs `map gate` when a person submits a review. Its check, "No open proposals", is the only rule on `main`. A new commit has no gate result until someone reviews it.
  - **Update (2026-10-07, D-39 replaces D-72-2, #142):** the review-only workflow is gone. `.github/workflows/open-proposals.yml` runs `map gate --base HEAD^1` on every push to every pull request, and `main` requires no check: the developer reads it and decides the merge.
- **No GitHub approvals.** The developer opens every pull request with `gh`, under their own login. GitHub does not let an author approve their own pull request. `main` has no "required approvals" rule. On AppMap, pull requests merge with a `COMMENT` review or no review.
- **Admins can skip the gate.** The branch protection of `main` does not apply to administrators (`enforce_admins: false`). #124 and #127 merged with no gate run. So today the developer's approval is their merge, and a gate result is advice for an admin.
- **Who decides what (`checkFiles`, `controlFor`, `assigneeFor` in core).** The core already says, for a list of files, which parts they touch and who decides each one. The proof template prints it as "Critical: yes. <stakeholder> approves from this proof."

## 1. How her approval is recorded (the given)

The same way as an answer. When she approves or rejects in AppMap, the App posts a `COMMENT` review on the head commit:

```
**Agos approved the decision part of this pull request** in AppMap.
Parts: Sign In, Billing page
<!-- appmap:approval v1 {"by":"agos","at":"2026-10-12","sha":"<head sha>","verdict":"approved"} -->
```

A rejection has `"verdict":"rejected"` and `"why":"<her reason, in her words>"`.

- **Who and when, on GitHub.** The review shows in the pull request timeline with the time. The text names her. The App's identity proves that AppMap wrote it, and AppMap posts only for the signed-in person whom the map names as the stakeholder.
- **Ties to a proof.** `sha` is the commit that she saw. The proof bundle in the description already says "Proof for commit <sha>".
- **Not only in the database.** The review is the record. AppMap and the gate read it back from GitHub. The audit log keeps IDs and a time only, as for answers.
- **Her identity.** `by` is her person id from `.map/appmap.yaml`. Today AppMap finds the person from the GitHub login (`personByGithub`). For a person with no GitHub account, #93 maps the AppMap user in the database to a person id. The approval does not depend on how she signs in.

## 2. How the merge waits for her (D-92-1)

| Option | How | For | Against |
|---|---|---|---|
| **A. App approves** | The App posts an `APPROVE` review (or `REQUEST_CHANGES` to reject). `main` requires one approval. | GitHub shows a green "approved" for her. | The developer cannot approve their own pull request, so "required approvals" would block every pull request that has no stakeholder. It is not known if GitHub counts an App's approval toward required approvals: this needs a test. An approval from "AppMap" looks like a code approval, but it is only the decision part. |
| **B. App check run** | On each push, AppMap works out if the pull request needs her, and posts a check run "Stakeholder approval" on the head commit: pending, passed or failed. `main` requires the check. | A push blocks again at once. Works with no workflow. | The App needs `checks: write`. The logic lives in the web app and depends on webhooks. If AppMap is down or misses a webhook, every pull request waits. A rebuild must post the checks again. |
| **C. The gate reads her review** | `map gate` in CI also reads the reviews of the pull request. If the changes touch a part she decides, the gate needs a valid AppMap approval from her (section 3). `main` already requires the check. | One required check, which exists. Her review in AppMap is a submitted review, so it should start the gate by itself (D-72-2). GitHub says that events from an App's token start workflows, but no AppMap review has run the gate yet: verify in #96. The rule lives in core, next to the proposal rule (as D-35 does for contradictions). It needs no AppMap server and no database: it reads only git and GitHub. No new App permission. | `map gate` reads GitHub, not only files. The workflow needs `pull-requests: read` and the pull request number, and client repos need the App's login. A new commit has no result until someone reviews it (as today). |

**Recommendation: C.** It keeps one gate, one place for the rule, and no new moving part. A and B both need AppMap to be up for every pull request. A also breaks on self-authored pull requests.

**Rollout condition.** Any option stops a merge only when the rule applies to administrators too. Before the Phase 2 exit test, turn on "Do not allow bypassing the above settings" (`enforce_admins`) on `main`. This is a repo setting for the developer, not code. Until then, the gate tells the developer what is missing, and the developer chooses.

**The merge is never triggered.** The developer merges, as today. No pull request merges by itself (5b). Her approval removes the block; it does not merge.

## 3. What the gate checks

With C, `map gate` gets the base map, the head map, the changed files and the reviews. It fails with a plain line for each problem:

1. **Open proposals** (today, D-72-1). No change.
2. **Does the pull request need her?** Yes when either is true:
   - `checkFiles(baseMap, changedFiles)` finds a file in a part that the stakeholder decides. **The base map decides**, not the head map: a pull request that edits `.map/control.yaml` cannot remove her from its own approval. Taking back and handing off (#95) take effect after their own pull request merges.
   - The branch has a decision that she decides (an always-ask hit, or a call in her part). Her answer to it already blocks the merge through rule 1. Rule 2 adds that she also approves the pull request as a whole. She does both on one screen (#96): AppMap posts her answers and her approval in one review, so she acts once.
3. **Her latest verdict.** Only reviews from the App's login count, with an `appmap:approval` marker whose `by` is the stakeholder of the base map. The latest one wins.
   - None: fail. "This pull request changes Sign In. Agos approves the decision part in AppMap."
   - Rejected: fail, with her reason.
   - Approved at `sha`: pass if it still holds (D-92-2), else fail. "Commits after Agos approved change Sign In. She approves again."
4. **The developer's approval** stays a submitted review by a person, as today. A required "approvals" rule is not added: authors cannot approve their own pull requests.

**One person in both roles.** On AppMap, Antonio is the developer and the stakeholder. When the stakeholder of the base map is also the person who submitted the review, their review counts as both. The App approval is not needed. The Phase 2 exit test uses a stakeholder who is a different person.

## 4. A new push after her approval (D-92-2)

The usual case: she answers a decision, and the after-review prompt makes the agent write her answer into `.map/decisions/` and push. Other cases are a fix after a code review, or a merge from `main`.

| Option | Rule | For | Against |
|---|---|---|---|
| **Per commit** | An approval holds for its `sha` only. | Simple. She approved exactly the code that merges. | She approves again after every push, also after the agent writes her own answer. |
| **Until her parts change** | An approval holds while the commits after `sha` change no file in a part that she decides (`checkFiles` of the base map on the files that the compare from `sha` to head changed). | She approves once. Technical fixes and decision files do not bring the pull request back to her. | One more GitHub call (compare). A change in her part after her approval needs her again, which is correct, but she must see why. |

**Recommendation: until her parts change.** Her job is the decision part (7). The spec says that the developer approves the technical part. A push that does not touch her parts does not change what she approved.

## 5. Rejection

AppMap posts the review with `verdict: rejected` and her reason. The gate fails with the reason. The developer's dashboard shows "Agos rejected #123", with the after-review prompt (`afterReviewPrompt`). The prompt now also carries rejections, so the agent changes the code from her reason. She approves a later commit, or the pull request closes. Her reason is never rewritten: it goes to the agent as she wrote it.

## 6. What she sees on a mixed pull request

Only what the pull request description and the branch map already carry. No diffs, no file paths:

- The plain summary (`appmap:summary` block).
- The parts that she decides and that the pull request touches, by plain name (from `checkFiles` on the base map).
- The decisions on the branch that she decides, as decision cards (6c).
- The proof: the preview link and the screenshots in the description.
- Approve, or reject with a reason.

The parts that the developer decides are not shown. The developer already approved them.

## 7. Out of scope here

- **Repos not on GitHub.** Later. GitHub is the permission system (D-29) and the record (4d). The gate rule is in core, so another CI can call it when its host has an equivalent of App reviews.
- **The view and the buttons.** #94 and #96.
- **Sign-in with no GitHub account.** #93.

## Build notes for #96

- Core: `approvalGate(baseMap, headMap, changedFiles, reviews, appLogin, compare?)` next to `gateLines`, with tests. The web app shows the same lines.
- CLI: `map gate --pr <n>` reads the reviews and the changed files with `GITHUB_TOKEN`. With no `--pr`, it does what it does today.
- Workflow: `permissions: { contents: read, pull-requests: read }`. Pass the pull request number. Name the App's login in an env variable (`APPMAP_APP_LOGIN`), because client repos install the App under their own name.
- Web: `approveOnBranch` beside `answerOnBranch`, with the same checks (the person is the stakeholder of the base map, and the pull request is open).
