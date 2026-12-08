import { describe, expect, test } from "vitest";
import { demoData } from "@/lib/defaults";
import { generateSchedule, type GenerateInput } from "@/lib/scheduler";
import { periodTimes, toMinutes } from "@/lib/time";
import type { Lesson } from "@/lib/types";

const SEEDS = [1, 42, 2024];

function demoInput(seed: number): GenerateInput {
  const d = demoData();
  return { subjects: d.subjects, teachers: d.teachers, groups: d.groups, time: d.settings.time, seed };
}

const placed = (lessons: Lesson[]) => lessons.filter((l) => l.day !== null && l.period !== null);

function countBy<T>(items: T[], key: (item: T) => string | null): Map<string, number> {
  const m = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k !== null) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

describe.each(SEEDS)("generateSchedule on demo data (seed %i)", (seed) => {
  const input = demoInput(seed);
  const result = generateSchedule(input);

  test("places every lesson", () => {
    expect(result.unplaced).toBe(0);
    expect(placed(result.lessons)).toHaveLength(result.lessons.length);
  });

  test("every lesson in the curriculum exists exactly once (group x subject x hours)", () => {
    const expected = new Map<string, number>();
    for (const g of input.groups)
      for (const c of g.curriculum) expected.set(`${g.id}|${c.subjectId}`, c.hoursPerWeek);

    const actual = countBy(result.lessons, (l) => `${l.groupId}|${l.subjectId}`);
    expect(actual).toEqual(expected);
    expect(new Set(result.lessons.map((l) => l.id)).size).toBe(result.lessons.length);
  });

  test("no group is in two places at the same day and period", () => {
    const counts = countBy(placed(result.lessons), (l) => `${l.groupId}|${l.day}|${l.period}`);
    const clashes = [...counts].filter(([, n]) => n > 1);
    expect(clashes).toEqual([]);
  });

  test("no teacher is in two places at the same day and period", () => {
    const counts = countBy(placed(result.lessons), (l) => (l.teacherId ? `${l.teacherId}|${l.day}|${l.period}` : null));
    const clashes = [...counts].filter(([, n]) => n > 1);
    expect(clashes).toEqual([]);
  });

  test("part-time teachers are only placed inside their availability", () => {
    // Checked independently of isTeacherAvailable so the test does not share the generator's logic.
    const times = periodTimes(input.time);
    const byId = new Map(input.teachers.map((t) => [t.id, t]));
    const outside: string[] = [];
    for (const l of placed(result.lessons)) {
      const t = l.teacherId ? byId.get(l.teacherId) : undefined;
      if (!t || t.employment !== "part-time") continue;
      const { start, end } = times[l.period!];
      const ok =
        t.availability.days.includes(l.day!) &&
        start >= toMinutes(t.availability.start) &&
        end <= toMinutes(t.availability.end);
      if (!ok) outside.push(`${t.id} day ${l.day} period ${l.period}`);
    }
    expect(outside).toEqual([]);
  });

  test("respects the fixed teacher assignment", () => {
    const fixed = input.groups[0].curriculum[0];
    const lessons = result.lessons.filter((l) => l.groupId === input.groups[0].id && l.subjectId === fixed.subjectId);
    expect(lessons.length).toBe(fixed.hoursPerWeek);
    expect(lessons.every((l) => l.teacherId === fixed.teacherId)).toBe(true);
  });

  test("the same seed gives the same result", () => {
    expect(generateSchedule(demoInput(seed))).toEqual(result);
  });
});

test("different seeds give different schedules", () => {
  const a = generateSchedule(demoInput(1)).lessons.map((l) => [l.day, l.period]);
  const b = generateSchedule(demoInput(2)).lessons.map((l) => [l.day, l.period]);
  expect(a).not.toEqual(b);
});

// KNOWN BUG — target of the next task. Remove `.fails` once fixed.
// Without Ana, Carlos is the only Math/CS teacher. Math (6 groups x 6 h) + CS (6 x 1 h) = 42 h,
// against his 25 h weeklyHours. Today the generator falls back to "assign anyway" in step 1
// (`fits.length ? fits : options`) and gives Carlos all 42 h; it only adds a warning.
// The expected behavior is that no teacher is assigned above weeklyHours.
test.fails("removing a teacher never pushes another teacher over weeklyHours", () => {
  const input = demoInput(1);
  input.teachers = input.teachers.filter((t) => t.id !== "t_ana");
  input.groups = input.groups.map((g) => ({
    ...g,
    curriculum: g.curriculum.map((c) => (c.teacherId === "t_ana" ? { ...c, teacherId: null } : c)),
  }));

  const result = generateSchedule(input);
  const hours = countBy(result.lessons, (l) => l.teacherId);
  const over = input.teachers
    .filter((t) => (hours.get(t.id) ?? 0) > t.weeklyHours)
    .map((t) => `${t.id}: ${hours.get(t.id)} h > ${t.weeklyHours} h`);

  expect(over).toEqual([]);
});
