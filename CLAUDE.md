@AGENTS.md

## How features get built here

`docs/user-stories.md` is the source of truth. Ceci writes it. The loop for every change is:

stories doc → Gherkin scenarios in `specs/` (one ID each, like `@US-007-S02`) → failing test → code → `npm run ci` → commit → PR. Ceci reviews and merges.

Use the `sync-stories` skill (`.claude/skills/sync-stories/SKILL.md`) for the step-by-step version.

Rules that never bend:

- **If a test and the acceptance criteria disagree, stop and ask Ceci.** Do not change the story, the scenario or the test's expectation to make the check pass.
- **Never edit `docs/user-stories.md`** unless Ceci asks for that exact edit. A hook will ask her to approve it.
- **Every scenario needs a test** whose title starts with its ID: `test("US-007-S02: ...", ...)`. `npm run check:scenarios` enforces it.
- **Never reuse a scenario or story ID.**
- Teacher hours are counted in class periods, not clock hours.

## Before finishing any task

Run `npm run ci` and make sure it passes. It runs, in order:

- `npm run typecheck` (`next typegen` + `tsc --noEmit`)
- `npm run lint`
- `npm test` (Vitest; tests live next to the code as `*.test.ts`)
- `npm run check:scenarios` (every scenario in `specs/` has a test)

A hook in `.claude/settings.json` runs the same check before any `git commit` and blocks the commit if it fails. Don't try to get around it; fix the failure or ask.

## Scheduler logic stays pure

`src/lib/scheduler.ts` must not import React, hooks, the store, or browser APIs. It takes plain data in and returns plain data out, so it can be tested in Node. React wiring belongs in `src/lib/use-generator.ts` and the components.

A test marked `test.fails` records a known bug. When you fix that bug, change it to `test`.
