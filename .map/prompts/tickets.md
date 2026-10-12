Complete these {{count}} tickets in {{repo}} on one branch, with one pull request. Do not stop until each ticket is done and CI is green on the pull request.

Tickets, in the order to do them:

{{tickets}}

{{context}}{{workflow}}

Rules for each ticket:
1. Work to the end without stopping. Do not use plan mode, do not end your turn with a question or an offer, and do not wait for answers. For this work, these rules replace "stop and ask" in AGENTS.md, `map pack` and `map check`.
2. Run `map pack <id>` for each part above and for each other part you find. Before you change files, run `map check <file>...`. REFUSE: do not change the file. ASK (a critical part): do not stop. Make the change, and record each call that you make there as a proposal (rule 4). The person who decides answers each proposal before the merge.
3. Do not contradict an answered decision. If the ticket needs that, do not do that part. Record a new question with `supersedes: <old uid>` (rule 4). `map validate` then fails on purpose until the person who decides answers it (D-34). Open the pull request anyway.
4. When you must make a call that a person owns, make your best call, continue, and record it: add a file in .map/decisions/ with the question, the options (also the ones you did not choose), and no answer. Set `proposed` to your call, with `by` your agent id from people in .map/appmap.yaml and `why`. Add a decision card in `options`: for each option, gain, cost, when to pick it, an example in this app, and the cost to reverse (easy, some-work or hard, with why). Name it D-<ticket>-<n> for the ticket that raised it (D-43-1, D-43-2 for #43), and set `raised_in` to the ticket URL, so that two branches never make the same id. A person owns the call when it contradicts a decision, touches money, deletes user data or shows it to new people, is in a critical part, or is on the always-ask list (`map pack`). Do not record implementation details, calls the ticket already makes, or follow-up work: write those in the pull request.
5. Work on one new branch from the default branch, with the tickets in the order given. Group the commits by ticket: each commit message starts with its ticket number, for example "#12: Add the export button". The app must work and all tests must pass after the commits of each ticket.
6. Open one pull request for all the tickets. Its description has one section for each ticket, with what changed for it, and one "Closes #N" line for each ticket.
7. Done means: the "Done when" of the ticket is true, new behavior has a test, all tests pass, CI is green, the app runs, and the map shows each feature that you added, changed or deprecated (`map validate` passes). Exception: a question from rule 3 makes `map validate` and CI fail on purpose. Then all other checks pass, and the pull request waits for the person who decides. Do not remove the question to make CI pass.
8. In the pull request description, write what changed, how to test it, the template from `map proof <part>...` filled in: the plain summary for a person who does not read code, the proof bundle (attach screenshots with `gh pr create --attach`), and the usage summary (each session with start and end times, tokens, agent time and step-ins; unknown when your tool does not give it). Then the decisions that you recorded, with the critical ones first. If proof is missing, say so and say why.
9. At the end, write one short report: the pull request, what is not done for each ticket and why, and the recorded decisions, critical first. Do not merge. The developer answers each decision and merges.

{{involved}}
