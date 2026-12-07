"use client";

import { useDraggable } from "@dnd-kit/core";
import { AlertTriangle, GripVertical } from "lucide-react";
import type { Lesson, Subject } from "@/lib/types";
import { cn, readableText, tint } from "@/lib/utils";

export interface LessonCardProps {
  lesson: Lesson;
  subject: Subject | undefined;
  secondary: string;
  conflicts?: string[];
  onClick?: () => void;
  compact?: boolean;
  overlay?: boolean;
}

export function LessonCardView({ subject, secondary, conflicts, compact, overlay, dragging }: LessonCardProps & { dragging?: boolean }) {
  const color = subject?.color ?? "#94a3b8";
  const hasConflict = !!conflicts?.length;
  return (
    <div
      className={cn(
        "group/card relative flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border-l-4 px-2 py-1.5 text-left transition-shadow select-none",
        overlay ? "rotate-2 cursor-grabbing shadow-xl ring-2 ring-indigo-400" : "cursor-grab shadow-sm hover:shadow-md",
        hasConflict && "ring-2 ring-red-500 ring-offset-1",
        dragging && "opacity-30",
      )}
      style={{ backgroundColor: tint(color, 0.82), borderLeftColor: color }}
    >
      <div className="flex items-start gap-1">
        <p className={cn("min-w-0 flex-1 truncate font-semibold text-slate-900", compact ? "text-xs" : "text-[13px] leading-tight")}>
          {subject?.name ?? "Unknown subject"}
        </p>
        {hasConflict ? (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" aria-label="Conflict" />
        ) : (
          <GripVertical className="h-3.5 w-3.5 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover/card:opacity-100" />
        )}
      </div>
      <p className="truncate text-[11px] text-slate-600">{secondary}</p>
      {subject?.code && !compact && (
        <span
          className="absolute right-1 bottom-1 rounded px-1 text-[9px] font-bold opacity-80"
          style={{ backgroundColor: color, color: readableText(color) }}
        >
          {subject.code}
        </span>
      )}
    </div>
  );
}

export function DraggableLesson(props: LessonCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `lesson:${props.lesson.id}`,
    data: { type: "lesson", lessonId: props.lesson.id },
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onClick={props.onClick}
      title={props.conflicts?.length ? props.conflicts.join("\n") : "Drag to move · click for details"}
      className="block h-full min-h-[3.25rem] w-full touch-manipulation rounded-lg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-500"
    >
      <LessonCardView {...props} dragging={isDragging} />
    </button>
  );
}
