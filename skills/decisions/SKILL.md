---
name: decisions
description: Design and build an app from recorded product decisions. Each decision is a question with options, a proposal from the agent and an answer from a person, in one file in `.decisions/`. Use before you change what an app does for its users, when the code cannot answer a product question, when the user asks to record, answer, list or change a decision, when you see a comment or a test name such as `(D-12)` in code, and to set up `.decisions/` in a repo.
---

# Decisions

An app is the sum of its product decisions. This skill tells you how to store them, link them and follow them.

- A **decision** is a question, its options, and an answer from a person.
- A **proposal** is a decision that has your recommendation and no answer yet.
- An answered decision is a rule. A proposal is not a rule.

## The rules

1. **Only a person gives an answer.** You propose. Never write `answer` from your own call. (D-14)
2. **Record only a product call.** A product call says what the app does for the people and agents who use it. Write the title, the question and the options in product words, with no technology names. The check: the decision is still true when the app is built again with another technology. A technical call gets a record in two cases only. It changes what a user gets now, or it limits what the product can do later. Record the product effect, and name the technology only in a `why` or a `risk`. (D-e7d1-1)
3. **Finish the work, then ask.** Do not stop the work for a proposal. Make your best call, record it and build it. When the work is done, ask each open proposal. (D-bd5f-6) Each proposal has its answer before the merge. (D-bd5f-3)
4. **Never edit an answer.** To change one, record a new decision that supersedes the old one. To add to one, see "When a rule grows".
5. **Never write a reason that a person did not give.**
6. Do not record a change that does not change behavior and is easy to reverse. Say it in the pull request description.

## The file

One file for each decision: `.decisions/<uid>.yaml`. `<uid>` is a new UUID in lower case, for example from `uuidgen | tr A-F a-f`.

```yaml
uid: 7c1f0c0e-3f0a-4a57-9b0e-2f6f1f0c9a11
id: D-7c1f-1
title: What a refund gives back
scope: refunds             # one product word, or all
question: A customer cancels an order after it ships. What does the customer get back?
proposed:
  value: minus-shipping
  by: claude                # your agent name
  at: "2026-12-07"
  why: The shop pays the carrier and cannot get that money back.
verify: The shop loses no money on a return in the next month.   # how we will know that the answer worked
options:                    # every option, also the ones that you did not choose. For yes or no: "yes" and "no", in quotes
  full:
    is: The full price.     # what the option does. The lines below it are the decision card
    gain: The rule is simple for the customer.
    risk: The shop loses the shipping cost on each return.
    example: A customer returns a 40 dollar order that cost 6 dollars to ship. The shop gives back 40 dollars.
    reverse: easy           # the cost to undo it: easy | some-work | hard
  minus-shipping:
    is: The price without the shipping cost.
    gain: A return costs the shop nothing.
    risk: A customer can find the rule unfair.
    example: The same customer gets back 34 dollars.
    reverse: easy
answer:                     # only after a person answers
  value: minus-shipping
  by: toni
  at: "2026-12-07"
  said: "minus shipping, yes"   # the words of the person
```

Optional fields:

- `supersedes: <uid>` or `supersedes: [<uid>, <uid>]`: this decision replaces those. (D-58)
- `raised_in: <URL>`: the ticket or pull request where the question came up.
- `follow_up: <ticket URL>`, in `answer`: the ticket for the code that does not follow the answer yet.
- `replaced_by: <uid> # <id>`, as the first line: the decision that replaces this one. Only a file in `.decisions/replaced/` has it. (D-943e-1)

The card explains the options. It is never the reason for a behavior. Each new decision has the card and the `verify` line. (D-65)

An old file can have an older format. Its `question` is a map with `type`, `instructions` and `criteria`. (D-02b2-2) It has `recorded_by`, and its `said` and `reverse` are maps. (D-ba0e-2) Do not change its format.

## The scope

The scope is the part of the product that the decision is about. It tells an agent which files to read. (D-ba0e-2)

- Each new decision has a scope.
- Use one product word, for example `refunds` or `shipping`. Write it in lower case, with no quotes and no spaces. Do not use the name of a module, a file or a screen.
- Before you make a new scope, look at the list of decisions. If a scope there is correct, use it.
- Use `all` only for a rule that each part of the product must follow.
- An old file can have no scope, or the old scope `global`. Read it as `all`. The list shows it as `all`.
- The scope is not part of the answer. If a scope is wrong, or is the name of a code module, correct it.

## Ids

The id is `D-<prefix>-<n>`, for example `D-7c1f-1`. Each branch has its own prefix, so the ids of two branches do not collide. (D-02b2-1)

- The prefix is the first 4 characters of the `uid` of the first decision that your branch adds. Each later decision of the branch uses the same prefix.
- If the 4 characters are all digits, make a new `uid`. A prefix of digits looks like an old id with a ticket number, such as `D-43-1`.
- `<n>` is 1 for the first decision of the branch, then 2, then 3.
- If the decision comes from a ticket, add `raised_in`. The ticket number is not part of the id.

This command prints the ids that your branch added. If it prints none, your decision is the first of the branch. If it prints ids, use their prefix and the next number. If the default branch is not `main`, replace `main` in the command. If the repo has no remote, replace `origin/main` with the commit where your branch starts.

```bash
git fetch -q origin; { git diff --name-only --diff-filter=A origin/main -- .decisions ':!.decisions/replaced'; git ls-files --others --exclude-standard .decisions ':!.decisions/replaced'; } | xargs grep -h '^id:'
```

- An old decision can have an id in an old form, such as `D-12` or `D-43-1`. Do not change it.
- Two open branches can get the same prefix, but this is rare. To find one after a merge, run `grep -h '^id:' .decisions/*.yaml | sort | uniq -d`. If it prints an id, give a new id to the newer decision. Then correct its comments and its tests in the code.
- The `uid` never changes. Links between decisions use the `uid`. Text and code use the `id`.

