import { describe, expect, test } from "vitest";
import { assignTeachers, type AssignedItem } from "@/lib/teacher-assignment";
import type { Group, Teacher } from "@/lib/types";
import { mulberry32 } from "@/lib/utils";

const ALL_DAYS = { days: [0, 1, 2, 3, 4], start: "07:30", end: "14:20" };
const teacher = (id: string, subjectIds: string[], weeklyHours: number, employment: Teacher["employment"] = "full-time"): Teacher => ({
  id,
  name: id,
  email: `${id}@school.edu`,
  subjectIds,
  employment,
  weeklyHours,
  availability: ALL_DAYS,
});
const group = (id: string, items: [subjectId: string, hours: number, teacherId?: string][]): Group => ({
  id,
  grade: "G",
  name: id,
  curriculum: items.map(([subjectId, hoursPerWeek, teacherId]) => ({ id: `${id}_${subjectId}`, subjectId, hoursPerWeek, teacherId: teacherId ?? null })),
});

function assign(teachers: Teacher[], groups: Group[], available = 35) {
  return assignTeachers({
    teachers,
    groups,
    subjectName: new Map([
      ["math", "Math"],
      ["music", "Music"],
    ]),
    availablePeriods: new Map(teachers.map((t) => [t.id, available])),
    rand: mulberry32(1),
  });
}
const chunksOf = (items: AssignedItem[], groupId: string) =>
  Object.fromEntries(items.find((i) => i.group.id === groupId)!.chunks.map((c) => [c.teacherId ?? "none", c.hours]));

describe("assignTeachers", () => {
  test("US-007-S07: gives a whole item to one teacher when someone has room", () => {
    const { items } = assign([teacher("ana", ["math"], 10), teacher("bob", ["math"], 10)], [group("a", [["math", 6]])]);
    expect(Object.keys(chunksOf(items, "a"))).toHaveLength(1);
  });

  test("US-007-S08: splits an item when no single teacher has room, using as few teachers as possible", () => {
    const { items, load } = assign(
      [teacher("ana", ["math"], 4), teacher("bob", ["math"], 3), teacher("cy", ["math"], 1)],
      [group("a", [["math", 7]])],
    );
    expect(chunksOf(items, "a")).toEqual({ ana: 4, bob: 3 });
    expect(load.get("cy")).toBe(0);
  });

  test("US-007-S02: never goes over weeklyHours and reports the missing hours", () => {
    const { items, load, warnings } = assign([teacher("ana", ["math"], 5)], [group("a", [["math", 4]]), group("b", [["math", 4]])]);
    expect(load.get("ana")).toBe(5);
    const missing = items.flatMap((i) => i.chunks).filter((c) => c.teacherId === null);
    expect(missing.reduce((s, c) => s + c.hours, 0)).toBe(3);
    expect(warnings).toEqual([expect.stringMatching(/^Math: 3 h have no teacher in .*All qualified teachers are full: ana \(5\/5 h\)\.$/)]);
  });

  test("US-007-S09: caps a fixed teacher at their hours and leaves the rest without a teacher", () => {
    const { items, load, warnings } = assign([teacher("ana", ["math"], 4), teacher("bob", ["math"], 20)], [group("a", [["math", 6, "ana"]])]);
    expect(chunksOf(items, "a")).toEqual({ ana: 4, none: 2 });
    expect(load.get("bob")).toBe(0);
    expect(warnings[0]).toContain("ana is set as its teacher but is full");
  });

  test("US-007-S05: tops up a part-time teacher to their exact contract by splitting a full-time teacher's item", () => {
    // Music comes in 5 h blocks; a 6 h contract can only be met by taking 1 h of another group.
    const { items, load, warnings } = assign(
      [teacher("pt", ["music"], 6, "part-time"), teacher("ft", ["music"], 25)],
      [group("a", [["music", 5]]), group("b", [["music", 5]]), group("c", [["music", 5]])],
    );
    expect(load.get("pt")).toBe(6);
    expect(load.get("ft")).toBe(9);
    expect(items.filter((i) => i.chunks.length > 1)).toHaveLength(1);
    expect(warnings).toEqual([]);
  });

  test("US-007-S06: warns when a part-time contract can't be met", () => {
    const { load, warnings } = assign([teacher("pt", ["music"], 6, "part-time")], [group("a", [["music", 2]])]);
    expect(load.get("pt")).toBe(2);
    expect(warnings).toEqual([expect.stringContaining("pt (part-time) has 2 of 6 contracted hours (4 h short)")]);
  });

  test("US-007-S10: counts availability as part of the cap", () => {
    const { load, warnings } = assign([teacher("pt", ["math"], 6, "part-time")], [group("a", [["math", 6]])], 4);
    expect(load.get("pt")).toBe(4);
    expect(warnings).toContainEqual(expect.stringContaining("availability only covers 4 periods"));
  });
});
