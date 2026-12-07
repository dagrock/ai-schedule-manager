import { z } from "zod";
import { TIME_RE, toMinutes, periodTimes } from "./time";
import type { Group, Subject, Teacher, TimeConfig } from "./types";

export type FieldErrors = Record<string, string>;

/** Flattens zod issues into { "path.to.field": "message" } (first message wins). */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const norm = (s: string) => s.trim().toLowerCase();

// ---------------- Subjects ----------------
export function subjectSchema(existing: Subject[], editingId?: string) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, "Name must have at least 2 characters")
      .max(60, "Name must be 60 characters or fewer")
      .refine(
        (v) => !existing.some((s) => s.id !== editingId && norm(s.name) === norm(v)),
        "A subject with this name already exists",
      ),
    code: z
      .string()
      .trim()
      .max(6, "Code must be 6 characters or fewer")
      .regex(/^[A-Za-z0-9]*$/, "Use letters and numbers only")
      .refine(
        (v) => !v || !existing.some((s) => s.id !== editingId && norm(s.code) === norm(v)),
        "Another subject uses this code",
      ),
    color: z.string().regex(HEX_RE, "Pick a valid color (#RRGGBB)"),
  });
}
export type SubjectInput = z.infer<ReturnType<typeof subjectSchema>>;

// ---------------- Teachers ----------------
export function teacherSchema(existing: Teacher[], subjects: Subject[], time: TimeConfig, editingId?: string) {
  const slots = time.days.length * time.periodsPerDay;
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(2, "Name must have at least 2 characters")
        .max(80, "Name must be 80 characters or fewer")
        .refine(
          (v) => !existing.some((t) => t.id !== editingId && norm(t.name) === norm(v)),
          "A teacher with this name already exists",
        ),
      email: z.union([z.literal(""), z.string().trim().email("Enter a valid email address")]),
      subjectIds: z
        .array(z.string())
        .min(1, "Select at least one subject")
        .refine((ids) => ids.every((id) => subjects.some((s) => s.id === id)), "Unknown subject selected"),
      employment: z.enum(["full-time", "part-time"]),
      weeklyHours: z
        .number({ error: "Enter a number" })
        .int("Use whole hours")
        .min(1, "At least 1 hour")
        .max(slots, `The school week only has ${slots} periods`),
      availability: z.object({
        days: z.array(z.number().int().min(0).max(6)),
        start: z.string().regex(TIME_RE, "Use HH:MM"),
        end: z.string().regex(TIME_RE, "Use HH:MM"),
      }),
    })
    .superRefine((v, ctx) => {
      if (v.employment !== "part-time") return;
      const a = v.availability;
      if (a.days.length === 0)
        ctx.addIssue({ code: "custom", path: ["availability", "days"], message: "Select at least one working day" });
      if (TIME_RE.test(a.start) && TIME_RE.test(a.end)) {
        if (toMinutes(a.end) <= toMinutes(a.start)) {
          ctx.addIssue({ code: "custom", path: ["availability", "end"], message: "End must be after start" });
          return;
        }
        const times = periodTimes(time);
        const perDay = times.filter((p) => p.start >= toMinutes(a.start) && p.end <= toMinutes(a.end)).length;
        const days = a.days.filter((d) => time.days.includes(d)).length;
        const capacity = perDay * days;
        if (perDay === 0)
          ctx.addIssue({
            code: "custom",
            path: ["availability", "end"],
            message: "This window does not contain any full class period",
          });
        else if (capacity < v.weeklyHours)
          ctx.addIssue({
            code: "custom",
            path: ["weeklyHours"],
            message: `Availability only covers ${capacity} periods/week (${perDay}/day × ${days} days)`,
          });
      }
    });
}
export type TeacherInput = z.infer<ReturnType<typeof teacherSchema>>;

