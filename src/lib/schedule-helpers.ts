import type { Group, Lesson, Schedule, Subject, Teacher, TimeConfig } from "./types";
import { isPlaced, computeConflicts } from "./conflicts";
import { isTeacherAvailable, settingsHashOf, sourceHashOf } from "./scheduler";
import { periodTimes, sortedDays } from "./time";

export type SlotStatus = { ok: boolean; reasons: string[] };

/** For a lesson being dragged: which slots are conflict-free? key = "day:period" */
export function slotStatuses(lesson: Lesson, schedule: Schedule, teachers: Teacher[]): Map<string, SlotStatus> {
  const out = new Map<string, SlotStatus>();
  const times = periodTimes(schedule.time);
  const teacher = teachers.find((t) => t.id === lesson.teacherId) ?? null;
  const others = schedule.lessons.filter((l) => l.id !== lesson.id && isPlaced(l, schedule));
  const groupBusy = new Set(others.filter((l) => l.groupId === lesson.groupId).map((l) => `${l.day}:${l.period}`));
  const teacherBusy = new Set(
    lesson.teacherId ? others.filter((l) => l.teacherId === lesson.teacherId).map((l) => `${l.day}:${l.period}`) : [],
  );
  for (const d of schedule.time.days)
    for (let p = 0; p < schedule.time.periodsPerDay; p++) {
      const k = `${d}:${p}`;
      const reasons: string[] = [];
      if (groupBusy.has(k)) reasons.push("Group already has a class");
      if (teacherBusy.has(k)) reasons.push("Teacher is teaching another group");
      if (teacher && !isTeacherAvailable(teacher, d, p, times)) reasons.push("Teacher not available");
      out.set(k, { ok: reasons.length === 0, reasons });
    }
  return out;
}

export interface ScheduleStats {
  total: number;
  placed: number;
  unplaced: number;
  conflicts: number;
  /** Free periods sandwiched between classes, summed over groups and days. */
  groupGaps: number;
  /** Part-time teachers whose placed hours are below their contract. */
  partTimeShort: number;
}

export function scheduleStats(
  schedule: Schedule,
  ctx: { subjects: Subject[]; teachers: Teacher[]; groups: Group[] },
): ScheduleStats {
  const placedLessons = schedule.lessons.filter((l) => isPlaced(l, schedule));
  const { conflicts } = computeConflicts(schedule, ctx);
  let gaps = 0;
  for (const g of ctx.groups)
    for (const d of sortedDays(schedule.time.days)) {
      const ps = placedLessons
        .filter((l) => l.groupId === g.id && l.day === d)
        .map((l) => l.period!)
        .sort((a, b) => a - b);
      if (ps.length < 2) continue;
      const unique = new Set(ps);
      gaps += ps[ps.length - 1] - ps[0] + 1 - unique.size;
    }
  const hours = new Map<string, number>();
  for (const l of placedLessons) if (l.teacherId) hours.set(l.teacherId, (hours.get(l.teacherId) ?? 0) + 1);
  const partTimeShort = ctx.teachers.filter((t) => t.employment === "part-time" && (hours.get(t.id) ?? 0) < t.weeklyHours).length;
  return {
    total: schedule.lessons.length,
    placed: placedLessons.length,
    unplaced: schedule.lessons.length - placedLessons.length,
    conflicts: conflicts.length,
    groupGaps: gaps,
    partTimeShort,
  };
}

/** Who teaches one subject in one group, and for how many of its lessons. */
export interface SubjectTeachers {
  groupId: string;
  subjectId: string;
  total: number;
  /** Ordered by hours, largest first. teacherId null = lessons without a teacher. */
  teachers: { teacherId: string | null; hours: number }[];
}

/** Groups lessons (placed or not) by group and subject, counting hours per teacher. */
export function subjectTeachers(lessons: Lesson[]): SubjectTeachers[] {
  const byKey = new Map<string, SubjectTeachers>();
  for (const l of lessons) {
    const key = `${l.groupId}|${l.subjectId}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = { groupId: l.groupId, subjectId: l.subjectId, total: 0, teachers: [] };
      byKey.set(key, entry);
    }
    entry.total++;
    const t = entry.teachers.find((x) => x.teacherId === l.teacherId);
    if (t) t.hours++;
    else entry.teachers.push({ teacherId: l.teacherId, hours: 1 });
  }
  for (const e of byKey.values()) e.teachers.sort((a, b) => b.hours - a.hours);
  return [...byKey.values()];
}

/** True when more than one teacher shares the subject's hours in that group. */
export const isSplit = (s: SubjectTeachers) => s.teachers.filter((t) => t.teacherId).length > 1;

export interface OutdatedReasons {
  /** Subjects, teachers or groups changed since generation. */
  data: boolean;
  /** School day settings (days, periods, times, recesses) changed since generation. */
  settings: boolean;
}

/** Why a schedule no longer matches the current inputs. Both false means it is up to date. */
export function outdatedReasons(
  schedule: Schedule,
  current: { subjects: Subject[]; teachers: Teacher[]; groups: Group[]; time: TimeConfig },
): OutdatedReasons {
  const data = schedule.sourceHash !== sourceHashOf(current.subjects, current.teachers, current.groups);
  // Older schedules have no settingsHash: compare the fields the grid cannot edit
  // (recesses are edited per schedule, so they are left out of this fallback).
  const settings =
    schedule.settingsHash !== undefined
      ? schedule.settingsHash !== settingsHashOf(current.time)
      : JSON.stringify(withoutRecesses(schedule.time)) !== JSON.stringify(withoutRecesses(current.time));
  return { data, settings };
}

function withoutRecesses(time: TimeConfig) {
  return { days: [...time.days].sort((a, b) => a - b), startTime: time.startTime, periodsPerDay: time.periodsPerDay, periodMinutes: time.periodMinutes, passingMinutes: time.passingMinutes };
}
