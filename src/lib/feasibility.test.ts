import { describe, expect, it } from "vitest";
import { checkFeasibility, issueHref, maxAssignableHours, type FeasibilityInput } from "./feasibility";
import { demoData } from "./defaults";
import { outdatedReasons } from "./schedule-helpers";
import { settingsHashOf, sourceHashOf } from "./scheduler";
import type { Group, Schedule, Teacher, TimeConfig } from "./types";

const ALL_DAYS = [0, 1, 2, 3, 4];

/** 5 days x 4 periods of 60 min from 08:00, no breaks: 20 periods per week, 08:00-12:00 every day. */
const TIME: TimeConfig = { days: ALL_DAYS, startTime: "08:00", periodsPerDay: 4, periodMinutes: 60, passingMinutes: 0, recesses: [] };

const subjects = [
  { id: "math", name: "Math", code: "MAT", color: "#000000" },
  { id: "art", name: "Art", code: "ART", color: "#000000" },
];

function teacher(id: string, subjectIds: string[], weeklyHours: number, extra: Partial<Teacher> = {}): Teacher {
  return {
    id,
    name: id,
    email: "",
    subjectIds,
    employment: "full-time",
    weeklyHours,
    availability: { days: ALL_DAYS, start: "08:00", end: "12:00" },
    ...extra,
  };
}

function group(id: string, items: [subjectId: string, hours: number, teacherId?: string][]): Group {
  return {
    id,
    grade: "1st",
    name: id,
    curriculum: items.map(([subjectId, hoursPerWeek, teacherId], i) => ({ id: `${id}_${i}`, subjectId, hoursPerWeek, teacherId: teacherId ?? null })),
  };
}

function input(teachers: Teacher[], groups: Group[], time: TimeConfig = TIME): FeasibilityInput {
  return { subjects, teachers, groups, time };
}

const keys = (data: FeasibilityInput) => checkFeasibility(data).map((i) => i.key);

describe("checkFeasibility", () => {
  it("US-008-S01: finds no issues in the demo school", () => {
    const demo = demoData();
    expect(checkFeasibility({ ...demo, time: demo.settings.time })).toEqual([]);
  });

  it("US-008-S02: reports an error when one demo teacher is removed and the rest cannot cover the hours", () => {
    const demo = demoData();
    const teachers = demo.teachers.filter((t) => t.id !== "t_miguel");
    const issues = checkFeasibility({ ...demo, teachers, time: demo.settings.time });
    expect(issues.some((i) => i.severity === "error" && i.key === "subject-short:s_sci")).toBe(true);
  });

  it("US-008-S03: flags an empty week", () => {
    const issues = checkFeasibility(input([], [], { ...TIME, days: [] }));
    expect(issues).toEqual([expect.objectContaining({ key: "week-empty", severity: "error", target: { page: "settings" } })]);
  });

  it("US-008-S04: flags a subject that no teacher teaches", () => {
    const issues = checkFeasibility(input([teacher("t1", ["math"], 20)], [group("g1", [["art", 2]])]));
    expect(issues).toEqual([expect.objectContaining({ key: "no-teacher:art", severity: "error" })]);
  });

  it("US-008-S05: flags a subject whose teachers do not have enough hours", () => {
    const groups = [group("g1", [["math", 6]]), group("g2", [["math", 6]])];
    expect(keys(input([teacher("t1", ["math"], 10)], groups))).toContain("subject-short:math");
    expect(keys(input([teacher("t1", ["math"], 10), teacher("t2", ["math"], 2)], groups))).toEqual([]);
  });

  it("US-008-S06: counts availability, not only the weekly limit, as a teacher's capacity", () => {
    // 25 h limit, but available on Mondays only: 4 periods.
    const t = teacher("t1", ["math"], 25, { employment: "part-time", weeklyHours: 4, availability: { days: [0], start: "08:00", end: "12:00" } });
    expect(keys(input([t], [group("g1", [["math", 6]])]))).toContain("subject-short:math");
  });

  it("US-008-S07: catches a teacher counted for two subjects with a max-flow check", () => {
    // Each subject alone fits (t1 has 10 h free), but both together need 16 h.
    const teachers = [teacher("t1", ["math", "art"], 10), teacher("t2", ["math"], 2)];
    const groups = [group("g1", [["math", 8]]), group("g2", [["art", 8]])];
    const issues = checkFeasibility(input(teachers, groups));
    expect(issues.map((i) => i.key)).toEqual(["shared-short"]);
    expect(issues[0].message).toContain("12 of the 16");
  });

  it("US-008-S08: flags a group that needs more periods than the week has", () => {
    const groups = [group("g1", [["math", 21]])];
    const issues = checkFeasibility(input([teacher("t1", ["math"], 40)], groups));
    expect(issues).toContainEqual(expect.objectContaining({ key: "group-overfull:g1", severity: "error", target: { page: "groups", id: "g1" } }));
  });

  it("US-008-S09: flags a fixed teacher who is over their hours", () => {
    const groups = [group("g1", [["math", 4, "t1"]]), group("g2", [["math", 4, "t1"]])];
    const issues = checkFeasibility(input([teacher("t1", ["math"], 6)], groups));
    expect(issues).toContainEqual(expect.objectContaining({ key: "fixed-over:t1", severity: "error", target: { page: "teachers", id: "t1" } }));
  });

  it("US-008-S10: subtracts fixed hours before checking the open hours", () => {
    // t1 has 6 h; 4 are fixed in g1, so only 2 are left for g2's 4 open hours.
    const groups = [group("g1", [["math", 4, "t1"]]), group("g2", [["math", 4]])];
    expect(keys(input([teacher("t1", ["math"], 6)], groups))).toEqual(["subject-short:math"]);
  });

  it("US-008-S11: warns about invalid curriculum data", () => {
    const g = group("g1", [["deleted-subject", 2], ["math", 2, "deleted-teacher"], ["art", 2, "t1"]]);
    const teachers = [teacher("t1", ["math"], 20)];
    const issues = checkFeasibility(input(teachers, [g]));
    expect(issues.filter((i) => i.severity === "warning").map((i) => i.key)).toEqual([
      "missing-subject:g1:g1_0",
      "missing-fixed:g1:g1_1",
      "fixed-unqualified:g1:g1_2",
    ]);
  });

  describe("part-time teachers", () => {
    const partTime = (weeklyHours: number, availability: Teacher["availability"]) =>
      teacher("pt", ["math"], weeklyHours, { employment: "part-time", availability });

    it("US-008-S12: warns when availability is shorter than the contract", () => {
      const t = partTime(6, { days: [0], start: "08:00", end: "12:00" }); // 4 periods
      const issues = checkFeasibility(input([t, teacher("t1", ["math"], 20)], [group("g1", [["math", 10]])]));
      expect(issues).toEqual([expect.objectContaining({ key: "pt-avail-short:pt", severity: "warning" })]);
      expect(issues[0].message).toContain("only available for 4 periods");
    });

    it("US-008-S13: warns when availability covers no full period", () => {
      const t = partTime(4, { days: ALL_DAYS, start: "08:30", end: "09:15" });
      expect(keys(input([t, teacher("t1", ["math"], 20)], [group("g1", [["math", 4]])]))).toEqual(["pt-no-avail:pt"]);
    });

    it("US-008-S14: warns when the curriculum has fewer hours of their subjects than the contract", () => {
      const t = partTime(6, { days: ALL_DAYS, start: "08:00", end: "12:00" });
      expect(keys(input([t], [group("g1", [["math", 4]])]))).toEqual(["pt-demand-short:pt"]);
      expect(keys(input([t], [group("g1", [["art", 0]])]))).toEqual(["pt-demand-short:pt"]);
    });
  });

  it("US-008-S15: lists errors before warnings", () => {
    const t = teacher("pt", ["math"], 4, { employment: "part-time", availability: { days: [0], start: "08:00", end: "09:00" } });
    const issues = checkFeasibility(input([t], [group("g1", [["math", 2]]), group("g2", [["art", 2]])]));
    const severities = issues.map((i) => i.severity);
    expect(severities).toEqual([...severities].sort()); // "error" < "warning"
    expect(severities[0]).toBe("error");
  });
});

