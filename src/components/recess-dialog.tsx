"use client";

import { useCallback } from "react";
import type { Recess } from "@/lib/types";
import { recessSchema } from "@/lib/validation";
import { useForm } from "@/lib/use-form";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Input, NumberInput } from "@/components/ui/primitives";
import { uid } from "@/lib/utils";

export function RecessDialog({
  open,
  recess,
  periodsPerDay,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  recess: Recess | null;
  periodsPerDay: number;
  onClose: () => void;
  onSave: (r: Recess) => void;
  onDelete?: (id: string) => void;
}) {
  const getSchema = useCallback(() => recessSchema(periodsPerDay), [periodsPerDay]);
  const form = useForm(
    {
      label: recess?.label ?? "Recess",
      afterPeriod: recess?.afterPeriod ?? Math.min(3, Math.max(1, periodsPerDay - 1)),
      durationMinutes: recess?.durationMinutes ?? 20,
    },
    getSchema,
  );
  const v = form.values;
  const submit = form.handleSubmit((d) => {
    onSave({ id: recess?.id ?? uid("rc"), ...d });
    onClose();
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={recess ? "Edit break" : "Add break"}
      description="Recesses and breaks are placed between two class periods."
      footer={
        <>
          {recess && onDelete && (
            <Button
              variant="ghost"
              className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => {
                onDelete(recess.id);
                onClose();
              }}
            >
              Delete
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="recess-form">
            {recess ? "Save" : "Add break"}
          </Button>
        </>
      }
    >
      <form id="recess-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label="Label" required error={form.error("label")} htmlFor="r-label">
          <Input id="r-label" autoFocus value={v.label} onChange={(e) => form.set("label", e.target.value)} onBlur={() => form.blur("label")} invalid={!!form.error("label")} placeholder="Recess, Lunch, Break…" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="After period" required error={form.error("afterPeriod")} htmlFor="r-after">
            <NumberInput id="r-after" min={1} max={periodsPerDay - 1} value={v.afterPeriod} onChange={(n) => form.set("afterPeriod", n)} onBlur={() => form.blur("afterPeriod")} invalid={!!form.error("afterPeriod")} />
          </Field>
          <Field label="Duration (min)" required error={form.error("durationMinutes")} htmlFor="r-dur">
            <NumberInput id="r-dur" min={5} value={v.durationMinutes} onChange={(n) => form.set("durationMinutes", n)} onBlur={() => form.blur("durationMinutes")} invalid={!!form.error("durationMinutes")} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
