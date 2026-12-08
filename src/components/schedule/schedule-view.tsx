"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Copy,
  Pencil,
  MoveRight,
  Redo2,
  RefreshCw,
  Sparkles,
  Trash2,
  Undo2,
  ArrowLeftRight,
  Wand2,
} from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import type { Lesson, Recess, Schedule } from "@/lib/types";
import { computeConflicts, isPlaced, teacherPlacedHours } from "@/lib/conflicts";
import {
  isSplit,
  outdatedReasons,
  scheduleStats,
  slotStatuses,
  subjectTeachers,
  type SlotStatus,
  type SubjectTeachers,
} from "@/lib/schedule-helpers";
import { isTeacherAvailable } from "@/lib/scheduler";
import { DAY_SHORT, periodTimes } from "@/lib/time";
import { sortGroups, type ViewMode } from "@/lib/export";
import { useGenerator } from "@/lib/use-generator";
import { placeUnplaced, swapLessons } from "@/lib/slot-finder";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Spinner } from "@/components/ui/primitives";
import { Modal, useConfirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { RecessDialog } from "@/components/recess-dialog";
import { cn, uid } from "@/lib/utils";
import { ScheduleGrid, UnplacedTray } from "./schedule-grid";
import { LessonCardView } from "./lesson-card";
import { LessonDialog } from "./lesson-dialog";
import { SidePanels } from "./side-panels";
import { ExportMenu } from "./export-menu";
import { ReadinessCard } from "./readiness-card";

const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length ? hits : rectIntersection(args);
};

/** A lesson dropped on a slot that already holds a lesson of the same view: ask Move or Swap. */
type DropChoice = { lesson: Lesson; target: Lesson; day: number; period: number; status: SlotStatus | undefined; x: number; y: number };

type DragState = { type: "lesson"; lesson: Lesson; status: Map<string, SlotStatus> } | { type: "recess"; recess: Recess } | null;

