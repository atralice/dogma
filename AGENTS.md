<!-- appmap:start -->
## AppMap

This repo has an AppMap in `.map/`. It is an index of the code. The code is the documentation.
Run map commands with `node cli/bin/map.mjs <command>`. If you cannot run them, read the YAML files in `.map/`.

Before you start a task:
1. Run `map pack` to see all parts. Find the part that the task is about. Then run `map pack <id>`.
2. Before you change files, run `map check <file>...`.
   - REFUSE: do not change the files. Tell the developer.
   - ASK: stop and ask the developer. The stakeholder decides this area. Continue only after the developer records the answer. A work prompt from AppMap (the Tickets page) can give another rule for ASK. Then follow the prompt.
   - GO: continue.
3. Read the always-ask list. If the change does one of those things, stop and ask the developer.

Tools: `.map/tools.yaml` lists the tools. Use only tools with `status: granted` and `who: agents`. Run `map doctor` to see which tools are ready on this machine. In a fresh worktree, run the granted setup tool first. Never print, copy or write secret values. Refer to environment variables by name only.

Decisions: `.map/decisions/` is a log of questions and answers (ids like D-12). Run `map decisions` to see open questions and current answers. Read the decisions in the pack before you change a behavior: an answered decision is a rule; an open one is not. Never change an answer: add a new decision with `supersedes: <old uid>`. Never write a reason that a person did not give. If the code cannot answer a question, ask the developer; to record the question, add a decision with no `answer` (it goes to the person who decides that area). To suggest an answer yourself, set `proposed` with your agent id in people. Only a person (or Jev) gives an `answer`. An answer with `follow_up` links the ticket for its code change: while that ticket is open, the code may not follow the answer yet.

Proof: every change that you finish must have a proof bundle. Run `map proof <part>...` to get the template. Put the bundle in the pull request description. Attach screenshots with `gh pr create --attach` or `gh pr comment --attach`. When proof is missing, say so and say why.

Map text: write `.map/` text in ASD-STE100 Simplified Technical English. Run `map validate` after you change `.map/`.
<!-- appmap:end -->
