"use client";

import { useCallback } from "react";
import Link from "next/link";
import { ListPlus, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { CurriculumItem, Group } from "@/lib/types";
import { groupSchema } from "@/lib/validation";
import { useForm } from "@/lib/use-form";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input, NumberInput, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { cn, uid } from "@/lib/utils";

export function GroupForm({
  open,
  group,
  defaultGrade,
  onClose,
}: {
  open: boolean;
  group: Group | null;
  defaultGrade?: string;
  onClose: () => void;
}) {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const time = data.settings.time;
  const slots = time.days.length * time.periodsPerDay;

  const getSchema = useCallback(
    () => groupSchema(data.groups, data.subjects, data.teachers, time, group?.id),
    [data.groups, data.subjects, data.teachers, time, group?.id],
  );
  const form = useForm(
    {
      grade: group?.grade ?? defaultGrade ?? "",
      name: group?.name ?? "",
      curriculum: group?.curriculum ?? ([] as CurriculumItem[]),
    },
    getSchema,
  );
  const v = form.values;
  const total = v.curriculum.reduce((s, c) => s + (Number.isFinite(c.hoursPerWeek) ? c.hoursPerWeek : 0), 0);

  const setItem = (i: number, p: Partial<CurriculumItem>) =>
    form.set(
      "curriculum",
      v.curriculum.map((c, j) => {
        if (j !== i) return c;
        const next = { ...c, ...p };
        // Changing the subject clears a teacher who can't teach it.
        if (p.subjectId && next.teacherId) {
          const t = data.teachers.find((t) => t.id === next.teacherId);
          if (!t?.subjectIds.includes(p.subjectId)) next.teacherId = null;
        }
        return next;
      }),
    );
  const addRow = () => {
    const used = new Set(v.curriculum.map((c) => c.subjectId));
    const next = data.subjects.find((s) => !used.has(s.id));
    form.set("curriculum", [...v.curriculum, { id: uid("c"), subjectId: next?.id ?? "", hoursPerWeek: 2, teacherId: null }]);
  };
  const addAll = () => {
    const used = new Set(v.curriculum.map((c) => c.subjectId));
    form.set("curriculum", [
      ...v.curriculum,
      ...data.subjects.filter((s) => !used.has(s.id)).map((s) => ({ id: uid("c"), subjectId: s.id, hoursPerWeek: 2, teacherId: null })),
    ]);
  };

  const submit = form.handleSubmit((d) => {
    dispatch({ type: "upsertGroup", group: { id: group?.id ?? uid("g"), grade: d.grade, name: d.name, curriculum: d.curriculum } });
    toast.success(group ? "Group updated" : "Group added", `${d.grade} ${d.name}`);
    onClose();
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title={group ? `Edit ${group.grade} ${group.name}` : "Add group"}
      description="Which subjects this group takes and how many hours per week each one has."
      footer={
        <>
          {form.errorCount > 0 && <p className="mr-auto self-center text-xs font-medium text-red-600">Fix {form.errorCount} error(s) to continue</p>}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="group-form">
            {group ? "Save changes" : "Add group"}
          </Button>
        </>
      }
    >
      <form id="group-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Grade" required error={form.error("grade")} htmlFor="g-grade" hint="e.g. 1st Grade, Year 7">
            <Input
              id="g-grade"
              autoFocus={!defaultGrade}
              value={v.grade}
              list="grade-options"
              onChange={(e) => form.set("grade", e.target.value)}
              onBlur={() => form.blur("grade")}
              invalid={!!form.error("grade")}
            />
            <datalist id="grade-options">
              {Array.from(new Set(data.groups.map((g) => g.grade))).map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
          <Field label="Group name" required error={form.error("name")} htmlFor="g-name" hint="e.g. A, B, Blue">
            <Input
              id="g-name"
              autoFocus={!!defaultGrade}
              value={v.name}
              onChange={(e) => form.set("name", e.target.value)}
              onBlur={() => form.blur("name")}
              invalid={!!form.error("name")}
            />
          </Field>
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-700">
                Curriculum <span className="text-red-500">*</span>
              </p>
              <p className={cn("text-xs", total > slots ? "font-medium text-red-600" : "text-slate-500")}>
                {total} of {slots} weekly periods used
              </p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={addAll} disabled={v.curriculum.length >= data.subjects.length}>
                <ListPlus className="h-4 w-4" /> Add all subjects
              </Button>
              <Button size="sm" variant="outline" onClick={addRow} disabled={!data.subjects.length}>
                <Plus className="h-4 w-4" /> Add subject
              </Button>
            </div>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={cn("h-full rounded-full", total > slots ? "bg-red-500" : "bg-indigo-500")} style={{ width: `${Math.min(100, (total / slots) * 100)}%` }} />
          </div>

          {data.subjects.length === 0 ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              No subjects yet.{" "}
              <Link href="/subjects" className="font-medium underline">
                Add subjects first
              </Link>
              .
            </p>
          ) : v.curriculum.length === 0 ? (
            <div className={cn("rounded-lg border-2 border-dashed px-4 py-6 text-center text-sm", form.error("curriculum") ? "border-red-200 text-red-600" : "border-slate-200 text-slate-500")}>
              {form.error("curriculum") ?? "No subjects yet — add the subjects this group takes."}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="hidden grid-cols-[1fr_6rem_1fr_2.25rem] gap-2 px-1 text-xs font-medium text-slate-500 sm:grid">
                <span>Subject</span>
                <span>Hours/week</span>
                <span>Teacher</span>
                <span />
              </div>
              {v.curriculum.map((c, i) => {
                const subj = data.subjects.find((s) => s.id === c.subjectId);
                const qualified = data.teachers.filter((t) => t.subjectIds.includes(c.subjectId));
                const e = (f: string) => form.error(`curriculum.${i}.${f}`);
                return (
                  <div key={c.id} className="grid grid-cols-[1fr_5rem_2.25rem] gap-2 rounded-lg border border-slate-100 p-2 sm:grid-cols-[1fr_6rem_1fr_2.25rem] sm:border-0 sm:p-0">
                    <div className="flex flex-col gap-1">
                      <div className="relative">
                        <span className="absolute top-1/2 left-3 h-2.5 w-2.5 -translate-y-1/2 rounded-full" style={{ backgroundColor: subj?.color ?? "#cbd5e1" }} />
                        <Select
                          value={c.subjectId}
                          onChange={(ev) => setItem(i, { subjectId: ev.target.value })}
                          onBlur={() => form.blur("curriculum")}
                          invalid={!!e("subjectId")}
                          className="pl-8"
                          aria-label="Subject"
                        >
                          <option value="">Choose…</option>
                          {data.subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                      {e("subjectId") && <p className="text-xs text-red-600">{e("subjectId")}</p>}
                    </div>
                    <div className="flex flex-col gap-1">
                      <NumberInput
                        value={c.hoursPerWeek}
                        min={1}
                        onChange={(n) => setItem(i, { hoursPerWeek: n })}
                        onBlur={() => form.blur("curriculum")}
                        invalid={!!e("hoursPerWeek")}
                        aria-label="Hours per week"
                      />
                      {e("hoursPerWeek") && <p className="text-xs text-red-600">{e("hoursPerWeek")}</p>}
                    </div>
                    <div className="col-span-2 row-start-2 flex flex-col gap-1 sm:col-span-1 sm:row-start-auto">
                      <Select
                        value={c.teacherId ?? ""}
                        onChange={(ev) => setItem(i, { teacherId: ev.target.value || null })}
                        invalid={!!e("teacherId")}
                        disabled={!c.subjectId}
                        aria-label="Teacher"
                      >
                        <option value="">{qualified.length ? `Auto-assign (${qualified.length} qualified)` : "No qualified teacher"}</option>
                        {qualified.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                            {t.employment === "part-time" ? " (part time)" : ""}
                          </option>
                        ))}
                      </Select>
                      {e("teacherId") && <p className="text-xs text-red-600">{e("teacherId")}</p>}
                      {!e("teacherId") && c.subjectId && !qualified.length && (
                        <p className="text-xs text-amber-600">Nobody teaches this subject yet</p>
                      )}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="col-start-3 row-start-1 hover:text-red-600 sm:col-start-auto sm:row-start-auto"
                      onClick={() => form.set("curriculum", v.curriculum.filter((_, j) => j !== i))}
                      aria-label="Remove subject"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
              {form.error("curriculum") && <p className="text-xs font-medium text-red-600">{form.error("curriculum")}</p>}
            </div>
          )}
        </div>
      </form>
    </Modal>
  );
}
