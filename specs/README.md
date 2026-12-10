# Specs

Claude writes these files from `docs/user-stories.md`. Ceci reviews them in each PR.

- One file per story: `US-007.feature` (or `US-007-teacher-hours.feature`).
- Each scenario has exactly one ID tag: `@US-007-S02` = story 7, scenario 2.
- IDs are never reused. A removed scenario keeps its number retired.
- Every scenario needs a test whose title starts with its ID:
  `test("US-007-S02: extra periods stay unassigned", ...)`.
- `npm run check:scenarios` fails when a scenario has no test, when a test points to an ID that does not exist, or when an ID is used twice.

Other files here:

- `last-sync.txt`: the commit of `docs/user-stories.md` that was last turned into scenarios (`none` until the first sync).
- `untested-backlog.txt`: scenarios allowed to be untested for now, for example UI behavior that needs browser tests. It should only shrink.
