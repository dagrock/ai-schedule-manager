"use client";

import { useMemo, useState } from "react";
import { Clock, Mail, Pencil, Plus, Trash2, Users } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import type { Teacher } from "@/lib/types";
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput } from "@/components/ui/primitives";
import { useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { DAY_SHORT } from "@/lib/time";
import { teacherPlacedHours } from "@/lib/conflicts";
import { useEditParam } from "@/lib/use-edit-param";
import { TeacherForm } from "./teacher-form";

type Filter = "all" | "full-time" | "part-time";

export function TeachersView() {
  const { data, dispatch } = useStore();
  const { subjectById } = useLookups();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const { editId, clear: clearEditParam } = useEditParam();
  const [editing, setEditing] = useState<Teacher | "new" | null>(() => data.teachers.find((t) => t.id === editId) ?? null);

  const active = data.schedules.find((s) => s.id === data.activeScheduleId) ?? null;
  const hours = useMemo(() => (active ? teacherPlacedHours(active) : null), [active]);

  const list = data.teachers.filter((t) => {
    if (filter !== "all" && t.employment !== filter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const subj = t.subjectIds.map((id) => subjectById.get(id)?.name ?? "").join(" ");
    return `${t.name} ${t.email} ${subj}`.toLowerCase().includes(q);
  });

  const remove = async (t: Teacher) => {
    const fixed = data.groups.reduce((n, g) => n + g.curriculum.filter((c) => c.teacherId === t.id).length, 0);
    const ok = await confirm({
      title: `Delete ${t.name}?`,
      danger: true,
      confirmLabel: "Delete teacher",
      message: (
        <>
          {fixed > 0 && (
            <>
              They are explicitly assigned to <b>{fixed}</b> curriculum item(s); those will switch to automatic assignment.{" "}
            </>
          )}
          Lessons in existing schedules will be flagged until you regenerate.
        </>
      ),
    });
    if (!ok) return;
    dispatch({ type: "deleteTeacher", id: t.id });
    toast.success("Teacher deleted", t.name);
  };

  const counts = {
    all: data.teachers.length,
    "full-time": data.teachers.filter((t) => t.employment === "full-time").length,
    "part-time": data.teachers.filter((t) => t.employment === "part-time").length,
  };

  return (
    <>
      <PageHeader
        title="Teachers"
        description={
          active
            ? `Hours shown against the active schedule “${active.name}”.`
            : "Teachers, the subjects they teach and their working hours."
        }
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add teacher
          </Button>
        }
      />

      {data.teachers.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="No teachers yet"
          description="Add teachers with the subjects they can teach. Mark part-time teachers and their availability so their contracted hours are met."
          action={
            <Button onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> Add teacher
            </Button>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SearchInput value={query} onChange={setQuery} placeholder="Search by name or subject…" />
            <div className="flex rounded-lg bg-slate-100 p-1">
              {(["all", "full-time", "part-time"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-all",
                    filter === f ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700",
                  )}
                >
                  {f.replace("-", " ")} <span className="text-slate-400">{counts[f]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {list.map((t) => {
              const placed = hours?.get(t.id) ?? 0;
              const pct = Math.min(100, (placed / t.weeklyHours) * 100);
              const under = t.employment === "part-time" && hours && placed < t.weeklyHours;
              const over = hours && placed > t.weeklyHours;
              return (
                <Card key={t.id} className="flex flex-col gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-100 to-slate-200 text-sm font-semibold text-slate-700">
                      {t.name
                        .split(" ")
                        .map((p) => p[0])
                        .slice(0, 2)
                        .join("")
                        .toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-medium text-slate-900">{t.name}</p>
                        <Badge tone={t.employment === "full-time" ? "indigo" : "amber"}>
                          {t.employment === "full-time" ? "Full time" : "Part time"}
                        </Badge>
                      </div>
                      {t.email && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                          <Mail className="h-3 w-3" /> {t.email}
                        </p>
                      )}
                    </div>
                    <div className="flex">
                      <Button variant="ghost" size="icon" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => remove(t)} aria-label={`Delete ${t.name}`} className="hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {t.subjectIds.map((id) => {
                      const s = subjectById.get(id);
                      if (!s) return null;
                      return (
                        <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                          {s.name}
                        </span>
                      );
                    })}
                    {t.subjectIds.length === 0 && <Badge tone="red">No subjects</Badge>}
                  </div>

                  {t.employment === "part-time" && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {t.availability.days.map((d) => DAY_SHORT[d]).join(", ")} · {t.availability.start}–{t.availability.end}
                    </p>
                  )}

                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="text-slate-500">
                        {t.employment === "part-time" ? "Contracted" : "Max"} {t.weeklyHours} h/week
                      </span>
                      {hours && (
                        <span className={cn("font-medium", under ? "text-amber-600" : over ? "text-red-600" : "text-emerald-600")}>
                          {placed} h scheduled
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn("h-full rounded-full transition-all", under ? "bg-amber-400" : over ? "bg-red-500" : "bg-emerald-500")}
                        style={{ width: hours ? `${pct}%` : "0%" }}
                      />
                    </div>
                  </div>
                </Card>
              );
            })}
            {list.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">No teachers match your filters.</p>}
          </div>
        </>
      )}

      <TeacherForm
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        open={editing !== null}
        teacher={editing === "new" ? null : editing}
        onClose={() => {
          setEditing(null);
          clearEditParam();
        }}
      />
      {dialog}
    </>
  );
}
