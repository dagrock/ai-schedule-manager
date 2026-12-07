import type { Conflict, Group, Lesson, Schedule, Subject, Teacher } from "./types";
import { DAY_SHORT, periodTimes } from "./time";
import { isTeacherAvailable } from "./scheduler";

export function isPlaced(l: Lesson, s: Schedule): boolean {
  return (
    l.day !== null &&
    l.period !== null &&
    s.time.days.includes(l.day) &&
    l.period >= 0 &&
    l.period < s.time.periodsPerDay
  );
}

export interface ConflictReport {
  conflicts: Conflict[];
  /** lessonId -> messages */
  byLesson: Map<string, string[]>;
}

export function computeConflicts(
  schedule: Schedule,
  ctx: { subjects: Subject[]; teachers: Teacher[]; groups: Group[] },
): ConflictReport {
  const conflicts: Conflict[] = [];
  const teacherById = new Map(ctx.teachers.map((t) => [t.id, t]));
  const groupById = new Map(ctx.groups.map((g) => [g.id, g]));
  const subjectById = new Map(ctx.subjects.map((s) => [s.id, s]));
  const times = periodTimes(schedule.time);
  const slotLabel = (l: Lesson) => `${DAY_SHORT[l.day!]} P${l.period! + 1}`;
  const placed = schedule.lessons.filter((l) => isPlaced(l, schedule));

  const bucket = (keyFn: (l: Lesson) => string | null) => {
    const m = new Map<string, Lesson[]>();
    for (const l of placed) {
      const k = keyFn(l);
      if (!k) continue;
      const arr = m.get(k) ?? [];
      arr.push(l);
      m.set(k, arr);
    }
    return m;
  };

  for (const [, ls] of bucket((l) => `${l.groupId}|${l.day}|${l.period}`)) {
    if (ls.length < 2) continue;
    const g = groupById.get(ls[0].groupId);
    conflicts.push({
      kind: "group-overlap",
      message: `${g ? `${g.grade} ${g.name}` : "Group"} has ${ls.length} classes at ${slotLabel(ls[0])}`,
      lessonIds: ls.map((l) => l.id),
    });
  }

  for (const [, ls] of bucket((l) => (l.teacherId ? `${l.teacherId}|${l.day}|${l.period}` : null))) {
    if (ls.length < 2) continue;
    const t = teacherById.get(ls[0].teacherId!);
    conflicts.push({
      kind: "teacher-overlap",
      message: `${t?.name ?? "Teacher"} is double-booked at ${slotLabel(ls[0])}`,
      lessonIds: ls.map((l) => l.id),
    });
  }

  for (const l of placed) {
    const subj = subjectById.get(l.subjectId)?.name ?? "Lesson";
    if (!l.teacherId) {
      conflicts.push({ kind: "missing-teacher", message: `${subj} at ${slotLabel(l)} has no teacher`, lessonIds: [l.id] });
      continue;
    }
    const t = teacherById.get(l.teacherId);
    if (!t) {
      conflicts.push({ kind: "missing-teacher", message: `${subj} at ${slotLabel(l)}: teacher was deleted`, lessonIds: [l.id] });
      continue;
    }
    if (!isTeacherAvailable(t, l.day!, l.period!, times))
      conflicts.push({
        kind: "teacher-unavailable",
        message: `${t.name} is not available at ${slotLabel(l)}`,
        lessonIds: [l.id],
      });
    if (!t.subjectIds.includes(l.subjectId))
      conflicts.push({
        kind: "teacher-unqualified",
        message: `${t.name} does not teach ${subj}`,
        lessonIds: [l.id],
      });
  }

  const byLesson = new Map<string, string[]>();
  for (const c of conflicts)
    for (const id of c.lessonIds) {
      const arr = byLesson.get(id) ?? [];
      arr.push(c.message);
      byLesson.set(id, arr);
    }
  return { conflicts, byLesson };
}

export function teacherPlacedHours(schedule: Schedule): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of schedule.lessons) {
    if (!l.teacherId || !isPlaced(l, schedule)) continue;
    m.set(l.teacherId, (m.get(l.teacherId) ?? 0) + 1);
  }
  return m;
}

export function teacherAssignedHours(schedule: Schedule): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of schedule.lessons) {
    if (!l.teacherId) continue;
    m.set(l.teacherId, (m.get(l.teacherId) ?? 0) + 1);
  }
  return m;
}