## The links

- **Code to decision.** Where code follows a decision, add a one-line comment that names it: `// A refund keeps the shipping cost (D-7c1f-1)`. This is the main link (D-51). To find the code of a decision, search for its id.
- **Test to decision.** A test that proves a decision has the id in its name, or in a comment on it: `a refund keeps the shipping cost (D-7c1f-1)`. To find the proof of a decision, search for its id. (D-c5e0-1)
- **Decision to decision.** `supersedes` makes a chain. The newest decision of a chain is the current one. When it gets its answer, the older files move to `.decisions/replaced/`. They are history, not rules.
- **Decision to ticket.** `raised_in` and `follow_up`.

## When a rule grows

A new decision can add to a rule that has an answer. Ask: is the old answer still complete when a person reads it alone? (D-ba0e-1)

- **No.** Write the full rule again in the new decision, and supersede the old one. Example: the shop decides to give back the tax too. The new decision says "A refund gives back the price and the tax, without shipping." An exception to a rule is also this case.
- **Yes.** Write a separate decision with the same scope. Example: how many days a customer has to return an item.

When you ask the person, say which part is new. Do not write only the new part with a link to the old decision.

## Before you change the app

1. List the current decisions with the command in "To list the decisions". Read all the titles. Then open the files of your scope, the files of `all`, and the ones that the comments and the tests in the code name. If a title in a different scope is about your task, open that file too.
2. Follow each answered decision. Add the comment where your code follows it. When you change code that follows a decision that has no test, you can add a test with its id. Do not go back to add tests for all the decisions that have none.
3. An answer with an open `follow_up` ticket is not in the code yet. Build it only if it is your task. When you build it, also write its test, as "When you make a product call" says.
4. If your change fails a test that has a decision id, read that decision. Do not change what the test expects only to make the test pass. If your change goes against an answered decision, say so. Record a new decision that supersedes it, with your proposal. When one change ends several decisions, for example when it removes a feature, record one decision that supersedes all of them.

## When you make a product call

1. Write the file as a proposal: all fields above, without `answer`.
2. Build your proposed option and continue the work.
3. Write a test that proves your proposed option. Use the case of its `example`. Put the id in the name of the test, or in a comment on it. (D-c5e0-1)
4. If the repo has no tests, or the decision has nothing to test, write no test. Say so in the pull request description.
5. Commit the file with the code that follows it.
6. When the work is done, ask the person each open proposal of the branch, one after the other (see below). Merge only after each one has its answer.

When your decision supersedes another, change or remove the comments and the tests that name the other decision.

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

- In a chat, name a decision that your branch added with its short number, the `<n>` of the id: "1, What a refund gives back: the price without shipping." (D-02b2-1)
- For any other decision, use the full id: "D-9a3e-2, Who can cancel an order: only the buyer."
- In a commit, a pull request, a ticket, a decision file or the code, always use the full id. This text stays after the branch is gone.
- If the person says a number alone, it means the decision with that short number that your branch added. If your branch has none, it means the old id `D-<n>`.
- If the person replies with a number alone to your question with options, the number is the option.

## When the person answers

1. Add `answer` to the file: the value, who, the date, and `said` with their own words. Change nothing else in the file.
2. If the answer is not the option that you built, change the code and its test to match the answer. Do this in the same work. If you cannot change them now, make a ticket and add `follow_up` to the answer. (D-91)
3. If the person refuses your option and names no other, ask which option they want. A refusal alone is not an answer.
4. If the decision supersedes other decisions, move their files to `.decisions/replaced/` in the same work. Add `replaced_by` as the first line of each, with the `uid` and the `id` of this decision. Change nothing else in them. (D-943e-1)

## A decision for later work

Only a person raises a decision for work that is not part of your task. Do not propose one. (D-e7d1-3)

When the person makes such a decision, record it with its `answer`. Do not build it. Make a ticket for the code. Add `follow_up` with the link of the ticket to the answer. (D-e7d1-2)

## To list the decisions

This command prints each current decision as `scope | id | title | answer`, in the order of the scopes. It does not read `.decisions/replaced/`. A line with no answer is a proposal that waits. A decision that a proposal supersedes stays in the list, because it is the rule until a person answers.

```bash
find .decisions -maxdepth 1 -name '*.yaml' -exec awk '{sub(/\r$/,"")} FNR==1{if(i)print s" | "i" | "t" | "a;i=t=a="";s="all"} /^[a-z_]+:/{k=$1} /^id:/{i=$2} /^title:/{t=substr($0,8)} /^scope:/{v=tolower($2);gsub(/["\047]/,"",v);if(v!=""&&v!="global"&&v!~/^#/)s=v} k=="answer:"&&/^  value:/{a=substr($0,10)} END{if(i)print s" | "i" | "t" | "a}' {} + | sort
```

## Set up a repo

1. Make the folder `.decisions/`. Add the line `.decisions/replaced/` to the file `.ignore` at the root of the repo, so that searches with ripgrep skip old decisions.
2. Add this block to `AGENTS.md` (or `CLAUDE.md`):

```markdown
## Decisions

The product decisions of this app are in `.decisions/`, one file each. An answered decision is a rule.
Before you change what the app does, load the `decisions` skill and follow it.
A comment or a test name such as `(D-12)` in the code names the decision that the code follows.
```

3. Do not invent old decisions from the code. Record decisions from now on, when real work raises them.
4. Tell the person these three things in short lines, then continue with their work (D-bd5f-2):
   - When you make a product call, you build your best option and ask them when the work is done.
   - They reply with the number of an option.
   - They do not need to open the files.
