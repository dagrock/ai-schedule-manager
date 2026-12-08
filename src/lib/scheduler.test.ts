import { describe, expect, test } from "vitest";
import { computeConflicts } from "@/lib/conflicts";
import { demoData } from "@/lib/defaults";
import { generateSchedule, type GenerateInput } from "@/lib/scheduler";
import { periodTimes, toMinutes } from "@/lib/time";
import type { AppData, Lesson, Schedule } from "@/lib/types";

const SEEDS = [1, 2, 42, 2026];

function inputFrom(data: AppData, seed: number): GenerateInput {
  return { subjects: data.subjects, teachers: data.teachers, groups: data.groups, time: data.settings.time, seed };
}

function placed(lessons: Lesson[]): Lesson[] {
  return lessons.filter((l) => l.day !== null && l.period !== null);
}

/** Counts how many lessons share each key. */
function countBy(lessons: Lesson[], key: (l: Lesson) => string | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const l of lessons) {
    const k = key(l);
    if (k !== null) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

function teacherLoad(lessons: Lesson[]): Map<string, number> {
  return countBy(lessons, (l) => l.teacherId);
}

describe.each(SEEDS)("generateSchedule on the demo school (seed %i)", (seed) => {
  const data = demoData();
  const result = generateSchedule(inputFrom(data, seed));

  test("creates every curriculum lesson exactly once", () => {
    const byGroupSubject = countBy(result.lessons, (l) => `${l.groupId}|${l.subjectId}`);
    const expected = new Map<string, number>();
    for (const g of data.groups)
      for (const c of g.curriculum) expected.set(`${g.id}|${c.subjectId}`, c.hoursPerWeek);

    expect(byGroupSubject).toEqual(expected);
    expect(new Set(result.lessons.map((l) => l.id)).size).toBe(result.lessons.length);
  });

  test("places every lesson with no warnings", () => {
    expect(result.unplaced).toBe(0);
    expect(placed(result.lessons)).toHaveLength(result.lessons.length);
    expect(result.warnings).toEqual([]);
  });

  test("never puts a group in two places at once", () => {
    const perSlot = countBy(placed(result.lessons), (l) => `${l.groupId}|${l.day}|${l.period}`);
    for (const [slot, n] of perSlot) expect(n, slot).toBe(1);
  });

  test("never puts a teacher in two places at once", () => {
    const perSlot = countBy(placed(result.lessons), (l) => (l.teacherId ? `${l.teacherId}|${l.day}|${l.period}` : null));
    for (const [slot, n] of perSlot) expect(n, slot).toBe(1);
  });

  test("only uses school days and existing periods", () => {
    for (const l of placed(result.lessons)) {
      expect(data.settings.time.days).toContain(l.day);
      expect(l.period).toBeGreaterThanOrEqual(0);
      expect(l.period).toBeLessThan(data.settings.time.periodsPerDay);
    }
  });

  test("places part-time teachers only inside their availability", () => {
    const times = periodTimes(data.settings.time);
    const partTimers = new Map(data.teachers.filter((t) => t.employment === "part-time").map((t) => [t.id, t]));

    for (const l of placed(result.lessons)) {
      const t = l.teacherId ? partTimers.get(l.teacherId) : undefined;
      if (!t) continue;
      const { start, end } = times[l.period!];
      const where = `${t.name} on day ${l.day} period ${l.period}`;
      expect(t.availability.days, where).toContain(l.day);
      expect(start, where).toBeGreaterThanOrEqual(toMinutes(t.availability.start));
      expect(end, where).toBeLessThanOrEqual(toMinutes(t.availability.end));
    }
  });

  test("assigns only teachers who teach the subject", () => {
    const teacherById = new Map(data.teachers.map((t) => [t.id, t]));
    for (const l of result.lessons) {
      expect(l.teacherId, `${l.groupId} ${l.subjectId}`).not.toBeNull();
      expect(teacherById.get(l.teacherId!)?.subjectIds).toContain(l.subjectId);
    }
  });

  test("keeps fixed teacher assignments", () => {
    // demoData() fixes Ana as the Math teacher of 1st Grade A.
    const math1A = result.lessons.filter((l) => l.groupId === "g_1a" && l.subjectId === "s_math");
    expect(math1A.length).toBeGreaterThan(0);
    for (const l of math1A) expect(l.teacherId).toBe("t_ana");
  });

  test("meets every part-time contract and respects every weekly limit", () => {
    const load = teacherLoad(result.lessons);
    for (const t of data.teachers) {
      const hours = load.get(t.id) ?? 0;
      if (t.employment === "part-time") expect(hours, t.name).toBe(t.weeklyHours);
      else expect(hours, t.name).toBeLessThanOrEqual(t.weeklyHours);
    }
  });

  test("produces a schedule with no conflicts", () => {
    const schedule: Schedule = {
      id: "test",
      name: "Test",
      createdAt: 0,
      updatedAt: 0,
      seed,
      time: data.settings.time,
      lessons: result.lessons,
      sourceHash: "",
      warnings: result.warnings,
    };
    expect(computeConflicts(schedule, data).conflicts).toEqual([]);
  });
});

describe("generateSchedule determinism", () => {
  test("the same seed gives the same result", () => {
    const a = generateSchedule(inputFrom(demoData(), 7));
    const b = generateSchedule(inputFrom(demoData(), 7));
    expect(a.lessons).toEqual(b.lessons);
    expect(a.warnings).toEqual(b.warnings);
  });

  test("a different seed gives a different placement", () => {
    const a = generateSchedule(inputFrom(demoData(), 7));
    const b = generateSchedule(inputFrom(demoData(), 8));
    const slots = (r: typeof a) => r.lessons.map((l) => `${l.day}:${l.period}`);
    expect(slots(a)).not.toEqual(slots(b));
  });
});

describe("generateSchedule when the school is short of teachers", () => {
  // KNOWN BUG, target of the next task: with Ana removed, every Math hour falls on
  // Carlos (42 h against his 25 h limit) instead of being capped or left unassigned.
  // When the generator treats weeklyHours as a hard cap this test starts passing;
  // Vitest then fails it on purpose, and test.fails should become a plain test.
  test.fails("never assigns a teacher more than their weeklyHours", () => {
    const data = demoData();
    data.teachers = data.teachers.filter((t) => t.id !== "t_ana");
    for (const g of data.groups) for (const c of g.curriculum) if (c.teacherId === "t_ana") c.teacherId = null;

    const result = generateSchedule(inputFrom(data, 1));
    const load = teacherLoad(result.lessons);
    for (const t of data.teachers) expect(load.get(t.id) ?? 0, t.name).toBeLessThanOrEqual(t.weeklyHours);
  });
});
