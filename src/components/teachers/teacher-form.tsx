"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import type { Employment, Teacher } from "@/lib/types";
import { teacherSchema } from "@/lib/validation";
import { useForm } from "@/lib/use-form";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input, NumberInput } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { cn, readableText, uid } from "@/lib/utils";
import { DAY_SHORT, fromMinutes, periodTimes, sortedDays, toMinutes, TIME_RE } from "@/lib/time";

export function TeacherForm({ open, teacher, onClose }: { open: boolean; teacher: Teacher | null; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const time = data.settings.time;
  const dayStart = time.startTime;
  const times = periodTimes(time);
  const dayEnd = times.length ? fromMinutes(times[times.length - 1].end) : dayStart;

  const getSchema = useCallback(
    () => teacherSchema(data.teachers, data.subjects, time, teacher?.id),
    [data.teachers, data.subjects, time, teacher?.id],
  );
  const form = useForm(
    {
      name: teacher?.name ?? "",
      email: teacher?.email ?? "",
      subjectIds: teacher?.subjectIds ?? ([] as string[]),
      employment: (teacher?.employment ?? "full-time") as Employment,
      weeklyHours: teacher?.weeklyHours ?? Math.min(25, time.days.length * time.periodsPerDay),
      availability: teacher?.availability ?? { days: [...time.days], start: dayStart, end: dayEnd },
    },
    getSchema,
  );
  const v = form.values;

  const capacity = useMemo(() => {
    const a = v.availability;
    if (!TIME_RE.test(a.start) || !TIME_RE.test(a.end)) return null;
    const perDay = times.filter((p) => p.start >= toMinutes(a.start) && p.end <= toMinutes(a.end)).length;
    return { perDay, total: perDay * a.days.filter((d) => time.days.includes(d)).length };
  }, [v.availability, times, time.days]);

  const submit = form.handleSubmit((d) => {
    dispatch({
      type: "upsertTeacher",
      teacher: {
        id: teacher?.id ?? uid("t"),
        name: d.name,
        email: d.email,
        subjectIds: d.subjectIds,
        employment: d.employment,
        weeklyHours: d.weeklyHours,
        availability:
          d.employment === "full-time"
            ? { days: [...time.days], start: dayStart, end: dayEnd }
            : { ...d.availability, days: sortedDays(d.availability.days) },
      },
    });
    toast.success(teacher ? "Teacher updated" : "Teacher added", d.name);
    onClose();
  });

  const toggleSubject = (id: string) =>
    form.set("subjectIds", v.subjectIds.includes(id) ? v.subjectIds.filter((x) => x !== id) : [...v.subjectIds, id]);
  const toggleDay = (d: number) =>
    form.set("availability", {
      ...v.availability,
      days: v.availability.days.includes(d) ? v.availability.days.filter((x) => x !== d) : [...v.availability.days, d],
    });

  const partTime = v.employment === "part-time";

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={teacher ? "Edit teacher" : "Add teacher"}
      description="Subjects they can teach and how many hours they work."
      footer={
        <>
          {form.errorCount > 0 && <p className="mr-auto self-center text-xs font-medium text-red-600">Fix {form.errorCount} error(s) to continue</p>}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="teacher-form">
            {teacher ? "Save changes" : "Add teacher"}
          </Button>
        </>
      }
    >
      <form id="teacher-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required error={form.error("name")} htmlFor="t-name">
            <Input
              id="t-name"
              autoFocus
              value={v.name}
              onChange={(e) => form.set("name", e.target.value)}
              onBlur={() => form.blur("name")}
              invalid={!!form.error("name")}
              placeholder="e.g. Ana Martínez"
            />
          </Field>
          <Field label="Email" error={form.error("email")} htmlFor="t-email">
            <Input
              id="t-email"
              type="email"
              value={v.email}
              onChange={(e) => form.set("email", e.target.value)}
              onBlur={() => form.blur("email")}
              invalid={!!form.error("email")}
              placeholder="optional"
            />
          </Field>
        </div>

        <Field label="Subjects" required error={form.error("subjectIds")}>
          {data.subjects.length === 0 ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              No subjects yet.{" "}
              <Link href="/subjects" className="font-medium underline">
                Add subjects first
              </Link>
              .
            </p>
          ) : (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Subjects">
              {data.subjects.map((s) => {
                const on = v.subjectIds.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleSubject(s.id)}
                    onBlur={() => form.blur("subjectIds")}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-all",
                      on ? "border-transparent shadow-sm" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                    )}
                    style={on ? { backgroundColor: s.color, color: readableText(s.color) } : undefined}
                  >
                    {!on && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />}
                    {s.name}
                  </button>
                );
              })}
            </div>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Employment">
            <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Employment">
              {(["full-time", "part-time"] as const).map((e) => (
                <button
                  key={e}
                  type="button"
                  role="radio"
                  aria-checked={v.employment === e}
                  onClick={() => form.set("employment", e)}
                  className={cn(
                    "rounded-md py-1.5 text-sm font-medium capitalize transition-all",
                    v.employment === e ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700",
                  )}
                >
                  {e.replace("-", " ")}
                </button>
              ))}
            </div>
          </Field>
          <Field
            label={partTime ? "Contracted hours / week" : "Max teaching hours / week"}
            required
            error={form.error("weeklyHours")}
            hint={partTime ? "The generator makes sure these hours are met." : "Upper limit used to balance workload."}
            htmlFor="t-hours"
          >
            <NumberInput
              id="t-hours"
              min={1}
              value={v.weeklyHours}
              onChange={(n) => form.set("weeklyHours", n)}
              onBlur={() => form.blur("weeklyHours")}
              invalid={!!form.error("weeklyHours")}
            />
          </Field>
        </div>

        {partTime && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-800">Availability</p>
            <Field label="Working days" error={form.error("availability.days")}>
              <div className="flex flex-wrap gap-2">
                {sortedDays(time.days).map((d) => {
                  const on = v.availability.days.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleDay(d)}
                      className={cn(
                        "h-9 w-12 rounded-lg border text-sm font-medium transition-colors",
                        on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                      )}
                    >
                      {DAY_SHORT[d]}
                    </button>
                  );
                })}
              </div>
            </Field>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <Field label="From" error={form.error("availability.start")} htmlFor="t-from">
                <Input
                  id="t-from"
                  type="time"
                  value={v.availability.start}
                  onChange={(e) => form.set("availability", { ...v.availability, start: e.target.value })}
                  onBlur={() => form.blur("availability")}
                  invalid={!!form.error("availability.start")}
                />
              </Field>
              <Field label="To" error={form.error("availability.end")} htmlFor="t-to">
                <Input
                  id="t-to"
                  type="time"
                  value={v.availability.end}
                  onChange={(e) => form.set("availability", { ...v.availability, end: e.target.value })}
                  onBlur={() => form.blur("availability")}
                  invalid={!!form.error("availability.end")}
                />
              </Field>
            </div>
            {capacity && (
              <p className="mt-3 text-xs text-slate-500">
                This window covers <b className="text-slate-700">{capacity.perDay}</b> full period(s) per day →{" "}
                <b className={cn(capacity.total < v.weeklyHours ? "text-red-600" : "text-slate-700")}>{capacity.total}</b> periods per
                week. School day: {dayStart}–{dayEnd}.
              </p>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
