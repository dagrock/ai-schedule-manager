import type { DayIndex, Recess, TimeConfig } from "./types";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type TimelineRow =
  | { kind: "period"; index: number; start: number; end: number }
  | { kind: "recess"; recess: Recess; start: number; end: number };

/**
 * Builds the daily timeline (periods interleaved with recesses).
 * Passing time is added between two consecutive classes, not around recesses.
 */
export function buildTimeline(time: TimeConfig): TimelineRow[] {
  const rows: TimelineRow[] = [];
  let t = toMinutes(time.startTime);
  const recessesByPeriod = new Map<number, Recess[]>();
  for (const r of time.recesses) {
    const list = recessesByPeriod.get(r.afterPeriod) ?? [];
    list.push(r);
    recessesByPeriod.set(r.afterPeriod, list);
  }
  for (let p = 0; p < time.periodsPerDay; p++) {
    rows.push({ kind: "period", index: p, start: t, end: t + time.periodMinutes });
    t += time.periodMinutes;
    const recesses = recessesByPeriod.get(p + 1);
    if (recesses?.length) {
      for (const r of recesses) {
        rows.push({ kind: "recess", recess: r, start: t, end: t + r.durationMinutes });
        t += r.durationMinutes;
      }
    } else if (p < time.periodsPerDay - 1) {
      t += time.passingMinutes;
    }
  }
  return rows;
}

export function periodTimes(time: TimeConfig): { start: number; end: number }[] {
  return buildTimeline(time)
    .filter((r): r is Extract<TimelineRow, { kind: "period" }> => r.kind === "period")
    .map((r) => ({ start: r.start, end: r.end }));
}

export function dayEnd(time: TimeConfig): number {
  const rows = buildTimeline(time);
  return rows.length ? rows[rows.length - 1].end : toMinutes(time.startTime);
}

export function sortedDays(days: DayIndex[]): DayIndex[] {
  return [...days].sort((a, b) => a - b);
}
