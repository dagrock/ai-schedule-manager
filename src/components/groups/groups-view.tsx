"use client";

import { useMemo, useState } from "react";
import { Copy, GraduationCap, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import type { Group } from "@/lib/types";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { cn, uid } from "@/lib/utils";
import { useEditParam } from "@/lib/use-edit-param";
import { GroupForm } from "./group-form";
import { GradeForm } from "./grade-form";

export function GroupsView() {
  const { data, dispatch } = useStore();
  const { subjectById, teacherById } = useLookups();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { editId, clear: clearEditParam } = useEditParam();
  const [editing, setEditing] = useState<{ group: Group | null; grade?: string } | null>(() => {
    const group = data.groups.find((g) => g.id === editId);
    return group ? { group } : null;
  });
  const [addingGrade, setAddingGrade] = useState(false);
  const slots = data.settings.time.days.length * data.settings.time.periodsPerDay;

  const grades = useMemo(() => {
    const m = new Map<string, Group[]>();
    for (const g of data.groups) m.set(g.grade, [...(m.get(g.grade) ?? []), g]);
    return Array.from(m.entries())
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([grade, groups]) => [grade, groups.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))] as const);
  }, [data.groups]);

  const duplicate = (g: Group) => {
    const taken = new Set(data.groups.filter((x) => x.grade === g.grade).map((x) => x.name));
    let name = g.name + " copy";
    for (const L of "ABCDEFGHIJKLMNOPQRSTUVWXYZ")
      if (!taken.has(L)) {
        name = L;
        break;
      }
    dispatch({
      type: "upsertGroup",
      group: { ...g, id: uid("g"), name, curriculum: g.curriculum.map((c) => ({ ...c, id: uid("c") })) },
    });
    toast.success("Group duplicated", `${g.grade} ${name}`);
  };

  const remove = async (g: Group) => {
    const ok = await confirm({
      title: `Delete ${g.grade} ${g.name}?`,
      danger: true,
      confirmLabel: "Delete group",
      message: "The group and its curriculum will be removed. Existing schedules will flag its lessons until regenerated.",
    });
    if (!ok) return;
    dispatch({ type: "deleteGroup", id: g.id });
    toast.success("Group deleted", `${g.grade} ${g.name}`);
  };

  return (
    <>
      <PageHeader
        title="Grades & Groups"
        description="Each group has its own curriculum: subjects and weekly hours. Teachers are auto-assigned unless you fix one."
        actions={
          <>
            <Button variant="outline" onClick={() => setAddingGrade(true)}>
              <Layers className="h-4 w-4" /> Add grade
            </Button>
            <Button onClick={() => setEditing({ group: null })}>
              <Plus className="h-4 w-4" /> Add group
            </Button>
          </>
        }
      />

      {data.groups.length === 0 ? (
        <EmptyState
          icon={<GraduationCap className="h-6 w-6" />}
          title="No grades or groups yet"
          description="Create a grade with several groups at once, then set each group's subjects and weekly hours."
          action={
            <Button onClick={() => setAddingGrade(true)}>
              <Layers className="h-4 w-4" /> Add grade
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-8">
          {grades.map(([grade, groups]) => (
            <section key={grade}>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">
                  {grade} <Badge>{groups.length}</Badge>
                </h2>
                <Button size="sm" variant="ghost" onClick={() => setEditing({ group: null, grade })}>
                  <Plus className="h-4 w-4" /> Group
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {groups.map((g) => {
                  const total = g.curriculum.reduce((s, c) => s + c.hoursPerWeek, 0);
                  return (
                    <Card key={g.id} className="flex flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {g.grade} {g.name}
                          </p>
                          <p className={cn("text-xs", total > slots ? "font-medium text-red-600" : "text-slate-500")}>
                            {g.curriculum.length} subjects · {total}/{slots} periods
                          </p>
                        </div>
                        <div className="flex">
                          <Button variant="ghost" size="icon" onClick={() => setEditing({ group: g })} aria-label={`Edit ${g.grade} ${g.name}`}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => duplicate(g)} aria-label={`Duplicate ${g.grade} ${g.name}`}>
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => remove(g)} aria-label={`Delete ${g.grade} ${g.name}`} className="hover:text-red-600">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                      {/* Stacked bar of hours per subject */}
                      <div className="my-3 flex h-2 overflow-hidden rounded-full bg-slate-100">
                        {g.curriculum.map((c) => (
                          <div
                            key={c.id}
                            style={{ width: `${(c.hoursPerWeek / Math.max(slots, total)) * 100}%`, backgroundColor: subjectById.get(c.subjectId)?.color }}
                            title={`${subjectById.get(c.subjectId)?.name}: ${c.hoursPerWeek} h`}
                          />
                        ))}
                      </div>
                      <ul className="flex flex-col gap-1 text-sm">
                        {g.curriculum.map((c) => {
                          const s = subjectById.get(c.subjectId);
                          const t = c.teacherId ? teacherById.get(c.teacherId) : null;
                          return (
                            <li key={c.id} className="flex items-center gap-2">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s?.color }} />
                              <span className="min-w-0 flex-1 truncate text-slate-700">{s?.name ?? "Unknown subject"}</span>
                              {t && <span className="truncate text-xs text-indigo-600">{t.name}</span>}
                              <span className="w-10 text-right text-xs font-medium text-slate-500 tabular-nums">{c.hoursPerWeek} h</span>
                            </li>
                          );
                        })}
                        {g.curriculum.length === 0 && <li className="text-xs text-amber-600">No subjects — edit to add the curriculum.</li>}
                      </ul>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <GroupForm
        key={editing ? editing.group?.id ?? `new-${editing.grade ?? ""}` : "closed"}
        open={editing !== null}
        group={editing?.group ?? null}
        defaultGrade={editing?.grade}
        onClose={() => {
          setEditing(null);
          clearEditParam();
        }}
      />
      <GradeForm open={addingGrade} onClose={() => setAddingGrade(false)} />
      {dialog}
    </>
  );
}
