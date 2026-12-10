import { describe, expect, test } from "vitest";
import type { z } from "zod";
import type { Group, Subject, Teacher, TimeConfig } from "./types";
import {
  csvSubjectRow,
  groupSchema,
  recessSchema,
  subjectSchema,
  teacherSchema,
  timeConfigSchema,
  toFieldErrors,
} from "./validation";

/** 5 days x 4 periods of 60 min from 08:00, no breaks: 20 periods per week. */
const TIME: TimeConfig = { days: [0, 1, 2, 3, 4], startTime: "08:00", periodsPerDay: 4, periodMinutes: 60, passingMinutes: 0, recesses: [] };

/** Every error message, keyed by field ("_form" for the whole form); empty when valid. */
function errorsOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  return result.success ? {} : toFieldErrors(result.error);
}

const math: Subject = { id: "math", name: "Math", code: "MAT", color: "#112233" };
const art: Subject = { id: "art", name: "Art", code: "ART", color: "#445566" };

describe("subjects", () => {
  const subject = (extra: Partial<Subject> = {}) => ({ name: "Biology", code: "BIO", color: "#00aa00", ...extra });

  test("US-001-S01: a subject name must have 2 to 60 characters", () => {
    expect(errorsOf(subjectSchema([]), subject({ name: "A" })).name).toBe("Name must have at least 2 characters");
    expect(errorsOf(subjectSchema([]), subject({ name: "x".repeat(61) })).name).toBe("Name must be 60 characters or fewer");
    expect(errorsOf(subjectSchema([]), subject())).toEqual({});
  });

  test("US-001-S02: two subjects can't have the same name", () => {
    expect(errorsOf(subjectSchema([math]), subject({ name: "math" })).name).toBe("A subject with this name already exists");
  });

  test("US-001-S03: editing a subject keeps its own name and code", () => {
    expect(errorsOf(subjectSchema([math], "math"), subject({ name: "Math", code: "MAT" }))).toEqual({});
  });

  test("US-001-S04: a code has up to 6 letters and numbers", () => {
    expect(errorsOf(subjectSchema([]), subject({ code: "MATHEMA" })).code).toBe("Code must be 6 characters or fewer");
    expect(errorsOf(subjectSchema([]), subject({ code: "M-1" })).code).toBe("Use letters and numbers only");
    expect(errorsOf(subjectSchema([]), subject({ code: "" }))).toEqual({});
  });

  test("US-001-S05: two subjects can't share a code", () => {
    expect(errorsOf(subjectSchema([math]), subject({ code: "mat" })).code).toBe("Another subject uses this code");
  });

  test("US-001-S06: a subject needs a valid color", () => {
    expect(errorsOf(subjectSchema([]), subject({ color: "red" })).color).toBe("Pick a valid color (#RRGGBB)");
  });
});

describe("CSV subject rows", () => {
  test("US-002-S01: a row with only a name is valid", () => {
    expect(errorsOf(csvSubjectRow, { name: "Biology", code: "" })).toEqual({});
  });

  test("US-002-S02: invalid rows are rejected with the reason", () => {
    expect(errorsOf(csvSubjectRow, { name: "B", code: "" }).name).toBe("name too short");
    expect(errorsOf(csvSubjectRow, { name: "Biology", code: "B-1" }).code).toBe("code must be alphanumeric");
    expect(errorsOf(csvSubjectRow, { name: "Biology", code: "", color: "blue" }).color).toBe("invalid color");
  });
});

describe("teachers", () => {
  const ana: Teacher = {
    id: "ana",
    name: "Ana López",
    email: "",
    subjectIds: ["math"],
    employment: "full-time",
    weeklyHours: 10,
    availability: { days: [0, 1, 2, 3, 4], start: "08:00", end: "12:00" },
  };
  const teacher = (extra: Partial<Teacher> = {}) => {
    const { id: _id, ...rest } = { ...ana, name: "Carlos Ruiz", ...extra };
    return rest;
  };
  const partTime = (availability: Partial<Teacher["availability"]>, extra: Partial<Teacher> = {}) =>
    teacher({ employment: "part-time", availability: { ...ana.availability, ...availability }, ...extra });
  const check = (input: unknown, existing: Teacher[] = []) => errorsOf(teacherSchema(existing, [math, art], TIME), input);

  test("US-003-S01: a teacher name must have 2 to 80 characters and be unique", () => {
    expect(check(teacher({ name: "A" })).name).toBe("Name must have at least 2 characters");
    expect(check(teacher({ name: "ana lópez" }), [ana]).name).toBe("A teacher with this name already exists");
    expect(check(teacher(), [ana])).toEqual({});
  });

  test("US-003-S02: email is optional but must be valid", () => {
    expect(check(teacher({ email: "" }))).toEqual({});
    expect(check(teacher({ email: "ana@" })).email).toBe("Enter a valid email address");
  });

  test("US-003-S03: a teacher teaches at least one subject", () => {
    expect(check(teacher({ subjectIds: [] })).subjectIds).toBe("Select at least one subject");
  });

  test("US-003-S04: weekly periods are between 1 and the periods in the week", () => {
    expect(check(teacher({ weeklyHours: 0 })).weeklyHours).toBe("At least 1 hour");
    expect(check(teacher({ weeklyHours: 21 })).weeklyHours).toBe("The school week only has 20 periods");
    expect(check(teacher({ weeklyHours: 20 }))).toEqual({});
  });

  test("US-003-S05: a part-time teacher works at least one day", () => {
    expect(check(partTime({ days: [] }))["availability.days"]).toBe("Select at least one working day");
  });

  test("US-003-S06: a part-time teacher's window ends after it starts", () => {
    expect(check(partTime({ start: "10:00", end: "09:00" }))["availability.end"]).toBe("End must be after start");
  });

  test("US-003-S07: a part-time teacher's window holds at least one full period", () => {
    expect(check(partTime({ start: "08:30", end: "09:15" }))["availability.end"]).toBe(
      "This window does not contain any full class period",
    );
  });

  test("US-003-S08: a part-time teacher's window covers the contract", () => {
    const input = partTime({ days: [0, 1], start: "08:00", end: "10:00" }, { weeklyHours: 10 });
    expect(check(input).weeklyHours).toBe("Availability only covers 4 periods/week (2/day × 2 days)");
    expect(check({ ...input, weeklyHours: 4 })).toEqual({});
  });
});

