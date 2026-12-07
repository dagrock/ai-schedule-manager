"use client";

import { useCallback, useRef, useState } from "react";
import { Coffee, Download, Pencil, Plus, RotateCcw, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Recess, TimeConfig } from "@/lib/types";
import { timeConfigSchema } from "@/lib/validation";
import { useForm } from "@/lib/use-form";
import { Button, Card, Field, Input, NumberInput, PageHeader } from "@/components/ui/primitives";
import { useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { RecessDialog } from "@/components/recess-dialog";
import { TimelinePreview } from "@/components/timeline-preview";
import { DAY_SHORT, TIME_RE, sortedDays } from "@/lib/time";
import { cn, downloadBlob, slugify } from "@/lib/utils";
import { migrate, replaceAndReload } from "@/lib/storage";
import { demoData, emptyData } from "@/lib/defaults";

export function SettingsView() {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const t = data.settings.time;
  const [recesses, setRecesses] = useState<Recess[]>(t.recesses);
  const [editingRecess, setEditingRecess] = useState<Recess | "new" | null>(null);

  const form = useForm(
    {
      schoolName: data.settings.schoolName,
      days: t.days,
      startTime: t.startTime,
      periodsPerDay: t.periodsPerDay,
      periodMinutes: t.periodMinutes,
      passingMinutes: t.passingMinutes,
    },
    useCallback(() => timeConfigSchema, []),
  );
  const v = form.values;

  const preview: TimeConfig | null =
    TIME_RE.test(v.startTime) && v.periodsPerDay > 0 && v.periodsPerDay <= 14 && v.periodMinutes > 0 && v.passingMinutes >= 0
      ? {
          days: v.days,
          startTime: v.startTime,
          periodsPerDay: v.periodsPerDay,
          periodMinutes: v.periodMinutes,
          passingMinutes: v.passingMinutes,
          recesses: recesses.filter((r) => r.afterPeriod < v.periodsPerDay),
        }
      : null;

  const dirty =
    JSON.stringify({ ...v, recesses }) !==
    JSON.stringify({
      schoolName: data.settings.schoolName,
      days: t.days,
      startTime: t.startTime,
      periodsPerDay: t.periodsPerDay,
      periodMinutes: t.periodMinutes,
      passingMinutes: t.passingMinutes,
      recesses: t.recesses,
    });

  const submit = form.handleSubmit((d) => {
    const dropped = recesses.filter((r) => r.afterPeriod >= d.periodsPerDay);
    dispatch({
      type: "setSettings",
      settings: {
        schoolName: d.schoolName,
        time: { ...d, days: sortedDays(d.days), recesses: recesses.filter((r) => r.afterPeriod < d.periodsPerDay) },
      },
    });
    setRecesses((rs) => rs.filter((r) => r.afterPeriod < d.periodsPerDay));
    toast.success("School day saved", dropped.length ? `${dropped.length} break(s) after the last period were removed.` : "New schedules will use this structure.");
  });

  const exportBackup = () => {
    downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), `${slugify(data.settings.schoolName) || "school"}-backup.json`);
    toast.success("Backup downloaded");
  };

  const importBackup = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = migrate(JSON.parse(await f.text()));
      const ok = await confirm({
        title: "Replace all data?",
        danger: true,
        confirmLabel: "Replace data",
        message: `This will replace everything with the backup “${f.name}” (${parsed.subjects.length} subjects, ${parsed.teachers.length} teachers, ${parsed.groups.length} groups, ${parsed.schedules.length} schedules).`,
      });
      if (!ok) return;
      replaceAndReload(parsed);
    } catch (e) {
      toast.error("Import failed", e instanceof Error ? e.message : "Invalid file");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const reset = async (demo: boolean) => {
    const ok = await confirm({
      title: demo ? "Load demo data?" : "Erase all data?",
      danger: true,
      confirmLabel: demo ? "Load demo" : "Erase everything",
      message: "All current subjects, teachers, groups and schedules will be replaced. Export a backup first if you need it.",
    });
    if (!ok) return;
    replaceAndReload(demo ? demoData() : emptyData());
  };

  return (
    <>
      <PageHeader
        title="School Day"
        description="The default weekly structure used when generating new schedules. Each schedule option keeps its own copy."
        actions={
          <Button type="submit" form="settings-form" disabled={!dirty}>
            Save changes
          </Button>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <form id="settings-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
              <Field label="School name" required error={form.error("schoolName")} htmlFor="st-name">
                <Input id="st-name" value={v.schoolName} onChange={(e) => form.set("schoolName", e.target.value)} onBlur={() => form.blur("schoolName")} invalid={!!form.error("schoolName")} />
              </Field>
              <Field label="School days" required error={form.error("days")}>
                <div className="flex flex-wrap gap-2">
                  {DAY_SHORT.map((name, d) => {
                    const on = v.days.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        aria-pressed={on}
                        onClick={() => form.set("days", on ? v.days.filter((x) => x !== d) : [...v.days, d])}
                        className={cn(
                          "h-9 w-12 rounded-lg border text-sm font-medium transition-colors",
                          on ? "border-indigo-600 bg-indigo-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                        )}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Day starts at" required error={form.error("startTime")} htmlFor="st-start">
                  <Input id="st-start" type="time" value={v.startTime} onChange={(e) => form.set("startTime", e.target.value)} onBlur={() => form.blur("startTime")} invalid={!!form.error("startTime")} />
                </Field>
                <Field label="Periods per day" required error={form.error("periodsPerDay")} htmlFor="st-periods">
                  <NumberInput id="st-periods" min={1} max={14} value={v.periodsPerDay} onChange={(n) => form.set("periodsPerDay", n)} onBlur={() => form.blur("periodsPerDay")} invalid={!!form.error("periodsPerDay")} />
                </Field>
                <Field label="Period length (min)" required error={form.error("periodMinutes")} htmlFor="st-len">
                  <NumberInput id="st-len" min={15} value={v.periodMinutes} onChange={(n) => form.set("periodMinutes", n)} onBlur={() => form.blur("periodMinutes")} invalid={!!form.error("periodMinutes")} />
                </Field>
                <Field label="Between classes (min)" required error={form.error("passingMinutes")} htmlFor="st-pass" hint="Passing time">
                  <NumberInput id="st-pass" min={0} value={v.passingMinutes} onChange={(n) => form.set("passingMinutes", n)} onBlur={() => form.blur("passingMinutes")} invalid={!!form.error("passingMinutes")} />
                </Field>
              </div>
            </form>
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-slate-900">Recesses & breaks</h2>
                <p className="text-sm text-slate-500">You can also drag breaks to a new position in the schedule editor.</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => setEditingRecess("new")} disabled={v.periodsPerDay < 2}>
                <Plus className="h-4 w-4" /> Add break
              </Button>
            </div>
            {recesses.length === 0 ? (
              <p className="rounded-lg border-2 border-dashed border-slate-200 py-6 text-center text-sm text-slate-500">No breaks configured.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {[...recesses]
                  .sort((a, b) => a.afterPeriod - b.afterPeriod)
                  .map((r) => (
                    <li key={r.id} className={cn("flex items-center gap-3 rounded-lg border px-3 py-2", r.afterPeriod >= v.periodsPerDay ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50/60")}>
                      <Coffee className="h-4 w-4 text-amber-600" />
                      <span className="flex-1 text-sm">
                        <b className="text-slate-800">{r.label}</b>{" "}
                        <span className="text-slate-500">
                          after period {r.afterPeriod} · {r.durationMinutes} min
                        </span>
                        {r.afterPeriod >= v.periodsPerDay && <span className="ml-2 text-xs text-red-600">(outside the day — will be removed)</span>}
                      </span>
                      <Button size="icon" variant="ghost" onClick={() => setEditingRecess(r)} aria-label={`Edit ${r.label}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="font-semibold text-slate-900">Data</h2>
            <p className="mb-4 text-sm text-slate-500">Everything is stored in this browser (localStorage). Back it up or move it to another computer.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportBackup}>
                <Download className="h-4 w-4" /> Export backup (.json)
              </Button>
              <Button variant="outline" onClick={() => fileRef.current?.click()}>
                <Upload className="h-4 w-4" /> Import backup
              </Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => importBackup(e.target.files?.[0])} />
              <Button variant="outline" onClick={() => reset(true)}>
                <RotateCcw className="h-4 w-4" /> Load demo data
              </Button>
              <Button variant="ghost" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => reset(false)}>
                Erase all data
              </Button>
            </div>
          </Card>
        </div>

        <div className="xl:sticky xl:top-6 xl:self-start">
          <Card className="p-5">
            <h2 className="mb-1 font-semibold text-slate-900">Daily timeline</h2>
            <p className="mb-4 text-sm text-slate-500">
              {v.days.length} day(s) × {Number.isFinite(v.periodsPerDay) ? v.periodsPerDay : "?"} periods ={" "}
              <b>{Number.isFinite(v.periodsPerDay) ? v.days.length * v.periodsPerDay : "?"}</b> periods per week
            </p>
            {preview ? <TimelinePreview time={preview} /> : <p className="text-sm text-slate-500">Fix the errors to see the preview.</p>}
            {dirty && <p className="mt-4 rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">Unsaved changes — click “Save changes”.</p>}
          </Card>
        </div>
      </div>

      <RecessDialog
        key={editingRecess === "new" ? "new" : editingRecess?.id ?? "closed"}
        open={editingRecess !== null}
        recess={editingRecess === "new" ? null : editingRecess}
        periodsPerDay={Number.isFinite(v.periodsPerDay) ? v.periodsPerDay : t.periodsPerDay}
        onClose={() => setEditingRecess(null)}
        onSave={(r) => setRecesses((rs) => (rs.some((x) => x.id === r.id) ? rs.map((x) => (x.id === r.id ? r : x)) : [...rs, r]))}
        onDelete={(id) => setRecesses((rs) => rs.filter((r) => r.id !== id))}
      />
      {dialog}
    </>
  );
}
