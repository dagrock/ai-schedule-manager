import { describe, expect, test } from "vitest";
import { computeConflicts, isPlaced } from "@/lib/conflicts";
import { DEFAULT_TIME } from "@/lib/defaults";
import type { Group, Lesson, Schedule, Subject, Teacher } from "@/lib/types";

// DEFAULT_TIME: Mon–Fri, 7 periods. P0 07:30–08:20, P1 08:25–09:15, P2 09:20–10:10, recess, P3 10:40–11:30 ...
const MON = 0;
const TUE = 1;

const subjects: Subject[] = [
  { id: "math", name: "Mathematics", code: "MAT", color: "#000" },
  { id: "art", name: "Art", code: "ART", color: "#000" },
];

const teachers: Teacher[] = [
  {
    id: "ft",
    name: "Full Timer",
    email: "ft@school.edu",
    subjectIds: ["math"],
    employment: "full-time",
    weeklyHours: 25,
    availability: { days: [MON], start: "07:30", end: "08:20" }, // ignored for full-time
  },
  {
    id: "pt",
    name: "Part Timer",
    email: "pt@school.edu",
    subjectIds: ["art"],
    employment: "part-time",
    weeklyHours: 4,
    availability: { days: [MON], start: "07:30", end: "09:15" }, // Monday P0 and P1 only
  },
];

const groups: Group[] = [
  { id: "g1", grade: "1st", name: "A", curriculum: [] },
  { id: "g2", grade: "1st", name: "B", curriculum: [] },
];

const ctx = { subjects, teachers, groups };

let nextId = 0;
function lesson(partial: Partial<Lesson> & Pick<Lesson, "groupId" | "subjectId" | "teacherId">): Lesson {
  return { id: `l${nextId++}`, day: MON, period: 0, ...partial };
}

function scheduleOf(lessons: Lesson[]): Schedule {
  return {
    id: "s",
    name: "Test",
    createdAt: 0,
    updatedAt: 0,
    seed: 1,
    time: DEFAULT_TIME,
    lessons,
    sourceHash: "",
    warnings: [],
  };
}

const kinds = (lessons: Lesson[]) => computeConflicts(scheduleOf(lessons), ctx).conflicts.map((c) => c.kind);

