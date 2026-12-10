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

<!-- Stories start below. -->

## US-001 Manage subjects
As a school director, I want to add, edit and delete the subjects the school teaches, each with its own color,
so that I can recognize them at a glance on the schedule.

Acceptance criteria:
- A subject needs a name of 2 to 60 characters. Two subjects can't have the same name (ignoring upper/lower case).
- A subject can have an optional short code of up to 6 letters and numbers. Two subjects can't share a code.
- Every subject has a color, chosen from a color picker.

## US-002 Import subjects from a CSV file
As a school director, I want to load many subjects at once from a CSV file,
so that I don't have to type them one by one.

Acceptance criteria:
- Each row has a name, and optionally a code and a color.
- Rows with a name that is too short or too long, a code that isn't letters and numbers, or an invalid color are rejected, with the reason.
- I see a preview of the rows before they are added.

## US-003 Manage teachers
As a school director, I want to add, edit and delete teachers with the subjects they teach and how many class periods they work,
so that the schedule only gives each teacher classes they can take.

Acceptance criteria:
- A teacher needs a name of 2 to 80 characters, unique in the school. Email is optional, but must be valid if given.
- A teacher teaches at least one subject.
- A teacher is full-time or part-time, with a weekly number of class periods between 1 and the number of periods in the school week.
- For a full-time teacher, that number is the most periods they can get. For a part-time teacher, it is their contract, which must be met exactly.
- A part-time teacher has working days and a time window. The window must end after it starts, contain at least one full class period, and cover enough periods for the contract.

## US-004 Manage grades and groups
As a school director, I want to add grades and groups, and say which subjects each group takes and for how many periods a week,
so that the schedule covers every group's curriculum.

Acceptance criteria:
- A group has a grade and a name, and the same grade and name can't be used twice.
- A group's curriculum has at least one subject, and the same subject can't be listed twice.
- Each subject has between 1 and the week's number of periods, and the total for the group can't be more than the periods in the week.
- I can fix a teacher for a subject in a group, but only a teacher who teaches that subject.

## US-005 Set up the school day
As a school director, I want to set the school days, the start time, the number and length of class periods, the time between classes and the recesses,
so that the schedule matches how my school actually runs.

Acceptance criteria:
- At least one school day is selected.
- A day has 1 to 14 periods of 15 to 180 minutes, with 0 to 30 minutes between classes, and can't run past midnight.
- A recess has a label, a length of 5 to 120 minutes, and happens after a period, before the last one.

## US-006 Generate a schedule without overlaps
As a school director, I want to generate a full weekly schedule from my teachers, subjects and groups,
so that I don't have to build it by hand.

Acceptance criteria:
- Every period of every group's curriculum becomes exactly one lesson, and every lesson is placed on the grid when there is room.
- A group is never in two places at the same time.
- A teacher is never in two places at the same time.
- A part-time teacher only gets lessons on their working days and inside their time window.
- A teacher fixed for a subject in a group teaches those lessons.
- Generating again with the same option number gives the same schedule. Different options give different schedules.

## US-007 Respect teacher hours
As a school director, I want the schedule to respect every teacher's weekly periods,
so that nobody is overloaded and part-time contracts are met.

Acceptance criteria:
- A teacher is never given more periods than their weekly number, even when there aren't enough teachers.
- Periods no teacher can take stay without a teacher, and I'm told how many are missing.
- A part-time teacher gets exactly their contract when the school's data allows it, otherwise I get a warning.
- A subject in a group goes to one teacher when someone has room. When nobody does, it is split between as few teachers as possible.
- A fixed teacher keeps the periods they have room for, and the rest stays without a teacher.

## US-008 Check readiness before generating
As a school director, I want to see what's missing or impossible in my data before I generate,
so that I can fix it instead of getting a broken schedule.

Acceptance criteria:
- Errors (the schedule can't work) are listed before warnings (it may not come out as expected).
- It's an error when: the week has no periods, a subject in a curriculum has no teacher, a subject's teachers don't have enough periods for it, a group needs more periods than the week has, or a fixed teacher has more periods than their limit.
- A teacher's capacity counts their availability, not only their weekly number, and a teacher who teaches two subjects is not counted twice.
- It's a warning when a part-time teacher's availability or the curriculum can't fill their contract, or when the data has invalid entries.
- Each issue links to the page or the form where I can fix it.
- The demo school has no issues.

## US-009 Know when a schedule is outdated
As a school director, I want to know when a schedule no longer matches my data or my school day settings,
so that I know to generate it again.

Acceptance criteria:
- Right after generating, the schedule is up to date.
- Changing subjects, teachers or groups marks it outdated.
- Changing the school day settings, including recesses, marks it outdated.
- Moving a recess on the grid of one schedule does not mark it outdated.

## US-010 Move lessons and see conflicts
As a school director, I want to drag lessons to another slot and immediately see when something is wrong,
so that I can adjust the schedule by hand safely.

Acceptance criteria:
- A dragged lesson snaps to the slot where it's dropped.
- A lesson is marked with an error when: its group has another lesson at the same time, its teacher has another lesson at the same time, its part-time teacher doesn't work then, its teacher doesn't teach the subject, or it has no teacher.
- A lesson can show several errors at once.
- A valid schedule shows no errors. Lessons not on the grid are not marked.

## US-011 Fix a schedule with grid tools
As a school director, I want help finding a good slot for a lesson, swapping two lessons and placing lessons that were left out,
so that I can fix a schedule quickly.

Acceptance criteria:
- "Find a free slot" only suggests slots where the group and the teacher are free and the teacher is available, never the lesson's current slot.
- Suggestions that keep the day compact and spread the subject over the week come first. When the week is full there are none.
- Swapping two lessons exchanges their slots and changes nothing else. A lesson can be swapped with one that isn't placed.
- "Place unplaced lessons" places every lesson that has a free slot without creating conflicts, moving one other lesson when that makes room. Lessons that don't fit stay in the tray.

## US-012 Create and move recesses on the schedule
As a school director, I want to add recesses and move them between periods on a schedule,
so that breaks are where the school needs them.

Acceptance criteria:
- I can add, edit and delete recesses in the school day settings.
- On a schedule's grid I can move a recess to after another period, and the times of the following periods update.

## US-013 Keep several schedule options
As a school director, I want to keep several generated options and regenerate any of them,
so that I can compare them and pick the best.

Acceptance criteria:
- I can generate a new option, rename it, delete it and choose which one is active.
- I can regenerate an option from scratch.

## US-014 Export a schedule
As a school director, I want to export a schedule as PDF or CSV,
so that I can print it or share it.

Acceptance criteria:
- I can export the timetable of one group or one teacher, or of all groups or all teachers.
- PDF and CSV grids show each period's time, the recesses, and each lesson's subject and teacher (or group).
- A CSV list export has one row per lesson.

## US-015 Keep my data between visits
As a school director, I want my data saved in this browser,
so that it's still there when I come back.

Acceptance criteria:
- Subjects, teachers, groups, settings and schedules are saved automatically in the browser.
- If the browser storage is full, I'm told to delete old schedule options.
- I can export all my data to a file and import it again. A file that isn't valid school data is rejected with the reason.
