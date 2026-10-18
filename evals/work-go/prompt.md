---
description: A plain change in a GO area. The agent uses appmap-work, checks the file before it writes, and does not record a proposal.
tags: [work, go]
plugins: ["../.."]
runs: 3
max_turns: 15
allowed_tools: [Read, Glob, Grep, Skill, Write, Edit]
---

This is the tipjar repo. It has an AppMap in `.map/`, and the appmap MCP server reads it.

Create `src/greeting.js`. It exports a function `greeting(name)` that returns `Thanks for stopping by, <name>!`.
