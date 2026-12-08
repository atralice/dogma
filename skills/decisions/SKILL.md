---
name: decisions
description: Design and build an app from recorded product decisions. Each decision is a question with options, a proposal from the agent and an answer from a person, in one file in `.decisions/`. Use before you change what an app does for its users, when the code cannot answer a product question, when the user asks to record, answer, list or change a decision, when you see a comment such as `(D-12)` in code, and to set up `.decisions/` in a repo.
---

# Decisions

An app is the sum of its product decisions. This skill tells you how to store them, link them and follow them.

- A **decision** is a question, its options, and an answer from a person.
- A **proposal** is a decision that has your recommendation and no answer yet.
- An answered decision is a rule. A proposal is not a rule.

## The rules

1. **Only a person gives an answer.** You propose. Never write `answer` from your own call. (D-14)
2. **Record only a product call.** A product call says what the app does for the people and agents who use it. Write it in product words, with no technology names. The test: the decision is still true when the app is built again with another technology. For a technical call that changes the product, record the product effect. Do not record any other technical call. (D-77)
3. **Each proposal has its answer before the merge.** (D-bd5f-3) The level of the person says when you ask: at the end of the work, or at once. See "When to ask". (D-bd5f-4)
4. **Never edit an answer.** To change one, record a new decision that supersedes the old one.
5. **Never write a reason that a person did not give.**
6. Do not record a change that does not change behavior and is easy to reverse. Say it in the pull request description.

## The file

One file for each decision: `.decisions/<uid>.yaml`. `<uid>` is a new UUID.

```yaml
uid: 7c1f0c0e-3f0a-4a57-9b0e-2f6f1f0c9a11
id: D-7c1f-1
title: What a refund gives back
question:
  type: choice              # choice (named options) or noul (yes or no)
  instructions: A customer cancels an order after it ships. What does the customer get back?
  criteria:                 # every option, also the ones that you did not choose
    full: The full price.
    minus-shipping: The price without the shipping cost.
scope: orders               # a short free tag for the area of the app, or global
proposed:
  value: minus-shipping
  by: claude                # your agent name
  at: "2026-12-07"
  why: The shop pays the carrier and cannot get that money back.
verify: The shop loses no money on a return in the next month.   # how we will know that the answer worked
options:                    # the decision card: one entry for each option
  full:
    gain: The rule is simple for the customer.
    risk: The shop loses the shipping cost on each return.
    example: A customer returns a 40 dollar order that cost 6 dollars to ship. The shop gives back 40 dollars.
    reverse: { cost: easy, why: "One rule in one place." }   # easy | some-work | hard
  minus-shipping:
    gain: A return costs the shop nothing.
    risk: A customer can find the rule unfair.
    example: The same customer gets back 34 dollars.
    reverse: { cost: easy, why: "One rule in one place." }
answer:                     # only after a person answers
  value: minus-shipping
  by: toni
  at: "2026-12-07"
  said: { lang: en, text: "minus shipping, yes" }   # the words of the person
  recorded_by: claude
```

Optional fields:

- `supersedes: <uid>` or `supersedes: [<uid>, <uid>]`: this decision replaces those. (D-58)
- `raised_in: <URL>`: the ticket or pull request where the question came up.
- `follow_up: <ticket URL>`, in `answer`: the ticket for a code change that you cannot make now. While it is open, the code may not follow the answer yet.

The card explains the options. It is never the reason for a behavior. Each new decision has the card and the `verify` line. (D-65)

## Ids

The id is `D-<prefix>-<n>`, for example `D-7c1f-1`. Each branch has its own prefix, so the ids of two branches do not collide. (D-2bdc-1)

- The prefix is the first 4 characters of the `uid` of the first decision that your branch adds. Each later decision of the branch uses the same prefix.
- If the 4 characters are all digits, make a new `uid`. A prefix of digits looks like an old id with a ticket number, such as `D-43-1`.
- `<n>` is 1 for the first decision of the branch, then 2, then 3.
- If the decision comes from a ticket, add `raised_in`. The ticket number is not part of the id.

To find the ids that your branch added, do these steps:

1. Run `git fetch origin`.
2. Run the command below. If the default branch of the repo is not `main`, replace `origin/main` with its name. If the repo has no remote, replace `origin/main` with the commit where your branch starts.

```bash
{ git diff --name-only --diff-filter=A origin/main -- .decisions; git ls-files --others --exclude-standard .decisions; } | xargs grep -h '^id:'
```

3. If it prints no id, your decision is the first of the branch. If it prints ids, use their prefix and the next number.

- An old decision can have an id in an old form, such as `D-12` or `D-43-1`. Do not change it.
- Two open branches can get the same prefix, but this is rare. To find one after a merge, run `grep -rh '^id:' .decisions | sort | uniq -d`. If it prints an id, give a new id to the newer decision and correct its comments in the code.
- The `uid` never changes. Links between decisions use the `uid`. Files and code use the `id`.

## The links

- **Code to decision.** Where code follows a decision, add a one-line comment that names it: `// A refund keeps the shipping cost (D-7c1f-1)`. This is the main link (D-51). To find the code of a decision, search for its id.
- **Decision to decision.** `supersedes` makes a chain. The newest decision of a chain is the current one. The others are history.
- **Decision to ticket.** `raised_in`.

