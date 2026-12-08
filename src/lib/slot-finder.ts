/**
 * Pure helpers for fixing a timetable by hand: find free slots for one lesson,
 * swap two lessons, and auto-place the lessons waiting in the Unplaced tray.
 *
 * "Free" uses the same rules as the drag preview (slotStatuses): the group has no
 * other class, the teacher has no other class, and the teacher is available.
 */
import type { ID, Lesson, Schedule, Teacher } from "./types";
import { isPlaced } from "./conflicts";
import { slotStatuses } from "./schedule-helpers";

export interface SlotSuggestion {
  day: number;
  period: number;
  /** Lower is better. */
  score: number;
  /** Short, human-readable notes about this slot (good and bad). */
  notes: string[];
}

const slotKey = (day: number, period: number) => `${day}:${period}`;

/**
 * Conflict-free slots for `lesson`, best first.
 * The lesson's own current slot is never suggested.
 */
export function findFreeSlots(lesson: Lesson, schedule: Schedule, teachers: Teacher[]): SlotSuggestion[] {
  const others = schedule.lessons.filter((l) => l.id !== lesson.id && isPlaced(l, schedule));
  const groupLessons = others.filter((l) => l.groupId === lesson.groupId);
  const teacherLessons = lesson.teacherId ? others.filter((l) => l.teacherId === lesson.teacherId) : [];

  const out: SlotSuggestion[] = [];
  for (const [key, status] of slotStatuses(lesson, schedule, teachers)) {
    if (!status.ok) continue;
    const [day, period] = key.split(":").map(Number);
    if (lesson.day === day && lesson.period === period && isPlaced(lesson, schedule)) continue;

    const groupDay = groupLessons.filter((l) => l.day === day).map((l) => l.period!);
    const notes: string[] = [];
    let score = 0;

    // Spread a subject over the week; a double period (adjacent) is the lesser evil.
    const sameSubject = groupLessons.filter((l) => l.day === day && l.subjectId === lesson.subjectId);
    if (sameSubject.length) {
      const adjacent = sameSubject.some((l) => Math.abs(l.period! - period) === 1);
      score += 12 * sameSubject.length - (adjacent ? 4 : 0);
      notes.push(adjacent ? "Makes a double period" : "Subject already on this day");
    }

    // Keep the group's day compact: count idle periods between classes.
    const gapDelta = gaps([...groupDay, period]) - gaps(groupDay);
    if (gapDelta < 0) notes.push("Fills a gap");
    if (gapDelta > 0) notes.push(`Leaves ${gapDelta} free period${gapDelta > 1 ? "s" : ""} in between`);
    score += gapDelta * 5;

    // Prefer earlier periods, like the generator does.
    score += period * 0.6;

    // Balance the teacher's load across the week.
    score += teacherLessons.filter((l) => l.day === day).length * 0.8;

    out.push({ day, period, score, notes });
  }

  const dayOrder = (d: number) => schedule.time.days.indexOf(d);
  return out.sort((a, b) => a.score - b.score || dayOrder(a.day) - dayOrder(b.day) || a.period - b.period);
}

/** Idle periods sandwiched between classes in one day. */
function gaps(periods: number[]): number {
  if (periods.length < 2) return 0;
  const unique = new Set(periods);
  return Math.max(...unique) - Math.min(...unique) + 1 - unique.size;
}

/** Swap the positions (day and period) of two lessons. Either may be unplaced. */
export function swapLessons(schedule: Schedule, aId: ID, bId: ID): Schedule {
  const a = schedule.lessons.find((l) => l.id === aId);
  const b = schedule.lessons.find((l) => l.id === bId);
  if (!a || !b || a.id === b.id) return schedule;
  return {
    ...schedule,
    lessons: schedule.lessons.map((l) =>
      l.id === a.id ? { ...l, day: b.day, period: b.period } : l.id === b.id ? { ...l, day: a.day, period: a.period } : l,
    ),
  };
}

export interface PlaceResult {
  schedule: Schedule;
  /** Lessons that went from the tray onto the grid. */
  placed: number;
  /** Lessons still in the tray. */
  remaining: number;
  /** Already placed lessons that were moved to another free slot to make room. */
  moved: number;
}

/**
 * Tries to put every unplaced lesson on a free slot, most constrained lesson first.
 * When a lesson has no free slot, it tries to move one blocking lesson to another
 * free slot to make room. It never creates a conflict.
 */
export function placeUnplaced(schedule: Schedule, teachers: Teacher[]): PlaceResult {
  let current = schedule;
  const pending = schedule.lessons.filter((l) => !isPlaced(l, schedule));
  let placed = 0;
  let moved = 0;

  const freeCount = (l: Lesson) => findFreeSlots(l, current, teachers).length;
  const queue = pending.map((l) => ({ id: l.id, free: freeCount(l) })).sort((a, b) => a.free - b.free);

  for (const { id } of queue) {
    const lesson = current.lessons.find((l) => l.id === id)!;
    const best = findFreeSlots(lesson, current, teachers)[0];
    if (best) {
      current = moveLesson(current, id, best.day, best.period);
      placed++;
      continue;
    }
    const repaired = makeRoom(current, lesson, teachers);
    if (repaired) {
      current = repaired;
      placed++;
      moved++;
    }
  }

  return { schedule: current, placed, remaining: pending.length - placed, moved };
}

function moveLesson(schedule: Schedule, id: ID, day: number | null, period: number | null): Schedule {
  return { ...schedule, lessons: schedule.lessons.map((l) => (l.id === id ? { ...l, day, period } : l)) };
}

/**
 * Find a slot where `lesson` is blocked by exactly one other lesson that can itself
 * move to a free slot. Returns the new schedule, or null if no such slot exists.
 */
function makeRoom(schedule: Schedule, lesson: Lesson, teachers: Teacher[]): Schedule | null {
  const placedOthers = schedule.lessons.filter((l) => l.id !== lesson.id && isPlaced(l, schedule));
  for (const d of schedule.time.days)
    for (let p = 0; p < schedule.time.periodsPerDay; p++) {
      const blockers = placedOthers.filter(
        (l) => l.day === d && l.period === p && (l.groupId === lesson.groupId || (!!lesson.teacherId && l.teacherId === lesson.teacherId)),
      );
      if (blockers.length !== 1) continue;
      const blocker = blockers[0];

      // Free the slot, check the lesson now fits there, then re-home the blocker.
      const freed = moveLesson(schedule, blocker.id, null, null);
      if (!slotStatuses(lesson, freed, teachers).get(slotKey(d, p))?.ok) continue;
      const withLesson = moveLesson(freed, lesson.id, d, p);
      const blockerNow = withLesson.lessons.find((l) => l.id === blocker.id)!;
      const target = findFreeSlots(blockerNow, withLesson, teachers)[0];
      if (target) return moveLesson(withLesson, blocker.id, target.day, target.period);
    }
  return null;
}
