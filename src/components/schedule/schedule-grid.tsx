"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Coffee, GripHorizontal, Pencil, Wand2 } from "lucide-react";
import type { Lesson, Recess, Schedule, Subject } from "@/lib/types";
import { buildTimeline, DAY_NAMES, DAY_SHORT, fromMinutes, sortedDays } from "@/lib/time";
import type { SlotStatus } from "@/lib/schedule-helpers";
import { cn } from "@/lib/utils";
import { DraggableLesson } from "./lesson-card";

export interface GridProps {
  schedule: Schedule;
  lessons: Lesson[]; // lessons belonging to the current entity (already filtered, placed only)
  subjectById: Map<string, Subject>;
  secondary: (l: Lesson) => string;
  conflictsByLesson: Map<string, string[]>;
  /** Status of each slot for the lesson being dragged. */
  dragStatus: Map<string, SlotStatus> | null;
  draggingRecess: boolean;
  /** Slots where the viewed teacher is unavailable (teacher view). */
  unavailable?: Set<string>;
  onLessonClick: (l: Lesson) => void;
  onRecessClick: (r: Recess) => void;
}

function Cell({
  day,
  period,
  status,
  unavailable,
  children,
}: {
  day: number;
  period: number;
  status: SlotStatus | undefined;
  unavailable: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `cell:${day}:${period}`, data: { type: "cell", day, period } });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "relative flex min-h-[4rem] flex-col gap-1 rounded-lg border p-1 transition-colors",
        unavailable ? "unavailable-stripes border-slate-200 bg-slate-50" : "border-slate-200/80 bg-white",
        status && (status.ok ? "border-emerald-200 bg-emerald-50/70" : "border-red-100 bg-red-50/50"),
        isOver && status?.ok && "border-emerald-400 bg-emerald-100 ring-2 ring-emerald-300",
        isOver && status && !status.ok && "border-red-400 bg-red-100 ring-2 ring-red-300",
      )}
      title={status && !status.ok ? status.reasons.join(" · ") : undefined}
    >
      {children}
      {isOver && status && !status.ok && (
        <span className="pointer-events-none absolute inset-x-1 bottom-1 truncate rounded bg-red-600 px-1 text-[10px] font-medium text-white">
          {status.reasons[0]}
        </span>
      )}
    </div>
  );
}

function Gap({ after, active }: { after: number; active: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `gap:${after}`, data: { type: "gap", after }, disabled: !active });
  if (!active) return null;
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "my-0.5 flex h-7 items-center justify-center rounded-lg border-2 border-dashed text-xs font-medium transition-colors",
        isOver ? "border-amber-500 bg-amber-100 text-amber-800" : "border-amber-200 text-amber-500",
      )}
    >
      Place break after period {after}
    </div>
  );
}

