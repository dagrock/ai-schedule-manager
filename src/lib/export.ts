import Papa from "papaparse";
import type { Group, Lesson, Schedule, Subject, Teacher } from "./types";
import { buildTimeline, DAY_NAMES, fromMinutes, sortedDays } from "./time";
import { isPlaced } from "./conflicts";
import { downloadBlob, hexToRgb, slugify, tint } from "./utils";

export type ViewMode = "group" | "teacher";

export interface ExportCtx {
  schedule: Schedule;
  subjects: Subject[];
  teachers: Teacher[];
  groups: Group[];
  schoolName: string;
}

interface Entity {
  id: string;
  title: string;
  filter: (l: Lesson) => boolean;
  /** text shown under the subject name */
  secondary: (l: Lesson) => string;
}

export function entitiesFor(mode: ViewMode, ctx: ExportCtx, onlyId?: string): Entity[] {
  const teacherName = (id: string | null) => ctx.teachers.find((t) => t.id === id)?.name ?? "No teacher";
  const groupName = (id: string) => {
    const g = ctx.groups.find((g) => g.id === id);
    return g ? `${g.grade} ${g.name}` : "Unknown group";
  };
  if (mode === "group")
    return sortGroups(ctx.groups)
      .filter((g) => !onlyId || g.id === onlyId)
      .map((g) => ({
        id: g.id,
        title: `${g.grade} ${g.name}`,
        filter: (l) => l.groupId === g.id,
        secondary: (l) => teacherName(l.teacherId),
      }));
  return [...ctx.teachers]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((t) => !onlyId || t.id === onlyId)
    .map((t) => ({
      id: t.id,
      title: t.name,
      filter: (l) => l.teacherId === t.id,
      secondary: (l) => groupName(l.groupId),
    }));
}

export function sortGroups(groups: Group[]) {
  return [...groups].sort(
    (a, b) =>
      a.grade.localeCompare(b.grade, undefined, { numeric: true }) || a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}

/** Rows of [time, ...days] for one entity's timetable. */
function gridRows(entity: Entity, ctx: ExportCtx) {
  const { schedule } = ctx;
  const days = sortedDays(schedule.time.days);
  const subj = new Map(ctx.subjects.map((s) => [s.id, s]));
  const lessons = schedule.lessons.filter((l) => entity.filter(l) && isPlaced(l, schedule));
  return buildTimeline(schedule.time).map((row) => {
    const time = `${fromMinutes(row.start)}-${fromMinutes(row.end)}`;
    if (row.kind === "recess") return { kind: "recess" as const, time, label: row.recess.label, cells: [] };
    const cells = days.map((d) => {
      const here = lessons.filter((l) => l.day === d && l.period === row.index);
      return here.map((l) => ({ subject: subj.get(l.subjectId), text: `${subj.get(l.subjectId)?.name ?? "?"} (${entity.secondary(l)})` }));
    });
    return { kind: "period" as const, time, label: `P${row.index + 1}`, cells };
  });
}

// ---------------- CSV ----------------
export function exportGridCsv(mode: ViewMode, ctx: ExportCtx, onlyId?: string) {
  const days = sortedDays(ctx.schedule.time.days);
  const out: string[][] = [];
  for (const e of entitiesFor(mode, ctx, onlyId)) {
    if (out.length) out.push([]);
    out.push([e.title]);
    out.push(["Period", "Time", ...days.map((d) => DAY_NAMES[d])]);
    for (const r of gridRows(e, ctx)) {
      if (r.kind === "recess") out.push([r.label, r.time, ...days.map(() => r.label)]);
      else out.push([r.label, r.time, ...r.cells.map((c) => c.map((x) => x.text).join(" / "))]);
    }
  }
  const name = onlyId ? entitiesFor(mode, ctx, onlyId)[0]?.title ?? "timetable" : mode === "group" ? "all-groups" : "all-teachers";
  save(Papa.unparse(out), `${slugify(ctx.schedule.name)}-${slugify(name)}.csv`);
}

export function exportListCsv(ctx: ExportCtx) {
  const { schedule } = ctx;
  const timeline = buildTimeline(schedule.time).filter((r) => r.kind === "period");
  const groupOrder = new Map(sortGroups(ctx.groups).map((g, i) => [g.id, i]));
  const key = (l: Lesson) => (isPlaced(l, schedule) ? l.day! * 100 + l.period! : 1e6);
  const ordered = [...schedule.lessons].sort(
    (a, b) => (groupOrder.get(a.groupId) ?? 1e6) - (groupOrder.get(b.groupId) ?? 1e6) || key(a) - key(b),
  );
  const rows = ordered.map((l) => {
    const g = ctx.groups.find((g) => g.id === l.groupId);
    const t = ctx.teachers.find((t) => t.id === l.teacherId);
    const s = ctx.subjects.find((s) => s.id === l.subjectId);
    const placed = isPlaced(l, schedule);
    const tr = placed ? timeline[l.period!] : null;
    return {
      Grade: g?.grade ?? "",
      Group: g?.name ?? "",
      Day: placed ? DAY_NAMES[l.day!] : "Unplaced",
      Period: placed ? l.period! + 1 : "",
      Start: tr ? fromMinutes(tr.start) : "",
      End: tr ? fromMinutes(tr.end) : "",
      Subject: s?.name ?? "",
      "Subject code": s?.code ?? "",
      Teacher: t?.name ?? "",
    };
  });
  save(Papa.unparse(rows), `${slugify(schedule.name)}-lessons.csv`);
}

function save(csv: string, filename: string) {
  // BOM so Excel opens UTF-8 accents correctly.
  downloadBlob(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }), filename);
}

