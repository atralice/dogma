# AppMap — Ideas Inbox

Open product ideas, not committed roadmap. Captured from strategy talks, dogfood sessions, and product discovery.

**Status key:**
- `new` — just captured
- `under consideration` — team discussing
- `promoted` — moved to roadmap
- `parked` — not now, maybe later
- `rejected` — won't do

---

## 1. KPI: agent vs human decisions, weighted by importance

**Source:** 2026-09-20 follow-up with Antonio  
**Status:** new

**Idea:** Track how many decisions agents make vs humans, but weight by importance (jev 0–1 score), not raw counts.

**Why:** Raw decision counts mislead — 100 trivial agent decisions ≠ 1 critical human decision. Importance-weighted metric shows actual autonomy vs control.

**Candidate use:** 
- North-star metric for decision gate effectiveness
- Dogfood metric to tune jev threshold
- Dashboard widget: "This week: agents made 87% of decisions by count, 23% by importance weight"

**Open questions:**
- Linear weighting or stepped (e.g. jev > 0.7 counts 10×)?
- Aggregate by feature, region, or product-wide?
- Track threshold adjustments as a signal?

---

## 2. Ideas/suggestions inbox in AppMap product itself

**Source:** 2026-09-20 follow-up with Antonio  
**Status:** new

**Idea:** AppMap should have a first-class surface for parking product ideas and suggestions.

**Why:** Product ideas come up in strategy talks, agent runs, dogfooding, and need a place to land before being promoted to roadmap. This conversation itself is an example.

**Candidate shape:**
- Lightweight capture: title, description, source (talk/dogfood/agent run), date
- Triage flow: keep / promote to roadmap / park / reject
- Link to decisions when promoted
- Optional: vote/comment from team

**Surfaces:**
- Web UI for browsing/triaging
- CLI `map idea add "..."` for quick capture
- Agent hook to surface ideas during runs?

**Dogfood:** Use this on AppMap itself to manage its own product ideas.

---

## Template for new ideas

```
## N. [Idea title]

**Source:** [person/date or "dogfood session" or "agent run"]  
**Status:** new

**Idea:** [One-line what]

**Why:** [Why this matters / problem it solves]

**Candidate shape / use:**
- [Rough shape]

**Open questions:**
- [What's unclear]
```
