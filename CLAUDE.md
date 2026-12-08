@AGENTS.md

## Before finishing any task

Run both and make sure they pass:

- `npm test` (Vitest; tests live next to the code as `*.test.ts`)
- `npm run lint`

## Scheduler logic stays pure

`src/lib/scheduler.ts` must not import React, hooks, the store, or browser APIs. It takes plain data in and returns plain data out, so it can be tested in Node. React wiring belongs in `src/lib/use-generator.ts` and the components.

A test marked `test.fails` records a known bug. When you fix that bug, change it to `test`.

"Hours" in teacher contracts and curricula mean class periods per week, not clock hours.