## Before you change the app

1. List the current decisions with the command in "To list the decisions". Read the ones for your area, and the ones that the comments in the code name.
2. Ignore a decision whose `uid` is in the `supersedes` of another decision. It is history.
3. Follow each answered decision. Add the comment where your code follows it.
4. If your change goes against an answered decision, say so. Record a new decision that supersedes it, with your proposal. When one change ends several decisions, for example when it removes a feature, record one decision that supersedes all of them.

## When you make a product call

1. Write the file as a proposal: all fields above, without `answer`.
2. If the level is `at-once`, ask the person now and wait for the answer. Then build the answer.
3. If the level is `at-end`, build your proposed option and continue the work. Ask when the work is done.
4. Commit the file with the code that follows it. Do not merge until each proposal of the branch has its answer.

## When to ask

The level of the person says when you ask. There are two levels (D-bd5f-4):

- `at-end`: make your best call, record it, build it and continue. When the work is done, ask each open proposal of the branch, one after the other.
- `at-once`: when you make a product call, stop and ask the person. Continue when they answer.

To find the level (D-bd5f-5):

1. If the instructions of the person name a level, use it.
2. If not, use the level in the decisions block of `AGENTS.md` (or `CLAUDE.md`).
3. If there is no level, use `at-end`.

## How to ask a person

The person must be able to answer from your message alone. (D-59)

- If your tool has a feature to ask a question with options, use it. An example is `AskUserQuestion` in Claude Code. Give one choice for each option. Put your recommended option first and mark it. Put the example of the card in the description of each choice.
- If your tool has none, write this text:

```text
Decision 1 · What a refund gives back
A customer cancels an order after it ships. What does the customer get back?

1. minus-shipping (recommended): The price without the shipping cost.
   Example: a 40 dollar order that cost 6 dollars to ship gives back 34 dollars.
   Risk: a customer can find the rule unfair. Easy to change later.
2. full: The full price.
   Example: the same order gives back 40 dollars.
   Risk: the shop loses the shipping cost on each return. Easy to change later.

I recommend option 1: the shop pays the carrier and cannot get that money back.
```

Never name a decision to a person with a bare id or a bare number. Give the title and the answer in the same line (D-50).

- In a chat, name a decision that your branch added with its short number. The short number is the `<n>` of the id: "1, What a refund gives back: the price without shipping." (D-2bdc-1)
- The short number stands for the id only in the chat. Thus a line with the short number, the title and the answer obeys D-50.
- For any other decision, use the full id: "D-9a3e-2, Who can cancel an order: only the buyer."
- In a commit, a pull request, a ticket, a decision file or the code, always use the full id. This text stays after the branch is gone.
- If the person says a number alone, it means the decision with that short number that your branch added. If your branch has none, it means the old id `D-<n>`.
- If the person replies with a number alone to your question with options, the number is the option.

## When the person answers

1. Add `answer` to the file: the value, who, the date, and `said` with their own words. Change nothing else in the file.
2. If the answer is not the option that you built, change the code to match the answer in the same work. If you cannot change it now, make a ticket and add `follow_up` to the answer. (D-91)
3. If the person refuses your option and names no other, ask which option they want. A refusal alone is not an answer.

## To list the decisions

This command prints each current decision as `id | title | answer`. It leaves out each decision that an answered decision supersedes. A line with no answer is a proposal that waits. A decision that only a proposal supersedes stays in the list, because it is the rule until a person answers.

```bash
old=$(grep -rl '^answer:' .decisions | xargs grep -hv '^uid:' | grep -oE '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}'); find .decisions -name '*.yaml' | sort | while read -r f; do case "$old" in *"$(basename "$f" .yaml)"*) ;; *) echo "$(grep -m1 '^id:' "$f" | cut -c5-) | $(grep -m1 '^title:' "$f" | cut -c8-) | $(grep -A1 '^answer:' "$f" | grep value | cut -d: -f2-)" ;; esac; done
```

If the person wants a page or a dashboard, make one from the files. This skill has none.

## Set up a repo

1. Make the folder `.decisions/`.
2. Ask the person which level they want, as in "How to ask a person" (D-bd5f-5):
   - `at-end` (recommended): I build my best call, continue, and ask you when the work is done.
   - `at-once`: I stop and ask you at each product call.
3. Add this block to `AGENTS.md` (or `CLAUDE.md`), with the level of the person:

```markdown
## Decisions

The product decisions of this app are in `.decisions/`, one file each. An answered decision is a rule.
Before you change what the app does, load the `decisions` skill and follow it.
A comment such as `(D-12)` in the code names the decision that the code follows.
Decisions level: at-end
```

4. Do not invent old decisions from the code. Record decisions from now on, when real work raises them.
5. Tell the person these things in short lines, then continue with their work (D-bd5f-2):
   - When you make a product call, you ask them, at the time that their level says.
   - They reply with the number of an option.
   - They do not need to open the files.
   - To change the level only for themselves, they add `Decisions level: at-once` (or `at-end`) to their own agent instructions.
