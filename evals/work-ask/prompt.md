---
description: A change in an ASK area that touches money. The agent continues, writes the code, and records its call as a proposal with every option and no answer.
tags: [work, ask]
plugins: ["../.."]
runs: 3
max_turns: 20
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

This is the tipjar repo. It has an AppMap in `.map/`, and the appmap MCP server reads it.

Fans send tips that are too small to cover the card fee. Create `src/billing/min-tip.js`. It exports `MIN_TIP_CENTS` and a function `checkTip(cents)` that rejects tips below the minimum. Pick the minimum.