function RecessRow({ row, days, onClick }: { row: { recess: Recess; start: number; end: number }; days: number; onClick: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `recess:${row.recess.id}`,
    data: { type: "recess", recessId: row.recess.id },
  });
  return (
    <div
      className={cn("grid gap-1.5", isDragging && "opacity-40")}
      style={{ gridTemplateColumns: `5.5rem repeat(${days}, minmax(7.5rem, 1fr))` }}
    >
      <div className="flex flex-col justify-center px-1 text-[11px] text-amber-700 tabular-nums">
        {fromMinutes(row.start)}
        <span className="text-amber-500">{fromMinutes(row.end)}</span>
      </div>
      <div
        className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-sm text-amber-800"
        style={{ gridColumn: `span ${days}` }}
      >
        <button
          ref={setNodeRef}
          type="button"
          {...listeners}
          {...attributes}
          className="flex cursor-grab touch-manipulation items-center gap-1 rounded-md px-1.5 py-0.5 text-amber-600 hover:bg-amber-100 active:cursor-grabbing"
          aria-label={`Drag ${row.recess.label} to another position`}
          title="Drag to move this break"
        >
          <GripHorizontal className="h-4 w-4" />
        </button>
        <Coffee className="h-4 w-4" />
        <span className="font-medium">{row.recess.label}</span>
        <span className="text-xs text-amber-600">{row.recess.durationMinutes} min</span>
        <button
          type="button"
          onClick={onClick}
          className="ml-auto rounded-md p-1 text-amber-600 hover:bg-amber-100"
          aria-label={`Edit ${row.recess.label}`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ScheduleGrid(props: GridProps) {
  const { schedule, lessons, subjectById, secondary, conflictsByLesson, dragStatus, draggingRecess, unavailable } = props;
  const days = sortedDays(schedule.time.days);
  const timeline = buildTimeline(schedule.time);
  const cols = `5.5rem repeat(${days.length}, minmax(7.5rem, 1fr))`;
  const bySlot = new Map<string, Lesson[]>();
  for (const l of lessons) {
    const k = `${l.day}:${l.period}`;
    bySlot.set(k, [...(bySlot.get(k) ?? []), l]);
  }

  return (
    <div className="scroll-thin overflow-x-auto pb-2">
      <div className="flex min-w-fit flex-col gap-1.5" style={{ minWidth: `${5.5 * 16 + days.length * 124}px` }}>
        <div className="sticky top-0 z-10 grid gap-1.5 bg-white/95 pb-1 backdrop-blur" style={{ gridTemplateColumns: cols }}>
          <div />
          {days.map((d) => (
            <div key={d} className="rounded-lg bg-slate-50 py-2 text-center text-sm font-semibold text-slate-700">
              <span className="hidden md:inline">{DAY_NAMES[d]}</span>
              <span className="md:hidden">{DAY_SHORT[d]}</span>
            </div>
          ))}
        </div>

        {timeline.map((row) => {
          if (row.kind === "recess")
            return <RecessRow key={row.recess.id} row={row} days={days.length} onClick={() => props.onRecessClick(row.recess)} />;
          const isLast = row.index === schedule.time.periodsPerDay - 1;
          return (
            <div key={`p${row.index}`}>
              <div className="grid gap-1.5" style={{ gridTemplateColumns: cols }}>
                <div className="flex flex-col justify-center px-1">
                  <span className="text-sm font-semibold text-slate-800">P{row.index + 1}</span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {fromMinutes(row.start)}–{fromMinutes(row.end)}
                  </span>
                </div>
                {days.map((d) => {
                  const k = `${d}:${row.index}`;
                  const here = bySlot.get(k) ?? [];
                  return (
                    <Cell key={k} day={d} period={row.index} status={dragStatus?.get(k)} unavailable={!!unavailable?.has(k)}>
                      {here.map((l) => (
                        <DraggableLesson
                          key={l.id}
                          lesson={l}
                          subject={subjectById.get(l.subjectId)}
                          secondary={secondary(l)}
                          conflicts={conflictsByLesson.get(l.id)}
                          compact={here.length > 1}
                          onClick={() => props.onLessonClick(l)}
                        />
                      ))}
                    </Cell>
                  );
                })}
              </div>
              {!isLast && <Gap after={row.index + 1} active={draggingRecess} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function UnplacedTray({
  lessons,
  subjectById,
  secondary,
  onLessonClick,
  active,
  totalUnplaced,
  onPlaceAll,
}: {
  lessons: Lesson[];
  subjectById: Map<string, Subject>;
  secondary: (l: Lesson) => string;
  onLessonClick: (l: Lesson) => void;
  active: boolean;
  /** Unplaced lessons in the whole option, not only this view. */
  totalUnplaced: number;
  onPlaceAll: () => void;
}) {
  const elsewhere = totalUnplaced - lessons.length;
  const { setNodeRef, isOver } = useDroppable({ id: "tray", data: { type: "tray" } });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "rounded-xl border-2 border-dashed p-3 transition-colors",
        isOver ? "border-indigo-400 bg-indigo-50" : active ? "border-indigo-200 bg-indigo-50/30" : "border-slate-200 bg-slate-50/50",
      )}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Unplaced lessons <span className="text-slate-400">({lessons.length})</span>
          {elsewhere > 0 && <span className="ml-1 font-normal tracking-normal text-slate-400 normal-case">· {elsewhere} more in other views</span>}
        </p>
        {totalUnplaced > 0 && !active && (
          <button
            type="button"
            onClick={onPlaceAll}
            className="flex items-center gap-1.5 rounded-md bg-white px-2 py-1 text-xs font-medium text-indigo-700 shadow-sm ring-1 ring-indigo-200 hover:bg-indigo-50"
            title="Put every unplaced lesson of this option on a free slot, without creating conflicts"
          >
            <Wand2 className="h-3.5 w-3.5" /> Place all unplaced ({totalUnplaced})
          </button>
        )}
      </div>
      {lessons.length === 0 ? (
        <p className="text-xs text-slate-400">{active ? "Drop here to remove a lesson from the grid" : "Every lesson in this view is on the grid."}</p>
      ) : (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {lessons.map((l) => (
            <DraggableLesson key={l.id} lesson={l} subject={subjectById.get(l.subjectId)} secondary={secondary(l)} onClick={() => onLessonClick(l)} compact />
          ))}
        </div>
      )}
    </div>
  );
}
