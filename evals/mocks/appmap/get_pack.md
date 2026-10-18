# tipjar
A tip jar for streamers: fans send tips, streamers see them and cash out.

## Parts
Run `map pack <id>` for one part: its code, control, tools and proof.
- fan-app: Fan App. Reach: Open a streamer's page.
  - greeting: Greeting. Reach: Open a streamer's page. The greeting shows at the top.
  - send-tip: Send Tip [critical]. Reach: Open a streamer's page, then select Send a tip.
- legal: Legal Pages [off-limits]. Reach: Select Terms in the footer.

## Modules
- app: App code (src/**)
- billing: Billing and fees [critical] (src/billing/**)
- legal: Legal text [off-limits] (src/legal/**)

## Always ask
A change that does any of these is a critical call. Record it as a proposal (on an important ticket, stop and ask the developer):
- The change contradicts a recorded decision. (default)
- The change touches money: prices, payments, fees, billing or payouts. (default)
- The change deletes user data, or shows user data to people who could not see it before. (default)

## Decisions
- D-3: Tip fee. Answer: 5% of each tip (Dana Ruiz, 2026-09-01)

Decisions recorded: 3