export function ScheduleView() {
  const { data, dispatch } = useStore();
  const { subjectById, teacherById, groupById } = useLookups();
  const toast = useToast();
  const { confirm, dialog } = useConfirm();
  const { generate, generating, canGenerate, readiness, blockedReason } = useGenerator();

  const schedule = data.schedules.find((s) => s.id === data.activeScheduleId) ?? data.schedules[0] ?? null;
  const groups = useMemo(() => sortGroups(data.groups), [data.groups]);
  const teachers = useMemo(() => [...data.teachers].sort((a, b) => a.name.localeCompare(b.name)), [data.teachers]);

  const [mode, setMode] = useState<ViewMode>("group");
  const [entityId, setEntityId] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState>(null);
  const [lessonDialog, setLessonDialog] = useState<Lesson | null>(null);
  const [recessDialog, setRecessDialog] = useState<Recess | "new" | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [dropChoice, setDropChoice] = useState<DropChoice | null>(null);
  /** Alt/Option held during a drag means "swap" without asking. */
  const altHeld = useRef(false);

  const entities = mode === "group" ? groups.map((g) => ({ id: g.id, label: `${g.grade} ${g.name}` })) : teachers.map((t) => ({ id: t.id, label: t.name }));
  const currentId = entities.some((e) => e.id === entityId) ? entityId : entities[0]?.id ?? null;
  const currentIndex = entities.findIndex((e) => e.id === currentId);
  const currentLabel = entities[currentIndex]?.label ?? "";

  // ---------- Undo / redo ----------
  // History is scoped to the active option; switching options starts a fresh history.
  const [hist, setHist] = useState<{ id: string | null; past: Schedule[]; future: Schedule[] }>({ id: null, past: [], future: [] });
  const h = schedule && hist.id === schedule.id ? hist : { id: schedule?.id ?? null, past: [] as Schedule[], future: [] as Schedule[] };

  const commit = useCallback(
    (next: Schedule) => {
      if (!schedule) return;
      setHist({ id: schedule.id, past: [...h.past.slice(-49), schedule], future: [] });
      dispatch({ type: "upsertSchedule", schedule: { ...next, updatedAt: Date.now() } });
    },
    [schedule, dispatch, h.past],
  );
  const undo = useCallback(() => {
    const prev = h.past.at(-1);
    if (!prev || !schedule) return;
    setHist({ id: schedule.id, past: h.past.slice(0, -1), future: [...h.future, schedule] });
    dispatch({ type: "upsertSchedule", schedule: prev });
  }, [schedule, dispatch, h.past, h.future]);
  const redo = useCallback(() => {
    const next = h.future.at(-1);
    if (!next || !schedule) return;
    setHist({ id: schedule.id, past: [...h.past, schedule], future: h.future.slice(0, -1) });
    dispatch({ type: "upsertSchedule", schedule: next });
  }, [schedule, dispatch, h.past, h.future]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, dialog[open]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  // ---------- Derived ----------
  const ctx = useMemo(() => ({ subjects: data.subjects, teachers: data.teachers, groups: data.groups }), [data.subjects, data.teachers, data.groups]);
  const report = useMemo(() => (schedule ? computeConflicts(schedule, ctx) : null), [schedule, ctx]);
  const placedHours = useMemo(() => (schedule ? teacherPlacedHours(schedule) : new Map<string, number>()), [schedule]);
  const sharing = useMemo(() => (schedule ? subjectTeachers(schedule.lessons) : []), [schedule]);
  const allStats = useMemo(() => new Map(data.schedules.map((s) => [s.id, scheduleStats(s, ctx)])), [data.schedules, ctx]);
  const stats = schedule ? allStats.get(schedule.id)! : null;
  const outdated = schedule ? outdatedReasons(schedule, { ...ctx, time: data.settings.time }) : null;
  const outdatedWhat =
    outdated?.data && outdated.settings
      ? "Subjects, teachers or groups and the school day settings"
      : outdated?.data
        ? "Subjects, teachers or groups"
        : outdated?.settings
          ? "The school day settings"
          : null;

  const belongs = (l: Lesson) => (mode === "group" ? l.groupId === currentId : l.teacherId === currentId);
  const viewLessons = schedule ? schedule.lessons.filter((l) => belongs(l) && isPlaced(l, schedule)) : [];
  const trayLessons = schedule ? schedule.lessons.filter((l) => belongs(l) && !isPlaced(l, schedule)) : [];
  const secondary = (l: Lesson) => {
    if (mode === "group") return l.teacherId ? teacherById.get(l.teacherId)?.name ?? "Deleted teacher" : "No teacher";
    const g = groupById.get(l.groupId);
    return g ? `${g.grade} ${g.name}` : "Deleted group";
  };

  const unavailable = (() => {
    if (mode !== "teacher" || !schedule || !currentId) return undefined;
    const t = teacherById.get(currentId);
    if (!t) return undefined;
    const times = periodTimes(schedule.time);
    const s = new Set<string>();
    for (const d of schedule.time.days)
      for (let p = 0; p < schedule.time.periodsPerDay; p++) if (!isTeacherAvailable(t, d, p, times)) s.add(`${d}:${p}`);
    return s;
  })();

  // ---------- Mutations ----------
  const updateLesson = (lesson: Lesson) => {
    if (!schedule) return;
    commit({ ...schedule, lessons: schedule.lessons.map((l) => (l.id === lesson.id ? lesson : l)) });
  };
  const moveTo = (l: Lesson, day: number, period: number, status: SlotStatus | undefined) => {
    updateLesson({ ...l, day, period });
    if (status && !status.ok) toast.warning("Moved with a conflict", `${status.reasons.join(" · ")} — marked in red.`);
  };
  const swap = (a: Lesson, b: Lesson) => {
    if (!schedule) return;
    const next = swapLessons(schedule, a.id, b.id);
    commit(next);
    const { byLesson } = computeConflicts(next, ctx);
    const problems = [...(byLesson.get(a.id) ?? []), ...(byLesson.get(b.id) ?? [])];
    if (problems.length) toast.warning("Lessons swapped with a conflict", `${[...new Set(problems)].join(" · ")} — marked in red.`);
    else toast.success("Lessons swapped");
  };
  const placeAll = () => {
    if (!schedule) return;
    const res = placeUnplaced(schedule, data.teachers);
    if (res.placed > 0) commit(res.schedule);
    const moved = res.moved ? ` ${res.moved} other lesson(s) were moved to make room.` : "";
    if (res.remaining === 0) toast.success(`Placed ${res.placed} lesson(s)`, `Every lesson is on the grid, without new conflicts.${moved}`);
    else if (res.placed > 0)
      toast.warning(`Placed ${res.placed} of ${res.placed + res.remaining} lesson(s)`, `${res.remaining} still have no free slot. Open one to see why.${moved}`);
    else toast.warning("No lesson could be placed", "None of them has a free slot. Move other lessons, or drop one on a busy slot and fix the conflict.");
  };
  const setRecesses = (recesses: Recess[]) => schedule && commit({ ...schedule, time: { ...schedule.time, recesses } });

  // ---------- Drag & drop ----------
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  useEffect(() => {
    if (drag?.type !== "lesson") return;
    const track = (e: KeyboardEvent | PointerEvent) => (altHeld.current = e.altKey);
    window.addEventListener("keydown", track);
    window.addEventListener("keyup", track);
    window.addEventListener("pointermove", track);
    return () => {
      window.removeEventListener("keydown", track);
      window.removeEventListener("keyup", track);
      window.removeEventListener("pointermove", track);
    };
  }, [drag?.type]);

  const onDragStart = (e: DragStartEvent) => {
    if (!schedule) return;
    altHeld.current = (e.activatorEvent as KeyboardEvent | PointerEvent | null)?.altKey ?? false;
    const d = e.active.data.current as { type: string; lessonId?: string; recessId?: string };
    if (d.type === "lesson") {
      const lesson = schedule.lessons.find((l) => l.id === d.lessonId);
      if (lesson) setDrag({ type: "lesson", lesson, status: slotStatuses(lesson, schedule, data.teachers) });
    } else if (d.type === "recess") {
      const recess = schedule.time.recesses.find((r) => r.id === d.recessId);
      if (recess) setDrag({ type: "recess", recess });
    }
  };

  const onDragEnd = (e: DragEndEvent) => {
    const current = drag;
    setDrag(null);
    if (!schedule || !current || !e.over) return;
    const over = e.over.data.current as { type: string; day?: number; period?: number; after?: number };
    if (current.type === "lesson") {
      const l = current.lesson;
      if (over.type === "cell") {
        if (l.day === over.day && l.period === over.period) return;
        const st = current.status.get(`${over.day}:${over.period}`);
        // Swap only makes sense with exactly one lesson of this view in the target slot.
        const here = viewLessons.filter((x) => x.id !== l.id && x.day === over.day && x.period === over.period);
        if (here.length !== 1) return moveTo(l, over.day!, over.period!, st);
        if (altHeld.current) return swap(l, here[0]);
        const r = e.over.rect;
        setDropChoice({ lesson: l, target: here[0], day: over.day!, period: over.period!, status: st, x: r.left + r.width / 2, y: r.top + r.height / 2 });
      } else if (over.type === "tray" && isPlaced(l, schedule)) {
        updateLesson({ ...l, day: null, period: null });
        toast.info("Lesson moved to the unplaced tray");
      }
    } else if (current.type === "recess" && over.type === "gap") {
      if (current.recess.afterPeriod === over.after) return;
      setRecesses(schedule.time.recesses.map((r) => (r.id === current.recess.id ? { ...r, afterPeriod: over.after! } : r)));
      toast.success(`${current.recess.label} moved`, `Now after period ${over.after}. Class times were updated.`);
    }
  };

  // ---------- Options ----------
  const nextOptionName = () => {
    const used = new Set(data.schedules.map((s) => s.name));
    let n = data.schedules.length + 1;
    while (used.has(`Option ${n}`)) n++;
    return `Option ${n}`;
  };

  const createOption = async () => {
    const { schedule: s, unplaced } = await generate({ name: nextOptionName() });
    dispatch({ type: "upsertSchedule", schedule: s, activate: true });
    reportGeneration(s, unplaced, "created");
  };

  const regenerate = async () => {
    if (!schedule) return;
    const ok = await confirm({
      title: `Regenerate “${schedule.name}” from scratch?`,
      message: "Manual changes in this option will be replaced, using the current teachers, groups and school day settings. You can undo this.",
      confirmLabel: "Regenerate",
    });
    if (!ok) return;
    const { schedule: s, unplaced } = await generate({ name: schedule.name, base: schedule });
    commit(s);
    reportGeneration(s, unplaced, "regenerated");
  };

  const reportGeneration = (s: Schedule, unplaced: number, verb: string) => {
    const c = computeConflicts(s, ctx).conflicts.length;
    if (unplaced || c) toast.warning(`${s.name} ${verb}`, `${unplaced} unplaced lesson(s), ${c} conflict(s). See the Issues panel.`);
    else toast.success(`${s.name} ${verb}`, `${s.lessons.length} lessons placed without conflicts.`);
  };

  const duplicate = () => {
    if (!schedule) return;
    const copy: Schedule = { ...structuredClone(schedule), id: uid("sch"), name: `${schedule.name} (copy)`, createdAt: Date.now(), updatedAt: Date.now() };
    dispatch({ type: "upsertSchedule", schedule: copy, activate: true });
    toast.success("Option duplicated", copy.name);
  };

  const remove = async () => {
    if (!schedule) return;
    const ok = await confirm({ title: `Delete “${schedule.name}”?`, danger: true, confirmLabel: "Delete option", message: "This schedule option and its manual changes will be permanently deleted." });
    if (!ok) return;
    dispatch({ type: "deleteSchedule", id: schedule.id });
    toast.success("Option deleted", schedule.name);
  };

  const jumpTo = (l: Lesson) => {
    if (mode === "teacher" && l.teacherId) setEntityId(l.teacherId);
    else {
      setMode("group");
      setEntityId(l.groupId);
    }
  };

  // ---------- Empty states ----------
  if (!canGenerate && !schedule) return <SetupChecklist />;

  if (!schedule)
    return (
      <>
        <PageHeader title="Schedule" description="Generate a conflict-free timetable for every group." />
        <Card className="flex flex-col items-center px-6 py-16 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Wand2 className="h-7 w-7" />
          </div>
          <h2 className="text-lg font-semibold text-slate-900">Ready to generate</h2>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            {data.groups.length} groups, {data.teachers.length} teachers and {data.subjects.length} subjects. The generator avoids overlaps, respects
            availability, never goes over a teacher&apos;s weekly hours and fills part-time contracts first.
          </p>
          <ReadinessCard issues={readiness} className="mt-6 w-full max-w-2xl" />
          <Button className="mt-6" onClick={createOption} loading={generating} disabled={!!blockedReason}>
            {!generating && <Sparkles className="h-4 w-4" />} {generating ? "Generating…" : "Generate schedule"}
          </Button>
          {blockedReason && <p className="mt-2 text-sm text-red-600">{blockedReason}</p>}
        </Card>
      </>
    );

  return (
    <>
      <PageHeader
        title="Schedule"
        description="Drag lessons to move them — they snap to a slot. Drag the handle on a break to move it between periods."
        actions={
          <>
            <Button variant="outline" onClick={regenerate} disabled={generating || !!blockedReason} title={blockedReason ?? undefined}>
              <RefreshCw className={cn("h-4 w-4", generating && "animate-spin")} /> Regenerate
            </Button>
            <Button variant="outline" onClick={createOption} disabled={generating || !!blockedReason} title={blockedReason ?? undefined}>
              <CalendarPlus className="h-4 w-4" /> New option
            </Button>
            <ExportMenu ctx={{ schedule, ...ctx, schoolName: data.settings.schoolName }} mode={mode} entityId={currentId} entityLabel={currentLabel} />
          </>
        }
      />

      {/* Options */}
      <div className="scroll-thin mb-4 flex gap-2 overflow-x-auto pb-1">
        {data.schedules.map((s) => {
          const st = allStats.get(s.id)!;
          const active = s.id === schedule.id;
          const clean = st.conflicts === 0 && st.unplaced === 0;
          return (
            <button
              key={s.id}
              onClick={() => dispatch({ type: "setActiveSchedule", id: s.id })}
              className={cn(
                "flex shrink-0 flex-col items-start rounded-xl border px-4 py-2.5 text-left transition-all",
                active ? "border-indigo-300 bg-white shadow-md ring-2 ring-indigo-100" : "border-slate-200 bg-white/60 hover:bg-white",
              )}
            >
              <span className={cn("text-sm font-semibold", active ? "text-indigo-700" : "text-slate-700")}>{s.name}</span>
              <span className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                {clean ? (
                  <span className="flex items-center gap-1 text-emerald-600">
                    <CheckCircle2 className="h-3 w-3" /> No conflicts
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-red-600">
                    <AlertTriangle className="h-3 w-3" /> {st.conflicts} conflicts · {st.unplaced} unplaced
                  </span>
                )}
                <span>· {st.groupGaps} gaps</span>
              </span>
            </button>
          );
        })}
      </div>

      {readiness.length > 0 && <ReadinessCard issues={readiness} className="mb-4" />}

      {outdatedWhat && (
        <div className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <p className="flex-1 text-sm text-amber-800">
            {outdatedWhat} changed since <b>{schedule.name}</b> was generated. Regenerate to include the changes, or keep editing manually.
          </p>
          <Button size="sm" variant="outline" onClick={regenerate} disabled={generating || !!blockedReason} title={blockedReason ?? undefined}>
            <RefreshCw className="h-4 w-4" /> Regenerate
          </Button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="relative p-4">
            {/* Toolbar */}
            <div className="mb-4 flex flex-col gap-3 2xl:flex-row 2xl:items-center 2xl:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg bg-slate-100 p-1" role="tablist" aria-label="View by">
                  {(["group", "teacher"] as const).map((m) => (
                    <button
                      key={m}
                      role="tab"
                      aria-selected={mode === m}
                      onClick={() => {
                        setMode(m);
                        setEntityId(null);
                      }}
                      className={cn("rounded-md px-3 py-1.5 text-sm font-medium capitalize", mode === m ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700")}
                    >
                      By {m}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" disabled={currentIndex <= 0} onClick={() => setEntityId(entities[currentIndex - 1].id)} aria-label="Previous">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Select value={currentId ?? ""} onChange={(e) => setEntityId(e.target.value)} className="w-52" aria-label={mode === "group" ? "Group" : "Teacher"}>
                    {entities.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                      </option>
                    ))}
                  </Select>
                  <Button variant="ghost" size="icon" disabled={currentIndex >= entities.length - 1} onClick={() => setEntityId(entities[currentIndex + 1].id)} aria-label="Next">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button variant="ghost" size="icon" onClick={undo} disabled={!h.past.length} aria-label="Undo" title="Undo (Ctrl/⌘+Z)">
                  <Undo2 className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={redo} disabled={!h.future.length} aria-label="Redo" title="Redo (Ctrl/⌘+Shift+Z)">
                  <Redo2 className="h-4 w-4" />
                </Button>
                <span className="mx-1 h-6 w-px bg-slate-200" />
                <Button variant="ghost" size="sm" onClick={() => setRecessDialog("new")} disabled={schedule.time.periodsPerDay < 2} aria-label="Add break">
                  <Coffee className="h-4 w-4" /> <span className="hidden sm:inline">Add break</span>
                </Button>
                <Button variant="ghost" size="icon" onClick={() => setRenaming(true)} aria-label="Rename option" title="Rename option">
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={duplicate} aria-label="Duplicate option" title="Duplicate option">
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={remove} aria-label="Delete option" title="Delete option" className="hover:text-red-600">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Stats */}
            {stats && (
              <div className="mb-4 flex flex-wrap gap-2">
                <Badge tone="indigo">
                  {stats.placed}/{stats.total} lessons placed
                </Badge>
                <Badge tone={stats.conflicts ? "red" : "green"}>{stats.conflicts} conflicts</Badge>
                {stats.unplaced > 0 && <Badge tone="amber">{stats.unplaced} unplaced</Badge>}
                {stats.partTimeShort > 0 && <Badge tone="amber">{stats.partTimeShort} part-timer(s) short of hours</Badge>}
                {mode === "teacher" && currentId && teacherById.get(currentId) && (
                  <Badge>
                    {placedHours.get(currentId) ?? 0}/{teacherById.get(currentId)!.weeklyHours} h this week
                    {teacherById.get(currentId)!.employment === "part-time" &&
                      ` · ${teacherById.get(currentId)!.availability.days.map((d) => DAY_SHORT[d]).join(" ")}`}
                  </Badge>
                )}
              </div>
            )}

            {/* Subjects in this group that are split between teachers or missing one */}
            {mode === "group" && currentId && (
              <SharedSubjects
                entries={sharing.filter((s) => s.groupId === currentId && (isSplit(s) || s.teachers.some((t) => !t.teacherId)))}
                subjectName={(id) => subjectById.get(id)?.name ?? "Deleted subject"}
                teacherName={(id) => (id ? teacherById.get(id)?.name ?? "Deleted teacher" : "No teacher")}
              />
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={collision}
              measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              onDragCancel={() => setDrag(null)}
            >
              {currentId ? (
                <ScheduleGrid
                  schedule={schedule}
                  lessons={viewLessons}
                  subjectById={subjectById}
                  secondary={secondary}
                  conflictsByLesson={report!.byLesson}
                  dragStatus={drag?.type === "lesson" ? drag.status : null}
                  draggingRecess={drag?.type === "recess"}
                  unavailable={unavailable}
                  onLessonClick={setLessonDialog}
                  onRecessClick={setRecessDialog}
                />
              ) : (
                <p className="py-10 text-center text-sm text-slate-500">Nothing to show — add {mode === "group" ? "groups" : "teachers"} first.</p>
              )}
              <div className="mt-4">
                <UnplacedTray
                  lessons={trayLessons}
                  subjectById={subjectById}
                  secondary={secondary}
                  onLessonClick={setLessonDialog}
                  active={drag?.type === "lesson"}
                  totalUnplaced={stats?.unplaced ?? 0}
                  onPlaceAll={placeAll}
                />
              </div>
              <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
                {drag?.type === "lesson" ? (
                  <div className="h-16 w-40">
                    <LessonCardView lesson={drag.lesson} subject={subjectById.get(drag.lesson.subjectId)} secondary={secondary(drag.lesson)} overlay />
                  </div>
                ) : drag?.type === "recess" ? (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-100 px-3 py-2 text-sm font-medium text-amber-800 shadow-xl">
                    <Coffee className="h-4 w-4" /> {drag.recess.label}
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>

            {generating && (
              <div className="animate-fade-in absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 rounded-2xl bg-white/80 backdrop-blur-sm">
                <Spinner className="h-8 w-8" />
                <p className="text-sm font-medium text-slate-700">Generating schedule…</p>
              </div>
            )}
          </Card>

          <Legend />
        </div>

        <div className="xl:sticky xl:top-4 xl:self-start">
          <SidePanels
            schedule={schedule}
            conflicts={report!.conflicts}
            teachers={data.teachers}
            placedHours={placedHours}
            sharing={sharing}
            groupName={(id) => {
              const g = groupById.get(id);
              return g ? `${g.grade} ${g.name}` : "Deleted group";
            }}
            subjectName={(id) => subjectById.get(id)?.name ?? "Deleted subject"}
            teacherName={(id) => teacherById.get(id)?.name ?? "Deleted teacher"}
            onJump={jumpTo}
          />
        </div>
      </div>

      {lessonDialog && (
        <LessonDialog
          key={lessonDialog.id}
          lesson={lessonDialog}
          schedule={schedule}
          conflicts={report!.byLesson.get(lessonDialog.id) ?? []}
          onClose={() => setLessonDialog(null)}
          onApply={(l) => {
            updateLesson(l);
            toast.success("Lesson updated");
          }}
        />
      )}
      <RecessDialog
        key={recessDialog === "new" ? "new" : recessDialog?.id ?? "closed"}
        open={recessDialog !== null}
        recess={recessDialog === "new" ? null : recessDialog}
        periodsPerDay={schedule.time.periodsPerDay}
        onClose={() => setRecessDialog(null)}
        onSave={(r) => {
          const exists = schedule.time.recesses.some((x) => x.id === r.id);
          setRecesses(exists ? schedule.time.recesses.map((x) => (x.id === r.id ? r : x)) : [...schedule.time.recesses, r]);
          toast.success(exists ? "Break updated" : "Break added", "Class times were recalculated.");
        }}
        onDelete={(id) => {
          setRecesses(schedule.time.recesses.filter((r) => r.id !== id));
          toast.success("Break removed");
        }}
      />
      {dropChoice && (
        <DropChoicePopover
          choice={dropChoice}
          targetName={subjectById.get(dropChoice.target.subjectId)?.name ?? "that lesson"}
          onSwap={() => swap(dropChoice.lesson, dropChoice.target)}
          onMove={() => moveTo(dropChoice.lesson, dropChoice.day, dropChoice.period, dropChoice.status)}
          onClose={() => setDropChoice(null)}
        />
      )}
      {renaming && (
        <RenameDialog
          name={schedule.name}
          taken={data.schedules.filter((s) => s.id !== schedule.id).map((s) => s.name)}
          onClose={() => setRenaming(false)}
          onSave={(name) => {
            commit({ ...schedule, name });
            toast.success("Option renamed", name);
          }}
        />
      )}
      {dialog}
    </>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-slate-500">
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-100" /> Free slot while dragging
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded border border-red-200 bg-red-100" /> Would create a conflict
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-3 w-3 rounded ring-2 ring-red-500" /> Lesson in conflict
      </span>
      <span className="flex items-center gap-1.5">
        <span className="unavailable-stripes h-3 w-3 rounded border border-slate-200" /> Teacher unavailable
      </span>
      <span className="ml-auto hidden md:inline">Tip: hold Alt/⌥ when dropping on a lesson to swap · Ctrl/⌘+Z to undo · touch: press and hold to drag</span>
    </div>
  );
}

function DropChoicePopover({
  choice,
  targetName,
  onSwap,
  onMove,
  onClose,
}: {
  choice: DropChoice;
  targetName: string;
  onSwap: () => void;
  onMove: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [onClose]);
  // Keep the popover on screen.
  const left = Math.min(Math.max(choice.x, 130), window.innerWidth - 130);
  const top = Math.min(choice.y, window.innerHeight - 140);
  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Move or swap lesson"
      className="animate-fade-in fixed z-50 w-60 -translate-x-1/2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
      style={{ left, top }}
    >
      <button type="button" onClick={run(onSwap)} className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-indigo-50">
        <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <span>
          <span className="block text-sm font-medium text-slate-800">Swap</span>
          <span className="block text-xs text-slate-500">Exchange places with {targetName}</span>
        </span>
      </button>
      <button type="button" onClick={run(onMove)} className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50">
        <MoveRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
        <span>
          <span className="block text-sm font-medium text-slate-800">Move here anyway</span>
          <span className="block text-xs text-slate-500">Both stay in this slot, marked as a conflict</span>
        </span>
      </button>
      <p className="px-2.5 pt-1 pb-0.5 text-[11px] text-slate-400">Tip: hold Alt/⌥ while dropping to swap directly</p>
    </div>
  );
}

function RenameDialog({ name, taken, onClose, onSave }: { name: string; taken: string[]; onClose: () => void; onSave: (n: string) => void }) {
  const [value, setValue] = useState(name);
  const trimmed = value.trim();
  const error = !trimmed
    ? "Name is required"
    : trimmed.length > 40
      ? "40 characters max"
      : taken.some((t) => t.toLowerCase() === trimmed.toLowerCase())
        ? "Another option already has this name"
        : null;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    onSave(trimmed);
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Rename option"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="rename-form" disabled={!!error}>
            Save
          </Button>
        </>
      }
    >
      <form id="rename-form" onSubmit={submit}>
        <Field label="Name" error={error ?? undefined} htmlFor="rn">
          <Input id="rn" autoFocus value={value} onChange={(e) => setValue(e.target.value)} invalid={!!error} />
        </Field>
      </form>
    </Modal>
  );
}

function SetupChecklist() {
  const { data } = useStore();
  const steps = [
    { done: data.subjects.length > 0, label: "Add subjects", href: "/subjects", detail: `${data.subjects.length} added` },
    { done: data.teachers.length > 0, label: "Add teachers", href: "/teachers", detail: `${data.teachers.length} added` },
    {
      done: data.groups.some((g) => g.curriculum.length > 0),
      label: "Create groups with a curriculum",
      href: "/groups",
      detail: `${data.groups.length} groups`,
    },
  ];
  return (
    <>
      <PageHeader title="Schedule" description="A few things are needed before the first schedule can be generated." />
      <Card className="mx-auto max-w-xl p-6">
        <ol className="flex flex-col gap-3">
          {steps.map((s, i) => (
            <li key={s.href}>
              <Link href={s.href} className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 hover:bg-slate-50">
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold",
                    s.done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {s.done ? <CheckCircle2 className="h-5 w-5" /> : i + 1}
                </span>
                <span className="flex-1">
                  <span className="block font-medium text-slate-900">{s.label}</span>
                  <span className="text-xs text-slate-500">{s.detail}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-center text-sm text-slate-500">
          Just exploring? Load the demo school from the{" "}
          <Link href="/" className="font-medium text-indigo-600 hover:underline">
            dashboard
          </Link>
          .
        </p>
      </Card>
    </>
  );
}

/** Lists the subjects of a group whose hours are shared by several teachers or lack a teacher. */
function SharedSubjects({
  entries,
  subjectName,
  teacherName,
}: {
  entries: SubjectTeachers[];
  subjectName: (id: string) => string;
  teacherName: (id: string | null) => string;
}) {
  if (!entries.length) return null;
  return (
    <ul className="mb-4 flex flex-col gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
      {entries.map((e) => (
        <li key={e.subjectId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-slate-700">{subjectName(e.subjectId)}</span>
          <Badge tone={isSplit(e) ? "indigo" : "red"}>{isSplit(e) ? "Split" : "Missing teacher"}</Badge>
          <span className="text-slate-600">
            {e.teachers.map((t) => `${teacherName(t.teacherId)} ${t.hours} h`).join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
