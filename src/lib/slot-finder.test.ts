import { describe, expect, it } from "vitest";
import type { Lesson, Schedule, Teacher, TimeConfig } from "./types";
import { findFreeSlots, placeUnplaced, swapLessons } from "./slot-finder";
import { computeConflicts, isPlaced } from "./conflicts";
import { demoData } from "./defaults";
import { generateSchedule } from "./scheduler";

// A small school week: Mon–Tue, 4 periods of 60 min from 08:00, no breaks.
const TIME: TimeConfig = { days: [0, 1], startTime: "08:00", periodsPerDay: 4, periodMinutes: 60, passingMinutes: 0, recesses: [] };

const teacher = (id: string, extra: Partial<Teacher> = {}): Teacher => ({
  id,
  name: id,
  email: "",
  subjectIds: ["math", "art"],
  employment: "full-time",
  weeklyHours: 25,
  availability: { days: [0, 1], start: "08:00", end: "12:00" },
  ...extra,
});

const lesson = (id: string, groupId: string, teacherId: string | null, day: number | null, period: number | null, subjectId = "math"): Lesson => ({
  id,
  groupId,
  subjectId,
  teacherId,
  day,
  period,
});

const schedule = (lessons: Lesson[]): Schedule => ({
  id: "sch",
  name: "Test",
  createdAt: 0,
  updatedAt: 0,
  seed: 1,
  time: TIME,
  lessons,
  sourceHash: "",
  warnings: [],
});

const keys = (slots: { day: number; period: number }[]) => slots.map((s) => `${s.day}:${s.period}`);

describe("findFreeSlots", () => {
  it("US-011-S01: skips slots where the group or the teacher is busy", () => {
    const s = schedule([
      lesson("x", "g1", "t1", null, null),
      lesson("g", "g1", "t2", 0, 0), // group busy Mon P1
      lesson("t", "g2", "t1", 0, 1), // teacher busy Mon P2
    ]);
    const free = keys(findFreeSlots(s.lessons[0], s, [teacher("t1"), teacher("t2")]));
    expect(free).not.toContain("0:0");
    expect(free).not.toContain("0:1");
    expect(free).toHaveLength(6);
  });

  it("US-011-S02: skips slots outside a part-time teacher's availability", () => {
    const pt = teacher("t1", { employment: "part-time", availability: { days: [1], start: "08:00", end: "10:00" } });
    const s = schedule([lesson("x", "g1", "t1", null, null)]);
    expect(keys(findFreeSlots(s.lessons[0], s, [pt])).sort()).toEqual(["1:0", "1:1"]);
  });

  it("US-011-S03: never suggests the lesson's own slot", () => {
    const s = schedule([lesson("x", "g1", "t1", 0, 0)]);
    expect(keys(findFreeSlots(s.lessons[0], s, [teacher("t1")]))).not.toContain("0:0");
  });

  it("US-011-S04: ranks slots that keep the day compact and spread the subject first", () => {
    const s = schedule([
      lesson("x", "g1", "t1", null, null),
      lesson("a", "g1", "t2", 0, 0, "art"),
      lesson("b", "g1", "t2", 0, 2, "art"),
      lesson("m", "g1", "t2", 1, 0, "math"),
    ]);
    const [best] = findFreeSlots(s.lessons[0], s, [teacher("t1"), teacher("t2")]);
    // Mon P2 fills the gap between the two art lessons; Tue already has math.
    expect(`${best.day}:${best.period}`).toBe("0:1");
    expect(best.notes).toContain("Fills a gap");
  });

  it("US-011-S05: returns nothing when the week is full", () => {
    const busy = [0, 1].flatMap((d) => [0, 1, 2, 3].map((p) => lesson(`b${d}${p}`, "g1", "t2", d, p)));
    const s = schedule([lesson("x", "g1", "t1", null, null), ...busy]);
    expect(findFreeSlots(s.lessons[0], s, [teacher("t1"), teacher("t2")])).toEqual([]);
  });
});