describe("groups", () => {
  const ana: Teacher = {
    id: "ana",
    name: "Ana",
    email: "",
    subjectIds: ["math"],
    employment: "full-time",
    weeklyHours: 20,
    availability: { days: [0, 1, 2, 3, 4], start: "08:00", end: "12:00" },
  };
  const existing: Group = { id: "g1", grade: "1st", name: "A", curriculum: [] };
  const item = (subjectId: string, hoursPerWeek: number, teacherId: string | null = null) => ({
    id: `${subjectId}-${hoursPerWeek}`,
    subjectId,
    hoursPerWeek,
    teacherId,
  });
  const check = (input: unknown) => errorsOf(groupSchema([existing], [math, art], [ana], TIME), input);

  test("US-004-S01: the same grade and group name can't be used twice", () => {
    expect(check({ grade: "1st", name: "a", curriculum: [item("math", 5)] }).name).toBe('Group "1st a" already exists');
    expect(check({ grade: "1st", name: "B", curriculum: [item("math", 5)] })).toEqual({});
  });

  test("US-004-S02: a curriculum has at least one subject, each listed once", () => {
    expect(check({ grade: "2nd", name: "A", curriculum: [] }).curriculum).toBe("Add at least one subject");
    expect(check({ grade: "2nd", name: "A", curriculum: [item("math", 2), item("math", 3)] })["curriculum.1.subjectId"]).toBe(
      "Subject listed twice",
    );
  });

  test("US-004-S03: a group's periods fit in the week", () => {
    expect(check({ grade: "2nd", name: "A", curriculum: [item("math", 12), item("art", 10)] }).curriculum).toBe(
      "Total is 22 h/week but the week only has 20 periods",
    );
    expect(check({ grade: "2nd", name: "A", curriculum: [item("math", 0)] })["curriculum.0.hoursPerWeek"]).toBe("Min 1");
  });

  test("US-004-S04: a fixed teacher must teach the subject", () => {
    expect(check({ grade: "2nd", name: "A", curriculum: [item("art", 2, "ana")] })["curriculum.0.teacherId"]).toBe(
      "Ana doesn't teach this subject",
    );
    expect(check({ grade: "2nd", name: "A", curriculum: [item("math", 2, "ana")] })).toEqual({});
  });
});

describe("school day", () => {
  const { recesses: _recesses, ...day } = TIME;

  test("US-005-S01: at least one school day is selected", () => {
    expect(errorsOf(timeConfigSchema, { ...day, days: [] }).days).toBe("Select at least one school day");
  });

  test("US-005-S02: period count and lengths stay in range", () => {
    expect(errorsOf(timeConfigSchema, { ...day, periodsPerDay: 15 }).periodsPerDay).toBe("At most 14");
    expect(errorsOf(timeConfigSchema, { ...day, periodMinutes: 10 }).periodMinutes).toBe("At least 15 min");
    expect(errorsOf(timeConfigSchema, { ...day, passingMinutes: 31 }).passingMinutes).toBe("At most 30 min");
    expect(errorsOf(timeConfigSchema, day)).toEqual({});
  });

  test("US-005-S03: the school day can't run past midnight", () => {
    expect(errorsOf(timeConfigSchema, { ...day, startTime: "20:00", periodsPerDay: 6 }).periodsPerDay).toBe(
      "The school day would run past midnight",
    );
  });

  test("US-005-S04: a recess happens after a period and before the last one", () => {
    expect(errorsOf(recessSchema(6), { label: "Lunch", afterPeriod: 6, durationMinutes: 30 }).afterPeriod).toBe(
      "Must be before the last period (6)",
    );
    const errors = errorsOf(recessSchema(6), { label: "", afterPeriod: 3, durationMinutes: 3 });
    expect(errors.label).toBe("Label is required");
    expect(errors.durationMinutes).toBe("At least 5 min");
    expect(errorsOf(recessSchema(6), { label: "Lunch", afterPeriod: 3, durationMinutes: 30 })).toEqual({});
  });
});