// ---------------- PDF ----------------
export async function exportPdf(mode: ViewMode, ctx: ExportCtx, onlyId?: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const days = sortedDays(ctx.schedule.time.days);
  const entities = entitiesFor(mode, ctx, onlyId);
  const pageW = doc.internal.pageSize.getWidth();
  const generated = new Date().toLocaleDateString();

  entities.forEach((e, i) => {
    if (i > 0) doc.addPage();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text(e.title, 40, 48);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`${ctx.schoolName} · ${ctx.schedule.name} · ${mode === "group" ? "Group timetable" : "Teacher timetable"}`, 40, 66);
    doc.text(`Generated ${generated}`, pageW - 40, 66, { align: "right" });

    const rows = gridRows(e, ctx);
    const body = rows.map((r) => {
      if (r.kind === "recess")
        return [
          { content: r.time, styles: { fillColor: [254, 243, 199] as [number, number, number], textColor: [146, 64, 14] as [number, number, number], fontSize: 8 } },
          {
            content: r.label,
            colSpan: days.length,
            styles: { halign: "center" as const, fillColor: [254, 243, 199] as [number, number, number], textColor: [146, 64, 14] as [number, number, number], fontStyle: "bold" as const },
          },
        ];
      return [
        { content: `${r.label}\n${r.time}`, styles: { fontStyle: "bold" as const, textColor: [51, 65, 85] as [number, number, number], fontSize: 8 } },
        ...r.cells.map((c) => {
          if (!c.length) return { content: "" };
          const color = c[0].subject?.color ?? "#94a3b8";
          return {
            content: c.map((x) => x.text.replace(" (", "\n(")).join("\n— conflict —\n"),
            styles: {
              fillColor: hexToRgb(tint(color, 0.78)),
              textColor: [15, 23, 42] as [number, number, number],
              lineColor: c.length > 1 ? ([220, 38, 38] as [number, number, number]) : hexToRgb(tint(color, 0.4)),
              lineWidth: c.length > 1 ? 1.5 : 0.5,
            },
          };
        }),
      ];
    });

    autoTable(doc, {
      startY: 80,
      head: [["", ...days.map((d) => DAY_NAMES[d])]],
      body,
      theme: "grid",
      margin: { left: 40, right: 40 },
      styles: { fontSize: 9, cellPadding: 5, valign: "middle", halign: "center", lineColor: [226, 232, 240], lineWidth: 0.5, overflow: "linebreak" },
      headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: "bold" },
      columnStyles: { 0: { cellWidth: 70, halign: "left" } },
    });
  });

  if (!entities.length) doc.text("Nothing to export.", 40, 48);
  const name = onlyId ? entities[0]?.title ?? "timetable" : mode === "group" ? "all-groups" : "all-teachers";
  doc.save(`${slugify(ctx.schedule.name)}-${slugify(name)}.pdf`);
}
