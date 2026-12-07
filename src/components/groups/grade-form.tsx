"use client";

import { useCallback } from "react";
import { z } from "zod";
import { useStore } from "@/lib/store";
import { useForm } from "@/lib/use-form";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input, NumberInput, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { uid } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Creates a grade with N groups at once, optionally copying a curriculum. */
export function GradeForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const getSchema = useCallback(
    () =>
      z
        .object({
          grade: z.string().trim().min(1, "Grade is required").max(30, "30 characters max"),
          count: z.number({ error: "Enter a number" }).int().min(1, "At least 1 group").max(26, "At most 26 groups"),
          naming: z.enum(["letters", "numbers"]),
          copyFrom: z.string(),
        })
        .refine((v) => !data.groups.some((g) => g.grade.trim().toLowerCase() === v.grade.trim().toLowerCase()), {
          message: "This grade already exists — add groups to it individually",
          path: ["grade"],
        }),
    [data.groups],
  );
  const form = useForm({ grade: "", count: 2, naming: "letters" as "letters" | "numbers", copyFrom: "" }, getSchema);
  const v = form.values;

  const names = Array.from({ length: Number.isFinite(v.count) ? Math.min(26, Math.max(0, v.count)) : 0 }, (_, i) =>
    v.naming === "letters" ? LETTERS[i] : String(i + 1),
  );

  const submit = form.handleSubmit((d) => {
    const template = data.groups.find((g) => g.id === d.copyFrom)?.curriculum ?? [];
    dispatch({
      type: "addGroups",
      groups: names.map((name) => ({
        id: uid("g"),
        grade: d.grade,
        name,
        curriculum: template.map((c) => ({ ...c, id: uid("c"), teacherId: null })),
      })),
    });
    toast.success(`${d.grade} created`, `${names.length} group(s) added${template.length ? " with copied curriculum" : ""}`);
    form.reset({ grade: "", count: 2, naming: "letters", copyFrom: "" });
    onClose();
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add grade"
      description="Create several groups for a grade in one step."
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="grade-form">
            Create {names.length || ""} group{names.length === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <form id="grade-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Grade name" required error={form.error("grade")} htmlFor="gr-name">
          <Input
            id="gr-name"
            autoFocus
            value={v.grade}
            onChange={(e) => form.set("grade", e.target.value)}
            onBlur={() => form.blur("grade")}
            invalid={!!form.error("grade")}
            placeholder="e.g. 4th Grade"
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Number of groups" required error={form.error("count")} htmlFor="gr-count">
            <NumberInput id="gr-count" min={1} max={26} value={v.count} onChange={(n) => form.set("count", n)} onBlur={() => form.blur("count")} invalid={!!form.error("count")} />
          </Field>
          <Field label="Naming" htmlFor="gr-naming">
            <Select id="gr-naming" value={v.naming} onChange={(e) => form.set("naming", e.target.value as "letters" | "numbers")}>
              <option value="letters">A, B, C…</option>
              <option value="numbers">1, 2, 3…</option>
            </Select>
          </Field>
        </div>
        <Field label="Copy curriculum from" hint="Optional — you can edit each group afterwards." htmlFor="gr-copy">
          <Select id="gr-copy" value={v.copyFrom} onChange={(e) => form.set("copyFrom", e.target.value)}>
            <option value="">Start empty</option>
            {data.groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.grade} {g.name} ({g.curriculum.reduce((s, c) => s + c.hoursPerWeek, 0)} h)
              </option>
            ))}
          </Select>
        </Field>
        {names.length > 0 && v.grade.trim() && (
          <p className="text-sm text-slate-500">
            Will create: <span className="font-medium text-slate-700">{names.map((n) => `${v.grade.trim()} ${n}`).join(", ")}</span>
          </p>
        )}
      </form>
    </Modal>
  );
}
