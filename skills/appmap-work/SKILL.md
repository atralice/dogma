---
name: appmap-work
description: Work on a change in a repo that has an AppMap (.map/). Find the parts, check control before each edit, record calls that a person owns as proposals, and write the proof bundle. Use for any code change in a repo with a .map/ directory.
---

# Work with AppMap

The repo has an AppMap in `.map/`. It is an index of the code. The code is the documentation. This skill is the same work as the AppMap block in AGENTS.md or CLAUDE.md. With the AppMap plugin, the `appmap` MCP server gives the same answers as the CLI. Without it, run `npx -y github:atralice/appmap <command>`.

## Before you change files

1. Get the index: MCP `get_pack` with no target, or `map pack`. Find the parts that the task is about. Then get the pack of each part: `get_pack` with the target, or `map pack <id>`.
2. Read the decisions in each pack. An answered decision is a rule. An open one is not a rule yet.
3. Check the files: MCP `check_files`, or `map check <file>...`.
   - REFUSE: do not change the file. Tell the developer.
   - ASK: do not stop. Make your best call, continue, and record each call that you make there as a proposal.
   - GO: continue.
4. Read the always-ask list in the pack. A change that does one of those things is a call that a person owns.

On an important ticket ("The developer wants to be involved in #<ticket>" in your prompt), stop and ask the developer before each such call.

## Record a call that a person owns

Use MCP `propose_decision`, or write `.map/decisions/<uid>.yaml` by hand (see AGENTS.md). Give every option, also the ones that you did not choose, and a decision card for each option. On a ticket, give the ticket, so the id is `D-<ticket>-<n>`. Never write an answer: only the person who decides gives it. Never write a reason that a person did not give. Then run `map validate`.

To see what waits for an answer, use MCP `list_decisions`, or `map decisions`.

## When you finish

Get the template: MCP `get_proof_template` with the parts that you changed, or `map proof <part>...`. Put it in the pull request description, filled in: the plain summary, the proof bundle and the usage summary. Attach screenshots with `gh pr create --attach`. When proof is missing, say so and say why.

Write `.map/` text in ASD-STE100 Simplified Technical English, and run `map validate` after you change `.map/`.