describe("maxAssignableHours", () => {
  it("routes hours through shared teachers optimally", () => {
    // Greedy "math first to t1" would cover only 6; the optimum sends math to t2.
    const teachers = [teacher("t1", ["math", "art"], 4), teacher("t2", ["math"], 4)];
    const demand = new Map([["math", 4], ["art", 4]]);
    expect(maxAssignableHours(demand, teachers, new Map([["t1", 4], ["t2", 4]]))).toBe(8);
  });
});

describe("issueHref", () => {
  it("US-008-S16: links to the item's edit form, or to the page", () => {
    expect(issueHref({ page: "teachers", id: "t 1" })).toBe("/teachers?edit=t%201");
    expect(issueHref({ page: "settings" })).toBe("/settings");
  });
});

describe("outdatedReasons", () => {
  const demo = demoData();
  const current = { subjects: demo.subjects, teachers: demo.teachers, groups: demo.groups, time: demo.settings.time };
  const schedule: Schedule = {
    id: "s1",
    name: "Option 1",
    createdAt: 0,
    updatedAt: 0,
    seed: 1,
    time: structuredClone(demo.settings.time),
    lessons: [],
    sourceHash: sourceHashOf(demo.subjects, demo.teachers, demo.groups),
    settingsHash: settingsHashOf(demo.settings.time),
    warnings: [],
  };

  it("US-009-S01: is up to date right after generation", () => {
    expect(outdatedReasons(schedule, current)).toEqual({ data: false, settings: false });
  });

  it("US-009-S03: detects school day changes, including recesses", () => {
    expect(outdatedReasons(schedule, { ...current, time: { ...current.time, periodsPerDay: 6 } }).settings).toBe(true);
    expect(outdatedReasons(schedule, { ...current, time: { ...current.time, recesses: [] } }).settings).toBe(true);
  });

  it("US-009-S04: ignores breaks moved on the grid, which only change the schedule's own copy", () => {
    const moved = { ...schedule, time: { ...schedule.time, recesses: [] } };
    expect(outdatedReasons(moved, current).settings).toBe(false);
  });

  it("US-009-S05: falls back to comparing period settings for schedules without a settings hash", () => {
    const old = { ...schedule, settingsHash: undefined };
    expect(outdatedReasons(old, current).settings).toBe(false);
    expect(outdatedReasons(old, { ...current, time: { ...current.time, startTime: "08:00" } }).settings).toBe(true);
  });

  it("US-009-S02: still detects data changes", () => {
    expect(outdatedReasons(schedule, { ...current, teachers: current.teachers.slice(1) }).data).toBe(true);
  });
});
