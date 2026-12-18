# Dogma

Dogma is a pattern to design and build an app from decisions. The Greek word *dogma* means "that which was decided".

- A **decision** is a product question, its options, and an answer from a person.
- An agent makes its best call, records it as a **proposal**, builds it, and asks.
- An answered decision is a rule. A comment in the code names the decision that the code follows: `(D-12)`.
- In a repo with tests, a test with the same id proves that the code follows the decision.

Each decision also has a scope, one product word such as `refunds`. An agent opens only the files for its task (D-ba0e-2).

There is no package and no app. The pattern is plain files and one skill.

## What is here

- [`skills/decisions/SKILL.md`](./skills/decisions/SKILL.md): the skill. It has the file format, the links and the rules for agents.
- [`.decisions/`](./.decisions): the decisions of Dogma itself, as an example. The old ones are in `.decisions/replaced/`.

## Use it in a repo

1. Install the skill in your repo (D-bd5f-1):

   ```bash
   npx skills add atralice/dogma --skill decisions
   ```

2. Tell your agent:

   ```text
   Set up decisions in this repo.
   ```

The agent makes `.decisions/`, adds a block to `AGENTS.md`, and tells you how it asks you for answers.

The command puts the skill in the repo, for example in `.claude/skills/decisions/`. Commit that folder, so that your team has the skill too.

If your agent tool has no skills, give it the file [`skills/decisions/SKILL.md`](./skills/decisions/SKILL.md) and ask it to follow "Set up a repo".

## History

Before December 2026, the name of Dogma was AppMap. It also had a map of the code, control, proof bundles, plans, a web app and a command line tool. The developer used only the decisions, so the rest left (D-88, What AppMap is, with decisions only: decisions only). The old code is in the git history.
