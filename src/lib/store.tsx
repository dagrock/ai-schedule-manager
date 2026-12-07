"use client";

import { createContext, use, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { browser } from "react-dom";
import type { AppData, Group, ID, Schedule, SchoolSettings, Subject, Teacher } from "./types";
import { STORAGE_KEY, loadData, migrate, saveData } from "./storage";

type Action =
  | { type: "replaceAll"; data: AppData }
  | { type: "setSettings"; settings: SchoolSettings }
  | { type: "setSchoolName"; name: string }
  | { type: "upsertSubject"; subject: Subject }
  | { type: "addSubjects"; subjects: Subject[] }
  | { type: "deleteSubject"; id: ID }
  | { type: "upsertTeacher"; teacher: Teacher }
  | { type: "deleteTeacher"; id: ID }
  | { type: "upsertGroup"; group: Group }
  | { type: "addGroups"; groups: Group[] }
  | { type: "deleteGroup"; id: ID }
  | { type: "upsertSchedule"; schedule: Schedule; activate?: boolean }
  | { type: "deleteSchedule"; id: ID }
  | { type: "setActiveSchedule"; id: ID | null };

function upsert<T extends { id: ID }>(list: T[], item: T): T[] {
  const i = list.findIndex((x) => x.id === item.id);
  if (i === -1) return [...list, item];
  const next = [...list];
  next[i] = item;
  return next;
}

function reducer(state: AppData, a: Action): AppData {
  switch (a.type) {
    case "replaceAll":
      return a.data;
    case "setSettings":
      return { ...state, settings: a.settings };
    case "setSchoolName":
      return { ...state, settings: { ...state.settings, schoolName: a.name } };
    case "upsertSubject":
      return { ...state, subjects: upsert(state.subjects, a.subject) };
    case "addSubjects":
      return { ...state, subjects: [...state.subjects, ...a.subjects] };
    case "deleteSubject":
      return {
        ...state,
        subjects: state.subjects.filter((s) => s.id !== a.id),
        teachers: state.teachers.map((t) => ({ ...t, subjectIds: t.subjectIds.filter((id) => id !== a.id) })),
        groups: state.groups.map((g) => ({ ...g, curriculum: g.curriculum.filter((c) => c.subjectId !== a.id) })),
      };
    case "upsertTeacher":
      return { ...state, teachers: upsert(state.teachers, a.teacher) };
    case "deleteTeacher":
      return {
        ...state,
        teachers: state.teachers.filter((t) => t.id !== a.id),
        groups: state.groups.map((g) => ({
          ...g,
          curriculum: g.curriculum.map((c) => (c.teacherId === a.id ? { ...c, teacherId: null } : c)),
        })),
      };
    case "upsertGroup":
      return { ...state, groups: upsert(state.groups, a.group) };
    case "addGroups":
      return { ...state, groups: [...state.groups, ...a.groups] };
    case "deleteGroup":
      return { ...state, groups: state.groups.filter((g) => g.id !== a.id) };
    case "upsertSchedule":
      return {
        ...state,
        schedules: upsert(state.schedules, a.schedule),
        activeScheduleId: a.activate ? a.schedule.id : state.activeScheduleId ?? a.schedule.id,
      };
    case "deleteSchedule": {
      const schedules = state.schedules.filter((s) => s.id !== a.id);
      return {
        ...state,
        schedules,
        activeScheduleId: state.activeScheduleId === a.id ? schedules[0]?.id ?? null : state.activeScheduleId,
      };
    }
    case "setActiveSchedule":
      return { ...state, activeScheduleId: a.id };
  }
}

export type SaveStatus = "saved" | "pending" | "error";

interface StoreValue {
  data: AppData;
  dispatch: React.Dispatch<Action>;
  saveStatus: SaveStatus;
  saveError: string | null;
  /** Writes immediately; returns true on success. */
  saveNow: () => boolean;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // localStorage only exists in the browser: skip prerendering this subtree.
  use(browser("School data is stored in the browser's localStorage."));

  const [data, dispatch] = useReducer(reducer, undefined, loadData);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Skip autosave for the next data change (initial load, or data that came from another tab). */
  const skipSave = useRef(true);
  /** True while there are changes not yet written to storage. */
  const dirty = useRef(false);
  const dataRef = useRef(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const saveNow = useCallback(() => {
    if (window.__skipFlush) return true;
    const res = saveData(dataRef.current);
    if (res.ok) {
      dirty.current = false;
      setSaveStatus("saved");
      setSaveError(null);
      return true;
    }
    setSaveStatus("error");
    setSaveError(res.error);
    return false;
  }, []);

  // Debounced autosave.
  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    dirty.current = true;
    setSaveStatus("pending");
    const t = setTimeout(saveNow, 400);
    return () => clearTimeout(t);
  }, [data, saveNow]);

  // Flush pending changes on tab close (only if this tab has unsaved edits,
  // so an idle tab never overwrites newer data written by another tab).
  useEffect(() => {
    const flush = () => {
      if (dirty.current && !window.__skipFlush) saveData(dataRef.current);
    };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, []);

  // Keep several open tabs in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue || dirty.current) return;
      try {
        skipSave.current = true;
        dispatch({ type: "replaceAll", data: migrate(JSON.parse(e.newValue)) });
      } catch {
        skipSave.current = false;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo(() => ({ data, dispatch, saveStatus, saveError, saveNow }), [data, saveStatus, saveError, saveNow]);
  return <StoreContext value={value}>{children}</StoreContext>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

/** Convenience lookups shared by many screens. */
export function useLookups() {
  const { data } = useStore();
  return useMemo(
    () => ({
      subjectById: new Map(data.subjects.map((s) => [s.id, s])),
      teacherById: new Map(data.teachers.map((t) => [t.id, t])),
      groupById: new Map(data.groups.map((g) => [g.id, g])),
    }),
    [data.subjects, data.teachers, data.groups],
  );
}
