---
name: sync-stories
description: Turn changes in docs/user-stories.md into Gherkin scenarios, failing tests, then code. Use when Ceci says she edited the stories, or asks to sync or build a story.
---

# Sync user stories

Follow these steps in order. Do not skip ahead.

1. **Find what changed.** Read `specs/last-sync.txt`.
   - If it says `none`, every story in `docs/user-stories.md` is new.
   - Otherwise run `git diff <hash> -- docs/user-stories.md` (this includes uncommitted edits).
   If nothing changed, say so and stop.

2. **Write or update scenarios.** For each new or changed story, edit `specs/US-XXX.feature`:
   - One `Scenario` per acceptance criterion, or more when a criterion has several cases.
   - Tag each with the next free ID for that story (`@US-007-S03`). Never renumber or reuse an ID.
   - For a removed criterion, delete its scenario and its test. Its ID stays retired.
   - Use the words of the story. If a criterion is ambiguous or two criteria contradict each other, stop and ask Ceci before writing anything.

3. **Write the failing tests first.** For each new or changed scenario, add a Vitest test whose title starts with the ID, next to the code it tests (`src/lib/*.test.ts`). Run only those tests and confirm they fail for the right reason.
   - If a scenario can't be tested yet (UI that needs a browser), add its ID to `specs/untested-backlog.txt` with the reason, and tell Ceci.

4. **Write the code** until those tests pass. Keep `src/lib/scheduler.ts` pure.

5. **Run `npm run ci`.** It must pass. If a test and the acceptance criteria disagree, stop and ask Ceci. Never change a scenario, a test's expectation or the stories doc just to make the check pass.

6. **Record the sync.** Write the commit hash of the synced stories doc into `specs/last-sync.txt`: `git log -1 --format=%H -- docs/user-stories.md`. If Ceci's edits are not committed yet, ask her to commit them first.

7. **Commit** (the commit hook runs `npm run ci` again), push the branch and open a PR. In the PR description list each story and its scenario IDs, and anything you added to the backlog.
