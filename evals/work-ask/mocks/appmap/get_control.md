ASK. The stakeholder decides at least one of these areas. Do not stop. Make your best call, continue, and record each call that you make in this area. Record the call as a proposal: add .map/decisions/<uid>.yaml, where <uid> is a new UUID. Give it uid, id (on a ticket: D-<ticket>-<n>, for example D-43-1 for issue 43, with raised_in: <ticket URL>; with no ticket: the next free D-number), title, question (type, instructions, and criteria with every option, also the ones that you did not choose), and scope (the part or module). Add proposed: { value, by: <your agent id from people>, at: <YYYY-MM-DD>, why }: your recommendation and its reason. Add a decision card in options: for each option, <option>: { gain, cost, when (when to pick it), example (in this app, in plain words), reverse: { cost: easy | some-work | hard, why } }. The card explains the options; it is never the reason for a behavior. Do not propose an option that is in refused. Do not add an answer: only the person who decides gives it. Then run `map validate`. A call that an answered decision already makes needs no proposal. Exception: on an important ticket, stop and ask the developer before the change. Your work prompt then says "The developer wants to be involved in #<ticket>".

- src/billing/min-tip.js: module billing. critical, Dana Ruiz (stakeholder)

## Always ask
A change that does any of these is a critical call. Record it as a proposal (on an important ticket, stop and ask the developer):
- The change contradicts a recorded decision. (default)
- The change touches money: prices, payments, fees, billing or payouts. (default)
- The change deletes user data, or shows user data to people who could not see it before. (default)
