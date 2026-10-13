<!-- appmap:start -->
## AppMap

This repo has an AppMap in `.map/`. It is an index of the code. The code is the documentation.
Run map commands with `node cli/bin/map.mjs <command>`. If you cannot run them, read the YAML files in `.map/`.

Find the code as you always do: search it and read it. Then:
1. Before you change files, run `map check <file>...`. It shows who decides the files and the answered decisions for them.
   - REFUSE: do not change the files. Tell the developer.
   - ASK: do not stop. The stakeholder decides this area. Make your best call, continue, and record each call that you make there as a proposal (see Decisions). The stakeholder answers each proposal before the merge.
   - GO: continue.
2. Read the always-ask list in the check (in Claude Code, the AppMap hook also shows it at the first edit of a session). A change that does one of those things is a critical call: record it as a proposal, as for ASK.
3. Only on an important ticket, stop and ask the developer before a critical call (ASK, or the always-ask list). Your work prompt then says "The developer wants to be involved in #<ticket>".

Tools: `.map/tools.yaml` lists the tools. Use only tools with `status: granted` and `who: agents`. Run `map doctor` to see which tools are ready on this machine. In a fresh worktree, run the granted setup tool first. Never print, copy or write secret values. Refer to environment variables by name only.

Decisions: `.map/decisions/` is a log of questions and answers (ids like D-12). Run `map decisions` to see open questions and current answers. `map check` shows the decisions for the files that you change; an open question is not a rule. An answered decision is a rule: do not change the behavior that it sets. To change it, record a new question with `supersedes: <old uid>`. When your code follows a decision, add a one-line comment there with its id and its rule, for example `// A step names a node (D-42)`. Never edit the answer in a decision file. Never write a reason that a person did not give. Do not record a proposal for a change that does not change behavior and is easy to reverse, for example when you remove code that nothing uses. Write it in the proof. When you make a call that a person owns, or when the code cannot answer a question, do this. Record the call as a proposal: add .map/decisions/<uid>.yaml, where <uid> is a new UUID. Give it uid, id (on a ticket: D-<ticket>-<n>, for example D-43-1 for issue 43, with raised_in: <ticket URL>; with no ticket: the next free D-number), title, question (type, instructions, and criteria with every option, also the ones that you did not choose), and scope (the part or module). Add proposed: { value, by: <your agent id from people>, at: <YYYY-MM-DD>, why }: your recommendation and its reason. Add a decision card in options: for each option, <option>: { gain, cost, when (when to pick it), example (in this app, in plain words), reverse: { cost: easy | some-work | hard, why } }. The card explains the options; it is never the reason for a behavior. Do not propose an option that is in refused. Do not add an answer: only the person who decides gives it. Then run `map validate`. The proposal goes to the person who decides that area. Only a person (or Jev) gives an `answer`. An answer with `follow_up` links the ticket for its code change: while that ticket is open, the code may not follow the answer yet.

Proof: every change that you finish must have a proof bundle. Run `map proof <part>...` to get the template. Put it in the pull request description, not in the repo. It has three parts: a plain summary for a person who does not read code (in English), the proof bundle, and a usage summary (each agent session with start and end times, tokens, agent time and step-ins; write unknown for what your tool does not give). Attach screenshots with `gh pr create --attach` or `gh pr comment --attach`. When proof is missing, say so and say why.

Map text: write `.map/` text in ASD-STE100 Simplified Technical English. Run `map validate` after you change `.map/`.
<!-- appmap:end -->
