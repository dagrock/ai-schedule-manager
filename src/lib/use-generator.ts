"use client";

import { useMemo, useState } from "react";
import { checkFeasibility } from "./feasibility";
import { useStore } from "./store";
import { generateSchedule, settingsHashOf, sourceHashOf } from "./scheduler";
import type { Schedule } from "./types";
import { uid } from "./utils";

/** Wraps the (synchronous) generator with a loading state so the UI can show progress. */
export function useGenerator() {
  const { data } = useStore();
  const [generating, setGenerating] = useState(false);

  const generate = async (opts: { name: string; base?: Schedule }): Promise<{ schedule: Schedule; unplaced: number }> => {
    setGenerating(true);
    try {
      // Let React paint the loading state before the CPU-bound work.
      await new Promise((r) => setTimeout(r, 60));
      const seed = Math.floor(Math.random() * 2 ** 31);
      const time = data.settings.time;
      const result = generateSchedule({ subjects: data.subjects, teachers: data.teachers, groups: data.groups, time, seed });
      const now = Date.now();
      const schedule: Schedule = {
        id: opts.base?.id ?? uid("sch"),
        name: opts.name,
        createdAt: opts.base?.createdAt ?? now,
        updatedAt: now,
        seed,
        time: structuredClone(time),
        lessons: result.lessons,
        sourceHash: sourceHashOf(data.subjects, data.teachers, data.groups),
        settingsHash: settingsHashOf(time),
        warnings: result.warnings,
      };
      return { schedule, unplaced: result.unplaced };
    } finally {
      setGenerating(false);
    }
  };

  const canGenerate = data.groups.some((g) => g.curriculum.length > 0) && data.teachers.length > 0 && data.subjects.length > 0;
  const readiness = useMemo(
    () => checkFeasibility({ subjects: data.subjects, teachers: data.teachers, groups: data.groups, time: data.settings.time }),
    [data.subjects, data.teachers, data.groups, data.settings.time],
  );
  const errorCount = readiness.filter((i) => i.severity === "error").length;
  /** Why Generate is disabled, or null when it can run. */
  const blockedReason = !canGenerate
    ? "Add subjects, teachers and groups with a curriculum first."
    : errorCount
      ? `Fix ${errorCount} readiness ${errorCount === 1 ? "error" : "errors"} first.`
      : null;
  return { generate, generating, canGenerate, readiness, blockedReason };
}
