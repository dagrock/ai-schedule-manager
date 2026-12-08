# CLAUDE.md

@AGENTS.md

## Before finishing any task

Run both and make sure they pass:

- `npm test` (Vitest, runs `src/**/*.test.ts`)
- `npm run lint`

## Scheduler rules

- Keep the scheduling logic pure: `src/lib/scheduler.ts` and `src/lib/conflicts.ts` take plain data and return plain data. No React, no hooks, no `localStorage`, no DOM in them. UI code calls them through hooks such as `src/lib/use-generator.ts`.
- When you change scheduler behavior, add or update tests in `src/lib/scheduler.test.ts` or `src/lib/conflicts.test.ts`. Use `demoData()` from `src/lib/defaults.ts` and fixed seeds so results are reproducible.
- A `test.fails` test documents a known bug. When your change fixes it, Vitest reports it as failing: turn it into a plain `test`.
- "Hours" in teacher contracts and curricula mean class periods per week, not clock hours.
