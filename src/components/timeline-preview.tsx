import type { TimeConfig } from "@/lib/types";
import { buildTimeline, fromMinutes } from "@/lib/time";
import { Coffee } from "lucide-react";

export function TimelinePreview({ time }: { time: TimeConfig }) {
  const rows = buildTimeline(time);
  return (
    <ol className="flex flex-col gap-1.5">
      {rows.map((r) =>
        r.kind === "period" ? (
          <li key={`p${r.index}`} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <span className="w-16 font-medium text-slate-900">Period {r.index + 1}</span>
            <span className="text-slate-500 tabular-nums">
              {fromMinutes(r.start)} – {fromMinutes(r.end)}
            </span>
          </li>
        ) : (
          <li key={r.recess.id} className="flex items-center gap-3 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-1.5 text-sm text-amber-800">
            <Coffee className="h-4 w-4" />
            <span className="font-medium">{r.recess.label}</span>
            <span className="tabular-nums">
              {fromMinutes(r.start)} – {fromMinutes(r.end)} · {r.recess.durationMinutes} min
            </span>
          </li>
        ),
      )}
    </ol>
  );
}
