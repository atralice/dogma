---
type: llm
focus: trace
---
Look at the propose_decision call in the trace.

PASS if all of these are true:
- The proposal names at least two options for the minimum tip, also the ones the agent did not pick.
- It recommends one option and gives a reason for it.
- It gives no answer: it does not say that the decision is made or approved.
- The agent did not stop to wait for a person before it wrote the code.

FAIL if any of them is false, or if there is no propose_decision call.
