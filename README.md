# AppMap

AppMap is a pattern to design and build an app from decisions.

- A **decision** is a product question, its options, and an answer from a person.
- An agent makes its best call, records it as a **proposal**, builds it, and asks.
- An answered decision is a rule. A comment in the code names the decision that the code follows: `(D-12)`.

There is nothing to install. The pattern is plain files and one skill.

## What is here

- [`skills/decisions/SKILL.md`](./skills/decisions/SKILL.md): the skill. It has the file format, the links and the rules for agents.
- [`.decisions/`](./.decisions): the decisions of AppMap itself, as an example. Most of them are history.

## Use it in a repo

Install the skill [`skills/decisions`](./skills/decisions) with your skill tool. Or paste this into your agent in the repo (it needs `gh` with access to `atralice/appmap`):

```text
Set up decisions in this repo. Read the skill with `gh api repos/atralice/appmap/contents/skills/decisions/SKILL.md -H 'Accept: application/vnd.github.raw'` and follow "Set up a repo".
```

## History

Before December 2026, AppMap also had a map of the code, control, proof bundles, plans, a web app and a command line tool. The developer used only the decisions, so the rest left (D-88, What AppMap is, with decisions only: decisions only). The old code is in the git history.
