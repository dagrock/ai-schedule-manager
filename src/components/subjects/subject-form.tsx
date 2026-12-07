"use client";

import { useCallback } from "react";
import { useStore } from "@/lib/store";
import type { Subject } from "@/lib/types";
import { subjectSchema } from "@/lib/validation";
import { useForm } from "@/lib/use-form";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input } from "@/components/ui/primitives";
import { ColorPicker } from "@/components/ui/color-picker";
import { useToast } from "@/components/ui/toast";
import { PALETTE, readableText, uid } from "@/lib/utils";

export function SubjectForm({ open, subject, onClose }: { open: boolean; subject: Subject | null; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const getSchema = useCallback(() => subjectSchema(data.subjects, subject?.id), [data.subjects, subject?.id]);
  const form = useForm(
    {
      name: subject?.name ?? "",
      code: subject?.code ?? "",
      color: subject?.color ?? PALETTE[data.subjects.length % PALETTE.length],
    },
    getSchema,
  );
  const v = form.values;

  const submit = form.handleSubmit((d) => {
    dispatch({
      type: "upsertSubject",
      subject: { id: subject?.id ?? uid("s"), name: d.name, code: d.code.toUpperCase(), color: d.color.toLowerCase() },
    });
    toast.success(subject ? "Subject updated" : "Subject added", d.name);
    onClose();
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={subject ? "Edit subject" : "Add subject"}
      description="Name, short code and a color used in every timetable."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="subject-form">
            {subject ? "Save changes" : "Add subject"}
          </Button>
        </>
      }
    >
      <form id="subject-form" onSubmit={submit} className="flex flex-col gap-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Field label="Name" required error={form.error("name")} htmlFor="s-name">
            <Input
              id="s-name"
              autoFocus
              value={v.name}
              onChange={(e) => form.set("name", e.target.value)}
              onBlur={() => form.blur("name")}
              invalid={!!form.error("name")}
              placeholder="e.g. Mathematics"
            />
          </Field>
          <Field label="Code" error={form.error("code")} htmlFor="s-code" hint="Up to 6 chars">
            <Input
              id="s-code"
              value={v.code}
              onChange={(e) => form.set("code", e.target.value.toUpperCase())}
              onBlur={() => form.blur("code")}
              invalid={!!form.error("code")}
              placeholder="MAT"
              maxLength={8}
            />
          </Field>
        </div>
        <Field label="Color" required error={form.error("color")}>
          <ColorPicker value={v.color} onChange={(c) => form.set("color", c)} invalid={!!form.error("color")} />
        </Field>
        <div>
          <p className="mb-2 text-xs font-medium tracking-wide text-slate-500 uppercase">Preview</p>
          <div
            className="inline-flex flex-col rounded-lg px-3 py-2 text-sm shadow-sm"
            style={{ backgroundColor: v.color, color: readableText(v.color) }}
          >
            <span className="font-semibold">{v.name || "Subject name"}</span>
            <span className="text-xs opacity-80">Teacher name · 1st Grade A</span>
          </div>
        </div>
      </form>
    </Modal>
  );
}
