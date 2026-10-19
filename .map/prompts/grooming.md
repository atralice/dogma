Groom ticket #{{number}} in {{repo}} before an agent builds it. Do not change code, and do not open a branch or a pull request.

Ticket #{{number}}: {{url}}
{{ticket}}

{{context}}

Steps:
1. Read the ticket. Find the code that it can touch, run `map check` on those files for their control, and run `map decisions` for the decisions that apply.
2. Propose to the developer, in this session:
   - Goal: what done looks like, in one sentence.
   - Map parts: the flows, features, surfaces and modules that the ticket touches, as `flow:<id>`, `feature:<id>`, `surface:<id>` or `module:<id>`.
   - Importance: whether the ticket needs the `important` label, and why. It needs it when it touches a critical part, or when it can break something that users depend on.
   - Warnings: when the ticket is too big, propose two or three smaller tickets, each with its own goal. When it touches a critical part, say that the agent will record proposals there.
3. Change the proposal until the developer agrees.
4. Write the result into the issue body with `gh issue edit {{number}} --body-file <file>`. Keep the text that is there, and add or replace two sections: "## Goal" with the goal, and "## Map parts" with one id on each line. AppMap reads the map parts from that section.
5. If the ticket needs it, add the label: run `gh label create important --force` (it makes the label when the repo has none), then `gh issue edit {{number}} --add-label important`. Open new tickets for a split only when the developer asks.
