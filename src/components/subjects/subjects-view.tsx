"use client";

import { useMemo, useState } from "react";
import { BookOpen, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Subject } from "@/lib/types";
import { Badge, Button, Card, EmptyState, PageHeader, SearchInput } from "@/components/ui/primitives";
import { useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { readableText } from "@/lib/utils";
import { SubjectForm } from "./subject-form";
import { CsvImport } from "./csv-import";

export function SubjectsView() {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Subject | "new" | null>(null);
  const [importing, setImporting] = useState(false);

  const usage = useMemo(() => {
    const m = new Map<string, { teachers: number; hours: number; groups: number }>();
    for (const s of data.subjects) m.set(s.id, { teachers: 0, hours: 0, groups: 0 });
    for (const t of data.teachers) for (const id of t.subjectIds) if (m.has(id)) m.get(id)!.teachers++;
    for (const g of data.groups)
      for (const c of g.curriculum)
        if (m.has(c.subjectId)) {
          m.get(c.subjectId)!.hours += c.hoursPerWeek;
          m.get(c.subjectId)!.groups++;
        }
    return m;
  }, [data]);

  const list = data.subjects.filter((s) =>
    `${s.name} ${s.code}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const remove = async (s: Subject) => {
    const u = usage.get(s.id)!;
    const ok = await confirm({
      title: `Delete ${s.name}?`,
      danger: true,
      confirmLabel: "Delete subject",
      message:
        u.teachers || u.groups ? (
          <>
            This subject is taught by <b>{u.teachers}</b> teacher(s) and is part of <b>{u.groups}</b> group curriculum(s).
            It will be removed from all of them. Existing schedules keep their lessons until regenerated.
          </>
        ) : (
          "This action cannot be undone."
        ),
    });
    if (!ok) return;
    dispatch({ type: "deleteSubject", id: s.id });
    toast.success("Subject deleted", s.name);
  };

  return (
    <>
      <PageHeader
        title="Subjects"
        description="Subjects taught at the school. Colors are used across every schedule for quick recognition."
        actions={
          <>
            <Button variant="outline" onClick={() => setImporting(true)}>
              <Upload className="h-4 w-4" /> Import CSV
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" /> Add subject
            </Button>
          </>
        }
      />

      {data.subjects.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No subjects yet"
          description="Add the subjects taught at your school one by one, or import them all at once from a CSV file."
          action={
            <>
              <Button variant="outline" onClick={() => setImporting(true)}>
                <Upload className="h-4 w-4" /> Import CSV
              </Button>
              <Button onClick={() => setEditing("new")}>
                <Plus className="h-4 w-4" /> Add subject
              </Button>
            </>
          }
        />
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Search subjects…" />
            <p className="hidden text-sm text-slate-500 sm:block">{data.subjects.length} subjects</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {list.map((s) => {
              const u = usage.get(s.id)!;
              return (
                <Card key={s.id} className="group flex items-center gap-4 p-4 transition-shadow hover:shadow-md">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                    style={{ backgroundColor: s.color, color: readableText(s.color) }}
                  >
                    {s.code || s.name.slice(0, 3).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{s.name}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone={u.teachers ? "slate" : "amber"}>{u.teachers} teacher{u.teachers === 1 ? "" : "s"}</Badge>
                      <Badge>{u.hours} h/week</Badge>
                    </div>
                  </div>
                  <div className="flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    <Button variant="ghost" size="icon" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => remove(s)} aria-label={`Delete ${s.name}`} className="hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              );
            })}
            {list.length === 0 && <p className="col-span-full py-10 text-center text-sm text-slate-500">No subjects match “{query}”.</p>}
          </div>
        </>
      )}

      <SubjectForm
        key={editing === "new" ? "new" : editing?.id ?? "closed"}
        open={editing !== null}
        subject={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
      />
      <CsvImport open={importing} onClose={() => setImporting(false)} />
      {dialog}
    </>
  );
}
