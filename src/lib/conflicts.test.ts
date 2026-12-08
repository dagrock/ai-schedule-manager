import { describe, expect, test } from "vitest";
import { computeConflicts, isPlaced } from "@/lib/conflicts";
import type { ConflictKind, Group, Lesson, Schedule, Subject, Teacher, TimeConfig } from "@/lib/types";

// A tiny school: Monday and Tuesday, three 60-minute periods from 08:00 (P1 08:00-09:00).
const time: TimeConfig = {
  days: [0, 1],
  startTime: "08:00",
  periodsPerDay: 3,
  periodMinutes: 60,
  passingMinutes: 0,
  recesses: [],
};

const subjects: Subject[] = [
  { id: "math", name: "Math", code: "MAT", color: "#000000" },
  { id: "art", name: "Art", code: "ART", color: "#ffffff" },
];

const fullTimer: Teacher = {
  id: "ana",
  name: "Ana",
  email: "ana@school.edu",
  subjectIds: ["math"],
  employment: "full-time",
  weeklyHours: 25,
  availability: { days: [], start: "00:00", end: "00:00" }, // ignored for full-time
};

/** Part-time art teacher who can only teach Monday P1. */
const partTimer: Teacher = {
  id: "vale",
  name: "Valeria",
  email: "vale@school.edu",
  subjectIds: ["art"],
  employment: "part-time",
  weeklyHours: 1,
  availability: { days: [0], start: "08:00", end: "09:00" },
};

const groups: Group[] = [
  { id: "g1", grade: "1st", name: "A", curriculum: [] },
  { id: "g2", grade: "1st", name: "B", curriculum: [] },
];

const ctx = { subjects, teachers: [fullTimer, partTimer], groups };

let nextId = 0;
function lesson(fields: Partial<Lesson> & Pick<Lesson, "groupId" | "subjectId">): Lesson {
  return { id: `l${nextId++}`, teacherId: null, day: 0, period: 0, ...fields };
}

function schedule(lessons: Lesson[]): Schedule {
  return { id: "s", name: "Test", createdAt: 0, updatedAt: 0, seed: 1, time, lessons, sourceHash: "", warnings: [] };
}

function kinds(lessons: Lesson[]): ConflictKind[] {
  return computeConflicts(schedule(lessons), ctx).conflicts.map((c) => c.kind);
}

