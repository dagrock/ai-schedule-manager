# Timetable — School Schedule Manager

A Next.js app for building conflict-free school timetables. You add subjects, teachers and groups, generate a schedule, adjust it by drag and drop, and export it to PDF or CSV.

## Requirements

- **Node.js 20.9 or newer.** The repo includes `.nvmrc` (Node 22): run `nvm use`.

## Run it

```bash
nvm use            # switch to Node 22
npm install
npm run dev        # http://localhost:3000
```

Production build:

```bash
npm run build && npm start
```

## Features

| Area | What it does |
| --- | --- |
| **Subjects** | Add, edit and delete subjects (name, code, color). Import many at once from CSV, with a per-row validation preview. |
| **Teachers** | Name, email and the subjects they teach (one or more). Each teacher is full time (with a max hours limit) or part time (contracted hours, working days and a time window). |
| **Grades & Groups** | Add a whole grade with N groups in one step, optionally copying a curriculum. Each group lists subjects × hours per week, with an optional fixed teacher (otherwise the teacher is chosen automatically). |
| **School menu** | The school name in the header (on every page) opens a menu with the name and a **Configuration** option to rename the school. The sidebar shows the same name. |
| **School Day** | Days, start time, number and length of periods, passing time between classes, recesses and breaks, with a live timeline preview. Also backup export/import, the demo loader and a full reset. |
| **Schedule** | Generate, regenerate and keep several **options**. Drag lessons onto any slot (they snap to it), or to and from the *Unplaced* tray. Drag breaks to move them between periods. Undo and redo. View by group or by teacher. |
| **Conflicts** | Marked in red, with a list in the Issues panel: group overlap, teacher double-booked, teacher outside availability, unqualified teacher, missing teacher. While you drag, free slots turn green and conflicting slots turn red. |
| **Export** | PDF (current or all groups/teachers, in subject colors), CSV grids, and a flat CSV list of every lesson. |

### How the generator works (`src/lib/scheduler.ts`)

1. **Assign teachers** to each group's subjects, starting with the subjects that have the fewest qualified teachers. A teacher's weekly hours are a **hard limit**: nobody is ever assigned more. When no single teacher has room for all of a subject's hours in a group, the hours are **split** between qualified teachers (as few as possible). Hours that still don't fit stay without a teacher and the generator explains why. **Part-time teachers are filled first, up to their exact contracted hours**, taking hours over from full-time teachers when needed. A fixed teacher keeps the subject up to their limit.
2. **Place lessons**, hardest first, into slots where the group is free, the teacher is free and the teacher is available. The scoring spreads a subject across the week and keeps group days compact. If a lesson doesn't fit, a repair step moves one blocking lesson somewhere else.
3. It runs **many seeded attempts** and keeps the best one, so each "New option" gives a different valid timetable.
4. Anything it can't place goes to the **Unplaced** tray, and the reason is listed under *Generator notes*.

## Testing every feature (about 10 minutes)

1. **Dashboard → Load demo school.** This loads 10 subjects, 11 teachers (5 part time) and 6 groups.
2. **Schedule → Generate schedule.** Expect *180/180 lessons placed, 0 conflicts*.
3. **Drag a lesson** onto another lesson in the same group. While you drag, free cells turn green and conflicting cells turn red. Drop it: both lessons get a red ring and the **Issues** panel lists the overlap. Press **Ctrl/⌘+Z** (or the Undo button) to revert.
4. **Drag a lesson to the *Unplaced* tray**, then drag it back onto the grid.
5. **Click a lesson** to open its details. Change the day, period or teacher with dropdowns (this is the touch- and keyboard-friendly way to move lessons).
6. **Move a break:** drag the ⋮⋮ handle on *Recess* to "Place break after period 1". Class times update. A part-time teacher may now be flagged as unavailable, which is expected because their classes moved.
7. **Add break** (toolbar), then edit or delete it with the pencil icon on the break row.
8. **By Teacher** view: pick *Jorge Navarro* (part time). Striped cells show when he is unavailable. The **Teacher hours** tab shows scheduled vs. contracted hours.
9. **New option** creates another timetable. Switch between options with the chips; each one shows its conflicts and gaps. Rename, duplicate or delete options from the toolbar. **Regenerate** rebuilds the current option from scratch (and can be undone).
10. **Export** → PDF of all groups, CSV of one teacher, and the CSV list of every lesson.
11. **Validation:**
    - Subjects: an empty name, or a duplicate like "Mathematics", is rejected.
    - Teachers: a part-time teacher with 30 h and an 08:00–09:00 window is rejected.
    - Groups: hours above the weekly total are rejected.
    - CSV import: paste `name,code\nBiology,BIO\nMathematics,MAT\nX,TOOLONGCODE`. Only Biology is valid.
12. **Persistence:** reload the page and everything is still there. Edits save automatically ("All changes saved" in the top bar), and the **Save** button forces a save. Open two tabs and they stay in sync.
13. **Change data after generating** (for example, edit a group). A banner says the schedule is out of date and offers Regenerate.
14. **Mobile:** narrow the window. The sidebar becomes a menu, and the grid scrolls sideways. On touch screens, press and hold a lesson to drag it.
15. **School menu:** click the school name in the header → **Configuration**, type a new name and press **Save**. The header, sidebar and dashboard update, and the name persists after a reload. A name shorter than 2 characters is rejected.
16. **School Day → Export backup** downloads a JSON file. **Import backup** restores it.

## Project structure

```
src/
  app/                    # App Router pages (/, /subjects, /teachers, /groups, /schedule, /settings)
  components/
    ui/                   # Button, inputs, Modal (native <dialog>), toasts, color picker
    schedule/             # Grid (dnd-kit), lesson card/dialog, side panels, export menu
    subjects/ teachers/ groups/ settings/
  lib/
    types.ts              # Domain model
    scheduler.ts          # Generator
    conflicts.ts          # Conflict detection
    validation.ts         # Zod schemas for every form
    store.tsx             # useReducer + context, debounced autosave, cross-tab sync
    storage.ts            # localStorage adapter (swap for an API later)
    export.ts             # PDF (jspdf + autotable) and CSV (papaparse)
    time.ts               # Timeline math (periods, passing time, recesses)
```

## Swapping localStorage for a backend

Everything goes through `loadData` / `saveData` in `src/lib/storage.ts`, and the reducer in `src/lib/store.tsx` is the only place that writes. To move to a real API, replace those two functions (or dispatch to server actions). The UI doesn't need to change.
