"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { Lesson, Schedule } from "@/lib/types";
import { useLookups, useStore } from "@/lib/store";
import { Modal } from "@/components/ui/modal";
import { Button, Field, Select } from "@/components/ui/primitives";
import { DAY_NAMES, fromMinutes, periodTimes, sortedDays } from "@/lib/time";
import { slotStatuses } from "@/lib/schedule-helpers";
import { isPlaced } from "@/lib/conflicts";
import { readableText } from "@/lib/utils";

export function LessonDialog({
  lesson,
  schedule,
  conflicts,
  onClose,
  onApply,
}: {
  lesson: Lesson;
  schedule: Schedule;
  conflicts: string[];
  onClose: () => void;
  onApply: (l: Lesson) => void;
}) {
  const { data } = useStore();
  const { subjectById, groupById } = useLookups();
  const subject = subjectById.get(lesson.subjectId);
  const group = groupById.get(lesson.groupId);
  const placed = isPlaced(lesson, schedule);
  const [day, setDay] = useState<string>(placed ? String(lesson.day) : "");
  const [period, setPeriod] = useState<string>(placed ? String(lesson.period) : "0");
  const [teacherId, setTeacherId] = useState(lesson.teacherId ?? "");
  const times = periodTimes(schedule.time);
  const qualified = data.teachers.filter((t) => t.subjectIds.includes(lesson.subjectId) || t.id === lesson.teacherId);

  const target = useMemo(() => {
    if (day === "") return null;
    const probe = { ...lesson, teacherId: teacherId || null };
    return slotStatuses(probe, schedule, data.teachers).get(`${day}:${period}`) ?? null;
  }, [day, period, teacherId, lesson, schedule, data.teachers]);

  const apply = () => {
    onApply({
      ...lesson,
      teacherId: teacherId || null,
      day: day === "" ? null : Number(day),
      period: day === "" ? null : Number(period),
    });
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Lesson details"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={apply}>Apply</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-xl px-4 py-3" style={{ backgroundColor: subject?.color, color: readableText(subject?.color ?? "#94a3b8") }}>
          <p className="text-lg font-semibold">{subject?.name ?? "Unknown subject"}</p>
          <p className="text-sm opacity-90">{group ? `${group.grade} ${group.name}` : "Unknown group"}</p>
        </div>

        {conflicts.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-red-700">
              <AlertTriangle className="h-4 w-4" /> Current conflicts
            </p>
            <ul className="list-disc pl-5 text-xs text-red-700">
              {conflicts.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        <Field label="Teacher" htmlFor="ld-teacher">
          <Select id="ld-teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
            <option value="">No teacher</option>
            {qualified.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {t.employment === "part-time" ? " (part time)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day" htmlFor="ld-day">
            <Select id="ld-day" value={day} onChange={(e) => setDay(e.target.value)}>
              <option value="">Unplaced (tray)</option>
              {sortedDays(schedule.time.days).map((d) => (
                <option key={d} value={d}>
                  {DAY_NAMES[d]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Period" htmlFor="ld-period">
            <Select id="ld-period" value={period} onChange={(e) => setPeriod(e.target.value)} disabled={day === ""}>
              {times.map((t, i) => (
                <option key={i} value={i}>
                  P{i + 1} · {fromMinutes(t.start)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {target &&
          (target.ok ? (
            <p className="flex items-center gap-1.5 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> This slot is free of conflicts.
            </p>
          ) : (
            <p className="flex items-start gap-1.5 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {target.reasons.join(" · ")}. You can still apply it — it will be marked as a conflict.
            </p>
          ))}
      </div>
    </Modal>
  );
}
