"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { Conflict, Lesson, Schedule, Teacher } from "@/lib/types";
import { Card } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { isSplit, type SubjectTeachers } from "@/lib/schedule-helpers";

const KIND_LABEL: Record<Conflict["kind"], string> = {
  "group-overlap": "Group overlap",
  "teacher-overlap": "Teacher double-booked",
  "teacher-unavailable": "Outside availability",
  "teacher-unqualified": "Unqualified teacher",
  "missing-teacher": "Missing teacher",
};

export function SidePanels({
  schedule,
  conflicts,
  teachers,
  placedHours,
  sharing,
  groupName,
  subjectName,
  teacherName,
  onJump,
}: {
  schedule: Schedule;
  conflicts: Conflict[];
  teachers: Teacher[];
  placedHours: Map<string, number>;
  /** Teachers per group and subject; split entries are listed under each teacher. */
  sharing: SubjectTeachers[];
  groupName: (id: string) => string;
  subjectName: (id: string) => string;
  teacherName: (id: string) => string;
  onJump: (lesson: Lesson) => void;
}) {
  const [tab, setTab] = useState<"issues" | "hours">("issues");
  const lessonById = new Map(schedule.lessons.map((l) => [l.id, l]));
  const issueCount = conflicts.length + schedule.warnings.length;
  const splits = sharing.filter(isSplit);

  return (
    <Card className="overflow-hidden">
      <div className="flex border-b border-slate-100">
        {(
          [
            ["issues", `Issues${issueCount ? ` (${issueCount})` : ""}`],
            ["hours", "Teacher hours"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn(
              "flex-1 border-b-2 px-4 py-3 text-sm font-medium transition-colors",
              tab === k ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-700",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="max-h-[32rem] overflow-y-auto p-4">
        {tab === "issues" ? (
          <div className="flex flex-col gap-3">
            {conflicts.length === 0 ? (
              <p className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> No conflicts in this schedule.
              </p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {conflicts.map((c, i) => (
                  <li key={i}>
                    <button
                      onClick={() => {
                        const l = lessonById.get(c.lessonIds[0]);
                        if (l) onJump(l);
                      }}
                      className="flex w-full items-start gap-2 rounded-lg border border-red-100 bg-red-50/60 px-3 py-2 text-left hover:bg-red-50"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      <span>
                        <span className="block text-[11px] font-semibold tracking-wide text-red-600 uppercase">{KIND_LABEL[c.kind]}</span>
                        <span className="text-sm text-slate-700">{c.message}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {schedule.warnings.length > 0 && (
              <div>
                <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Generator notes</p>
                <ul className="flex flex-col gap-1.5">
                  {schedule.warnings.map((w, i) => (
                    <li key={i} className="flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      <Info className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {[...teachers]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((t) => {
                const h = placedHours.get(t.id) ?? 0;
                const short = t.employment === "part-time" && h < t.weeklyHours;
                const over = h > t.weeklyHours;
                return (
                  <li key={t.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="truncate text-slate-700">
                        {t.name}
                        {t.employment === "part-time" && <span className="ml-1.5 text-[10px] font-semibold text-amber-600 uppercase">PT</span>}
                      </span>
                      <span className={cn("shrink-0 text-xs font-medium tabular-nums", short ? "text-amber-600" : over ? "text-red-600" : "text-slate-500")}>
                        {h} / {t.weeklyHours} h
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn("h-full rounded-full", short ? "bg-amber-400" : over ? "bg-red-500" : "bg-emerald-500")}
                        style={{ width: `${Math.min(100, (h / t.weeklyHours) * 100)}%` }}
                      />
                    </div>
                    {splits
                      .filter((s) => s.teachers.some((x) => x.teacherId === t.id))
                      .map((s) => {
                        const mine = s.teachers.find((x) => x.teacherId === t.id)!.hours;
                        const others = s.teachers.filter((x) => x.teacherId && x.teacherId !== t.id).map((x) => teacherName(x.teacherId!));
                        return (
                          <p key={`${s.groupId}|${s.subjectId}`} className="mt-1 text-xs text-slate-500">
                            <span className="font-semibold text-indigo-600">Split</span> · {groupName(s.groupId)} {subjectName(s.subjectId)}: {mine} of {s.total} h,
                            with {others.join(", ")}
                          </p>
                        );
                      })}
                  </li>
                );
              })}
          </ul>
        )}
      </div>
    </Card>
  );
}
