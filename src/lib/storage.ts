import type { AppData } from "./types";
import { emptyData } from "./defaults";

export const STORAGE_KEY = "school-scheduler:data:v1";

/**
 * Storage adapter. Swap this implementation for an API client later —
 * the rest of the app only talks to `loadData` / `saveData`.
 */
export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyData();
    return migrate(JSON.parse(raw));
  } catch (e) {
    console.error("Failed to read saved data, starting fresh", e);
    return emptyData();
  }
}

export function saveData(data: AppData): { ok: true } | { ok: false; error: string } {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (e) {
    const quota = e instanceof DOMException && e.name === "QuotaExceededError";
    return { ok: false, error: quota ? "Browser storage is full. Delete old schedule options." : "Could not save data." };
  }
}

/** Validates the rough shape of imported / stored data and fills in missing fields. */
export function migrate(input: unknown): AppData {
  const base = emptyData();
  if (!input || typeof input !== "object") throw new Error("Invalid data file");
  const d = input as Partial<AppData>;
  if (d.version !== 1) throw new Error("Unsupported data version");
  if (!Array.isArray(d.subjects) || !Array.isArray(d.teachers) || !Array.isArray(d.groups))
    throw new Error("Data file is missing subjects, teachers or groups");
  return {
    ...base,
    ...d,
    settings: {
      ...base.settings,
      ...(d.settings ?? {}),
      time: { ...base.settings.time, ...(d.settings?.time ?? {}) },
    },
    schedules: Array.isArray(d.schedules) ? d.schedules : [],
    activeScheduleId: d.activeScheduleId ?? null,
  } as AppData;
}

/** Replaces all stored data and reloads so every screen starts from the new data. */
export function replaceAndReload(data: AppData) {
  const res = saveData(data);
  if (!res.ok) throw new Error(res.error);
  // Prevent the beforeunload flush from writing the old in-memory state back.
  window.__skipFlush = true;
  window.location.reload();
}

declare global {
  interface Window {
    __skipFlush?: boolean;
  }
}