describe("swapLessons", () => {
  it("US-011-S06: swaps day and period and leaves everything else alone", () => {
    const s = schedule([lesson("a", "g1", "t1", 0, 0), lesson("b", "g1", "t2", 1, 3), lesson("c", "g1", "t1", 1, 1)]);
    const out = swapLessons(s, "a", "b");
    expect(out.lessons.find((l) => l.id === "a")).toMatchObject({ day: 1, period: 3, teacherId: "t1" });
    expect(out.lessons.find((l) => l.id === "b")).toMatchObject({ day: 0, period: 0, teacherId: "t2" });
    expect(out.lessons.find((l) => l.id === "c")).toEqual(s.lessons[2]);
  });

  it("US-011-S07: can swap with an unplaced lesson", () => {
    const s = schedule([lesson("a", "g1", "t1", null, null), lesson("b", "g1", "t2", 1, 2)]);
    const out = swapLessons(s, "a", "b");
    expect(out.lessons[0]).toMatchObject({ day: 1, period: 2 });
    expect(out.lessons[1]).toMatchObject({ day: null, period: null });
  });

  it("does not mutate the input", () => {
    const s = schedule([lesson("a", "g1", "t1", 0, 0), lesson("b", "g1", "t2", 1, 3)]);
    const before = structuredClone(s);
    swapLessons(s, "a", "b");
    expect(s).toEqual(before);
  });
});

describe("placeUnplaced", () => {
  const teachers = [teacher("t1"), teacher("t2")];

  it("US-011-S08: places every lesson that has a free slot, without conflicts", () => {
    const s = schedule([lesson("a", "g1", "t1", null, null), lesson("b", "g1", "t1", null, null), lesson("c", "g2", "t1", null, null)]);
    const res = placeUnplaced(s, teachers);
    expect(res).toMatchObject({ placed: 3, remaining: 0 });
    expect(res.schedule.lessons.every((l) => isPlaced(l, res.schedule))).toBe(true);
    expect(computeConflicts(res.schedule, { subjects: [], teachers, groups: [] }).conflicts.filter((c) => c.kind !== "missing-teacher")).toEqual([]);
  });

  it("US-011-S09: moves one blocking lesson to make room when needed", () => {
    // t1 is part-time and only free Mon P1, where group g1 already has a class with t2.
    const pt = teacher("t1", { employment: "part-time", availability: { days: [0], start: "08:00", end: "09:00" } });
    const s = schedule([lesson("x", "g1", "t1", null, null), lesson("blocker", "g1", "t2", 0, 0)]);
    const res = placeUnplaced(s, [pt, teacher("t2")]);
    expect(res).toMatchObject({ placed: 1, remaining: 0, moved: 1 });
    expect(res.schedule.lessons.find((l) => l.id === "x")).toMatchObject({ day: 0, period: 0 });
    expect(isPlaced(res.schedule.lessons.find((l) => l.id === "blocker")!, res.schedule)).toBe(true);
  });

  it("US-011-S10: leaves lessons in the tray when nothing fits", () => {
    const busy = [0, 1].flatMap((d) => [0, 1, 2, 3].map((p) => lesson(`b${d}${p}`, "g1", "t2", d, p)));
    const s = schedule([lesson("x", "g1", "t1", null, null), ...busy]);
    expect(placeUnplaced(s, teachers)).toMatchObject({ placed: 0, remaining: 1, moved: 0 });
  });

  it("US-011-S11: puts back lessons removed from a generated demo schedule", () => {
    const data = demoData();
    const gen = generateSchedule({ ...data, time: data.settings.time, seed: 42 });
    const unplaceIds = new Set(gen.lessons.filter((l) => l.day !== null).slice(0, 10).map((l) => l.id));
    const s: Schedule = {
      ...schedule(gen.lessons.map((l) => (unplaceIds.has(l.id) ? { ...l, day: null, period: null } : l))),
      time: data.settings.time,
    };
    const before = computeConflicts(s, data).conflicts.length;
    const res = placeUnplaced(s, data.teachers);
    expect(res).toMatchObject({ placed: 10, remaining: 0 });
    expect(computeConflicts(res.schedule, data).conflicts.length).toBe(before);
  });
});