// ---------------- Groups ----------------
export function groupSchema(existing: Group[], subjects: Subject[], teachers: Teacher[], time: TimeConfig, editingId?: string) {
  const slots = time.days.length * time.periodsPerDay;
  return z
    .object({
      grade: z.string().trim().min(1, "Grade is required").max(30, "30 characters max"),
      name: z.string().trim().min(1, "Group name is required").max(20, "20 characters max"),
      curriculum: z
        .array(
          z.object({
            id: z.string(),
            subjectId: z.string().min(1, "Choose a subject"),
            hoursPerWeek: z
              .number({ error: "Enter a number" })
              .int("Whole hours")
              .min(1, "Min 1")
              .max(slots, `Max ${slots}`),
            teacherId: z.string().nullable(),
          }),
        )
        .min(1, "Add at least one subject"),
    })
    .superRefine((v, ctx) => {
      if (existing.some((g) => g.id !== editingId && norm(g.grade) === norm(v.grade) && norm(g.name) === norm(v.name)))
        ctx.addIssue({ code: "custom", path: ["name"], message: `Group "${v.grade} ${v.name}" already exists` });
      const seen = new Set<string>();
      v.curriculum.forEach((c, i) => {
        if (c.subjectId && seen.has(c.subjectId))
          ctx.addIssue({ code: "custom", path: ["curriculum", i, "subjectId"], message: "Subject listed twice" });
        seen.add(c.subjectId);
        if (c.subjectId && !subjects.some((s) => s.id === c.subjectId))
          ctx.addIssue({ code: "custom", path: ["curriculum", i, "subjectId"], message: "Unknown subject" });
        if (c.teacherId) {
          const t = teachers.find((t) => t.id === c.teacherId);
          if (!t) ctx.addIssue({ code: "custom", path: ["curriculum", i, "teacherId"], message: "Unknown teacher" });
          else if (!t.subjectIds.includes(c.subjectId))
            ctx.addIssue({
              code: "custom",
              path: ["curriculum", i, "teacherId"],
              message: `${t.name} doesn't teach this subject`,
            });
        }
      });
      const total = v.curriculum.reduce((s, c) => s + (Number.isFinite(c.hoursPerWeek) ? c.hoursPerWeek : 0), 0);
      if (total > slots)
        ctx.addIssue({
          code: "custom",
          path: ["curriculum"],
          message: `Total is ${total} h/week but the week only has ${slots} periods`,
        });
    });
}
export type GroupInput = z.infer<ReturnType<typeof groupSchema>>;

// ---------------- School ----------------
export const schoolNameSchema = z
  .string()
  .trim()
  .min(2, "School name must have at least 2 characters")
  .max(80, "School name must have at most 80 characters");

// ---------------- Time settings ----------------
export const timeConfigSchema = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1, "Select at least one school day"),
    startTime: z.string().regex(TIME_RE, "Use HH:MM"),
    periodsPerDay: z.number({ error: "Enter a number" }).int().min(1, "At least 1").max(14, "At most 14"),
    periodMinutes: z.number({ error: "Enter a number" }).int().min(15, "At least 15 min").max(180, "At most 180 min"),
    passingMinutes: z.number({ error: "Enter a number" }).int().min(0, "Can't be negative").max(30, "At most 30 min"),
  })
  .superRefine((v, ctx) => {
    if (!TIME_RE.test(v.startTime)) return;
    const end = toMinutes(v.startTime) + v.periodsPerDay * v.periodMinutes + (v.periodsPerDay - 1) * v.passingMinutes;
    if (end > 23 * 60 + 59)
      ctx.addIssue({ code: "custom", path: ["periodsPerDay"], message: "The school day would run past midnight" });
  });

export const recessSchema = (periodsPerDay: number) =>
  z.object({
    label: z.string().trim().min(1, "Label is required").max(30, "30 characters max"),
    afterPeriod: z
      .number({ error: "Enter a number" })
      .int()
      .min(1, "Must be after period 1 or later")
      .max(Math.max(1, periodsPerDay - 1), `Must be before the last period (${periodsPerDay})`),
    durationMinutes: z.number({ error: "Enter a number" }).int().min(5, "At least 5 min").max(120, "At most 120 min"),
  });

// ---------------- CSV subjects ----------------
export const csvSubjectRow = z.object({
  name: z.string().trim().min(2, "name too short").max(60, "name too long"),
  code: z.string().trim().max(6, "code > 6 chars").regex(/^[A-Za-z0-9]*$/, "code must be alphanumeric"),
  color: z.string().regex(HEX_RE, "invalid color").optional(),
});