describe("computeConflicts", () => {
  test("a valid schedule has no conflicts", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", teacherId: "ft", day: MON, period: 0 }),
      lesson({ groupId: "g2", subjectId: "math", teacherId: "ft", day: MON, period: 1 }),
      lesson({ groupId: "g2", subjectId: "art", teacherId: "pt", day: MON, period: 0 }),
      lesson({ groupId: "g1", subjectId: "art", teacherId: "pt", day: MON, period: 1 }),
      // Full-time teachers ignore their availability field.
      lesson({ groupId: "g1", subjectId: "math", teacherId: "ft", day: TUE, period: 6 }),
    ];
    const report = computeConflicts(scheduleOf(lessons), ctx);
    expect(report.conflicts).toEqual([]);
    expect(report.byLesson.size).toBe(0);
  });

  test("group-overlap: one group has two lessons in the same slot", () => {
    const a = lesson({ groupId: "g1", subjectId: "math", teacherId: "ft", day: MON, period: 0 });
    const b = lesson({ groupId: "g1", subjectId: "art", teacherId: "pt", day: MON, period: 0 });
    const { conflicts } = computeConflicts(scheduleOf([a, b]), ctx);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: "group-overlap", lessonIds: [a.id, b.id] });
    expect(conflicts[0].message).toBe("1st A has 2 classes at Mon P1");
  });

  test("teacher-overlap: one teacher has two lessons in the same slot", () => {
    const a = lesson({ groupId: "g1", subjectId: "math", teacherId: "ft", day: TUE, period: 3 });
    const b = lesson({ groupId: "g2", subjectId: "math", teacherId: "ft", day: TUE, period: 3 });
    const { conflicts } = computeConflicts(scheduleOf([a, b]), ctx);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ kind: "teacher-overlap", lessonIds: [a.id, b.id] });
    expect(conflicts[0].message).toBe("Full Timer is double-booked at Tue P4");
  });

  test("two lessons without a teacher in the same slot are not a teacher overlap", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: TUE, period: 2 }),
      lesson({ groupId: "g2", subjectId: "math", teacherId: null, day: TUE, period: 2 }),
    ];
    expect(kinds(lessons)).toEqual(["missing-teacher", "missing-teacher"]);
  });

  test("teacher-unavailable: part-time teacher on a day they do not work", () => {
    const l = lesson({ groupId: "g1", subjectId: "art", teacherId: "pt", day: TUE, period: 0 });
    const { conflicts } = computeConflicts(scheduleOf([l]), ctx);
    expect(conflicts).toEqual([
      { kind: "teacher-unavailable", message: "Part Timer is not available at Tue P1", lessonIds: [l.id] },
    ]);
  });

  test("teacher-unavailable: part-time teacher outside their hours on a working day", () => {
    // P2 is 09:20–10:10, after the 09:15 end of availability.
    expect(kinds([lesson({ groupId: "g1", subjectId: "art", teacherId: "pt", day: MON, period: 2 })])).toEqual([
      "teacher-unavailable",
    ]);
  });

  test("teacher-unqualified: teacher does not teach the subject", () => {
    const l = lesson({ groupId: "g1", subjectId: "art", teacherId: "ft" });
    const { conflicts } = computeConflicts(scheduleOf([l]), ctx);
    expect(conflicts).toEqual([
      { kind: "teacher-unqualified", message: "Full Timer does not teach Art", lessonIds: [l.id] },
    ]);
  });

  test("missing-teacher: lesson has no teacher", () => {
    const l = lesson({ groupId: "g1", subjectId: "math", teacherId: null });
    const { conflicts } = computeConflicts(scheduleOf([l]), ctx);
    expect(conflicts).toEqual([
      { kind: "missing-teacher", message: "Mathematics at Mon P1 has no teacher", lessonIds: [l.id] },
    ]);
  });

  test("missing-teacher: lesson's teacher was deleted", () => {
    const l = lesson({ groupId: "g1", subjectId: "math", teacherId: "gone" });
    const { conflicts } = computeConflicts(scheduleOf([l]), ctx);
    expect(conflicts).toEqual([
      { kind: "missing-teacher", message: "Mathematics at Mon P1: teacher was deleted", lessonIds: [l.id] },
    ]);
  });

  test("one lesson can have several conflicts at once", () => {
    // Part-time art teacher teaching math on Tuesday: unavailable and unqualified.
    expect(kinds([lesson({ groupId: "g1", subjectId: "math", teacherId: "pt", day: TUE, period: 0 })])).toEqual([
      "teacher-unavailable",
      "teacher-unqualified",
    ]);
  });

  test("unplaced lessons and lessons outside the grid are ignored", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: null, period: null }),
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: 5, period: 0 }), // Saturday not in days
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: MON, period: 7 }), // only 7 periods (0–6)
    ];
    expect(kinds(lessons)).toEqual([]);
  });

  test("byLesson collects every message for each lesson", () => {
    const a = lesson({ groupId: "g1", subjectId: "art", teacherId: "ft", day: MON, period: 0 });
    const b = lesson({ groupId: "g1", subjectId: "math", teacherId: "ft", day: MON, period: 0 });
    const { conflicts, byLesson } = computeConflicts(scheduleOf([a, b]), ctx);
    expect(conflicts.map((c) => c.kind)).toEqual(["group-overlap", "teacher-overlap", "teacher-unqualified"]);
    expect(byLesson.get(a.id)).toEqual([
      "1st A has 2 classes at Mon P1",
      "Full Timer is double-booked at Mon P1",
      "Full Timer does not teach Art",
    ]);
    expect(byLesson.get(b.id)).toEqual(["1st A has 2 classes at Mon P1", "Full Timer is double-booked at Mon P1"]);
  });
});

describe("isPlaced", () => {
  const s = scheduleOf([]);
  test.each([
    { day: MON, period: 0, expected: true },
    { day: TUE, period: 6, expected: true },
    { day: null, period: 0, expected: false },
    { day: MON, period: null, expected: false },
    { day: 5, period: 0, expected: false }, // Saturday is not a school day
    { day: MON, period: 7, expected: false }, // only 7 periods (0–6)
    { day: MON, period: -1, expected: false },
  ])("day $day, period $period -> $expected", ({ day, period, expected }) => {
    expect(isPlaced(lesson({ groupId: "g1", subjectId: "math", teacherId: null, day, period }), s)).toBe(expected);
  });
});