describe("computeConflicts", () => {
  test("a valid schedule has no conflicts", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 0, period: 1 }),
      lesson({ groupId: "g2", subjectId: "math", teacherId: "ana", day: 0, period: 2 }),
      lesson({ groupId: "g1", subjectId: "art", teacherId: "vale", day: 0, period: 0 }),
    ];
    expect(kinds(lessons)).toEqual([]);
  });

  test("group-overlap: one group has two classes in the same slot", () => {
    const a = lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 1, period: 2 });
    const b = lesson({ groupId: "g1", subjectId: "art", teacherId: "vale", day: 0, period: 0 });
    const c = lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 0, period: 0 });
    // b and c clash on Monday P1; the teachers differ, so only the group overlaps.
    const { conflicts } = computeConflicts(schedule([a, b, c]), ctx);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].kind).toBe("group-overlap");
    expect(conflicts[0].lessonIds.sort()).toEqual([b.id, c.id].sort());
    expect(conflicts[0].message).toBe("1st A has 2 classes at Mon P1");
  });

  test("teacher-overlap: one teacher teaches two groups in the same slot", () => {
    const a = lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 1, period: 1 });
    const b = lesson({ groupId: "g2", subjectId: "math", teacherId: "ana", day: 1, period: 1 });
    const { conflicts } = computeConflicts(schedule([a, b]), ctx);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].kind).toBe("teacher-overlap");
    expect(conflicts[0].lessonIds.sort()).toEqual([a.id, b.id].sort());
    expect(conflicts[0].message).toBe("Ana is double-booked at Tue P2");
  });

  test("two lessons without a teacher in the same slot are not a teacher overlap", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", day: 0, period: 1 }),
      lesson({ groupId: "g2", subjectId: "math", day: 0, period: 1 }),
    ];
    expect(kinds(lessons)).toEqual(["missing-teacher", "missing-teacher"]);
  });

  test("teacher-unavailable: a part-time teacher placed outside their days", () => {
    const l = lesson({ groupId: "g1", subjectId: "art", teacherId: "vale", day: 1, period: 0 });
    const { conflicts } = computeConflicts(schedule([l]), ctx);
    expect(conflicts.map((c) => c.kind)).toEqual(["teacher-unavailable"]);
    expect(conflicts[0].lessonIds).toEqual([l.id]);
    expect(conflicts[0].message).toBe("Valeria is not available at Tue P1");
  });

  test("teacher-unavailable: a part-time teacher placed outside their hours", () => {
    // Monday P2 is 09:00-10:00, after Valeria's window ends.
    expect(kinds([lesson({ groupId: "g1", subjectId: "art", teacherId: "vale", day: 0, period: 1 })])).toEqual([
      "teacher-unavailable",
    ]);
  });

  test("full-time teachers are always available", () => {
    expect(kinds([lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 1, period: 2 })])).toEqual([]);
  });

  test("teacher-unqualified: the teacher does not teach the subject", () => {
    const l = lesson({ groupId: "g1", subjectId: "art", teacherId: "ana", day: 0, period: 0 });
    const { conflicts } = computeConflicts(schedule([l]), ctx);
    expect(conflicts.map((c) => c.kind)).toEqual(["teacher-unqualified"]);
    expect(conflicts[0].message).toBe("Ana does not teach Art");
  });

  test("an unavailable and unqualified teacher gets both conflicts", () => {
    expect(kinds([lesson({ groupId: "g1", subjectId: "math", teacherId: "vale", day: 1, period: 2 })])).toEqual([
      "teacher-unavailable",
      "teacher-unqualified",
    ]);
  });

  test("missing-teacher: a placed lesson with no teacher", () => {
    const l = lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: 0, period: 2 });
    const { conflicts } = computeConflicts(schedule([l]), ctx);
    expect(conflicts.map((c) => c.kind)).toEqual(["missing-teacher"]);
    expect(conflicts[0].message).toBe("Math at Mon P3 has no teacher");
  });

  test("missing-teacher: the lesson's teacher was deleted", () => {
    const l = lesson({ groupId: "g1", subjectId: "math", teacherId: "gone", day: 0, period: 2 });
    const { conflicts } = computeConflicts(schedule([l]), ctx);
    expect(conflicts.map((c) => c.kind)).toEqual(["missing-teacher"]);
    expect(conflicts[0].message).toBe("Math at Mon P3: teacher was deleted");
  });

  test("unplaced lessons never cause conflicts", () => {
    const lessons = [
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: null, period: null }),
      lesson({ groupId: "g1", subjectId: "math", teacherId: null, day: null, period: null }),
      lesson({ groupId: "g1", subjectId: "art", teacherId: "ana", day: 4, period: 0 }), // Friday is not a school day
      lesson({ groupId: "g1", subjectId: "art", teacherId: "ana", day: 0, period: 3 }), // only 3 periods
    ];
    expect(kinds(lessons)).toEqual([]);
  });

  test("byLesson lists every message for each lesson", () => {
    const a = lesson({ groupId: "g1", subjectId: "art", teacherId: "vale", day: 1, period: 0 });
    const b = lesson({ groupId: "g1", subjectId: "math", teacherId: "ana", day: 1, period: 0 });
    const { byLesson } = computeConflicts(schedule([a, b]), ctx);
    expect(byLesson.get(a.id)).toEqual(["1st A has 2 classes at Tue P1", "Valeria is not available at Tue P1"]);
    expect(byLesson.get(b.id)).toEqual(["1st A has 2 classes at Tue P1"]);
  });
});

describe("isPlaced", () => {
  const s = schedule([]);
  test.each([
    { day: 0, period: 0, expected: true },
    { day: 1, period: 2, expected: true },
    { day: null, period: 0, expected: false },
    { day: 0, period: null, expected: false },
    { day: 4, period: 0, expected: false },
    { day: 0, period: 3, expected: false },
    { day: 0, period: -1, expected: false },
  ])("day $day, period $period -> $expected", ({ day, period, expected }) => {
    expect(isPlaced(lesson({ groupId: "g1", subjectId: "math", day, period }), s)).toBe(expected);
  });
});
