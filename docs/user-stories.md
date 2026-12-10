# User stories

This file is the source of truth for what the app does. Ceci writes and edits it.
Claude reads it, turns changes into Gherkin scenarios in `specs/`, and never edits it without Ceci's approval.

## How to write a story

```
## US-007 Teacher hours cap
As a school director, I want a part-time teacher never scheduled over their contract,
so that the schedule respects what we agreed with them.

Acceptance criteria:
- A teacher is never given more class periods per week than their limit.
- Periods that no teacher can take stay unassigned and are listed for the director.
```

- Give each story the next free number (`US-001`, `US-002`, …). Never reuse a number, even after deleting a story.
- Write criteria as things you could check by looking at the app: "is never", "shows", "lists", with real numbers when they matter.
- Teacher hours are counted in class periods, not clock hours.
- To remove a story, keep its heading and write `Retired.` under it, so its number is not reused.

<!-- Stories start below. Existing features are backfilled in a separate PR. -->
