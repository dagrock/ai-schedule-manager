import type { Group, ID, Subject, Teacher, TimeConfig } from "./types";
import { isTeacherAvailable } from "./scheduler";
import { periodTimes, sortedDays } from "./time";

/**
 * Pre-generation checks ("Readiness").
 *
 * Pure functions only: they look at the school data and say what will go wrong
 * before the generator runs. Errors mean the generated schedule is guaranteed to be
 * broken (lessons without a teacher, overloaded teachers, groups that cannot fit),
 * so the UI blocks Generate. Warnings mean the schedule will work but not as asked.
 *
 * Hours are class periods per week, the same unit the generator uses.
 */

export type IssueSeverity = "error" | "warning";

export type IssuePage = "subjects" | "teachers" | "groups" | "settings";

export interface IssueTarget {
  page: IssuePage;
  /** Item to open on that page. Omitted when the fix is page-wide (e.g. school day settings). */
  id?: ID;
}

export interface FeasibilityIssue {
  /** Stable key, unique within one result. */
  key: string;
  severity: IssueSeverity;
  message: string;
  target: IssueTarget;
}

export interface FeasibilityInput {
  subjects: Subject[];
  teachers: Teacher[];
  groups: Group[];
  time: TimeConfig;
}

/** Link for an issue, e.g. "/teachers?edit=t_ana". */
export function issueHref(target: IssueTarget): string {
  return target.id ? `/${target.page}?edit=${encodeURIComponent(target.id)}` : `/${target.page}`;
}

/** Errors first, then warnings; order inside each severity is kept. */
export function checkFeasibility(data: FeasibilityInput): FeasibilityIssue[] {
  const issues: FeasibilityIssue[] = [];
  const add = (severity: IssueSeverity, key: string, message: string, target: IssueTarget) =>
    issues.push({ key, severity, message, target });

  const { subjects, teachers, groups, time } = data;
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const groupLabel = (g: Group) => `${g.grade} ${g.name}`.trim();
  const subjectName = (id: ID) => subjectById.get(id)?.name ?? "Unknown subject";

  const periodsPerWeek = sortedDays(time.days).length * time.periodsPerDay;
  if (periodsPerWeek === 0) {
    add("error", "week-empty", "The school day has no class periods. Pick at least one day and one period.", { page: "settings" });
    return issues;
  }

  const availablePeriods = availablePeriodCounts(teachers, time);
  /** What a teacher can actually give: their weekly limit, capped by the periods they are available. */
  const capacity = (t: Teacher) => Math.min(t.weeklyHours, availablePeriods.get(t.id) ?? 0);

  // ---------- Curriculum: invalid references, fixed teachers, group size ----------
  /** Hours per subject that the generator must assign to some teacher. */
  const openDemand = new Map<ID, number>();
  /** Hours each teacher already has from fixed assignments. */
  const fixedLoad = new Map<ID, number>();
  /** Total curriculum hours per subject (fixed + open), used for part-time checks. */
  const subjectDemand = new Map<ID, number>();

  for (const g of groups) {
    let total = 0;
    for (const c of g.curriculum) {
      if (c.hoursPerWeek <= 0) continue;
      if (!subjectById.has(c.subjectId)) {
        add(
          "warning",
          `missing-subject:${g.id}:${c.id}`,
          `${groupLabel(g)} has ${c.hoursPerWeek} h of a deleted subject in its curriculum. These hours are skipped.`,
          { page: "groups", id: g.id },
        );
        continue;
      }
      total += c.hoursPerWeek;
      subjectDemand.set(c.subjectId, (subjectDemand.get(c.subjectId) ?? 0) + c.hoursPerWeek);

      const fixed = c.teacherId ? teacherById.get(c.teacherId) : undefined;
      if (c.teacherId && !fixed) {
        add(
          "warning",
          `missing-fixed:${g.id}:${c.id}`,
          `${subjectName(c.subjectId)} in ${groupLabel(g)} is fixed to a teacher who was deleted. A teacher will be picked automatically.`,
          { page: "groups", id: g.id },
        );
      }
      if (fixed) {
        fixedLoad.set(fixed.id, (fixedLoad.get(fixed.id) ?? 0) + c.hoursPerWeek);
        if (!fixed.subjectIds.includes(c.subjectId))
          add(
            "warning",
            `fixed-unqualified:${g.id}:${c.id}`,
            `${fixed.name} is fixed to ${subjectName(c.subjectId)} in ${groupLabel(g)} but does not have that subject.`,
            { page: "groups", id: g.id },
          );
      } else {
        openDemand.set(c.subjectId, (openDemand.get(c.subjectId) ?? 0) + c.hoursPerWeek);
      }
    }
    if (total > periodsPerWeek)
      add(
        "error",
        `group-overfull:${g.id}`,
        `${groupLabel(g)} needs ${total} h/week but the week only has ${periodsPerWeek} periods.`,
        { page: "groups", id: g.id },
      );
  }

  for (const [tid, hours] of fixedLoad) {
    const t = teacherById.get(tid)!;
    if (hours > capacity(t))
      add(
        "error",
        `fixed-over:${tid}`,
        `${t.name} is fixed to ${hours} h/week but can only give ${capacity(t)} h${limitReason(t, availablePeriods)}.`,
        { page: "teachers", id: tid },
      );
  }

  // ---------- Subjects: nobody teaches it, or not enough teacher hours ----------
  const remaining = new Map(teachers.map((t) => [t.id, Math.max(0, capacity(t) - (fixedLoad.get(t.id) ?? 0))]));
  let subjectShortfall = false;
  for (const [sid, hours] of openDemand) {
    const qualified = teachers.filter((t) => t.subjectIds.includes(sid));
    if (!qualified.length) {
      subjectShortfall = true;
      add("error", `no-teacher:${sid}`, `No teacher teaches ${subjectName(sid)}, but groups need ${hours} h/week of it.`, {
        page: "teachers",
      });
      continue;
    }
    const supply = qualified.reduce((s, t) => s + (remaining.get(t.id) ?? 0), 0);
    if (supply < hours) {
      subjectShortfall = true;
      add(
        "error",
        `subject-short:${sid}`,
        `${subjectName(sid)} needs ${hours} h/week but its teachers (${qualified.map((t) => t.name).join(", ")}) only have ${supply} h free. Add a teacher or lower the hours.`,
        { page: "teachers" },
      );
    }
  }

  // Teachers shared between subjects can pass every per-subject check and still be
  // short overall (the same free hours are counted for two subjects). A max-flow
  // over subject -> teacher catches that; only report it when nothing above did.
  if (!subjectShortfall) {
    const totalDemand = [...openDemand.values()].reduce((a, b) => a + b, 0);
    const covered = maxAssignableHours(openDemand, teachers, remaining);
    if (covered < totalDemand)
      add(
        "error",
        "shared-short",
        `Teachers can cover ${covered} of the ${totalDemand} h/week the curriculum needs. Some teachers are counted for more than one subject; add a teacher or lower the hours.`,
        { page: "teachers" },
      );
  }

  // ---------- Part-time contracts ----------
  for (const t of teachers) {
    if (t.employment !== "part-time" || t.weeklyHours <= 0) continue;
    const avail = availablePeriods.get(t.id) ?? 0;
    if (avail === 0)
      add(
        "warning",
        `pt-no-avail:${t.id}`,
        `${t.name}'s availability does not cover any full class period, so none of their ${t.weeklyHours} contracted hours can be scheduled.`,
        { page: "teachers", id: t.id },
      );
    else if (avail < t.weeklyHours)
      add(
        "warning",
        `pt-avail-short:${t.id}`,
        `${t.name} has ${t.weeklyHours} contracted hours but is only available for ${avail} periods.`,
        { page: "teachers", id: t.id },
      );
    const subjectHours = t.subjectIds.reduce((s, sid) => s + (subjectDemand.get(sid) ?? 0), 0);
    if (subjectHours < t.weeklyHours)
      add(
        "warning",
        `pt-demand-short:${t.id}`,
        subjectHours === 0
          ? `${t.name} has ${t.weeklyHours} contracted hours but no group's curriculum includes their subjects.`
          : `${t.name} has ${t.weeklyHours} contracted hours but the curriculum only has ${subjectHours} h of their subjects.`,
        { page: "teachers", id: t.id },
      );
  }

  return [...issues.filter((i) => i.severity === "error"), ...issues.filter((i) => i.severity === "warning")];
}

/** Number of periods in the week each teacher is available for. */
export function availablePeriodCounts(teachers: Teacher[], time: TimeConfig): Map<ID, number> {
  const times = periodTimes(time);
  const days = sortedDays(time.days);
  const out = new Map<ID, number>();
  for (const t of teachers) {
    let n = 0;
    for (const d of days) for (let p = 0; p < time.periodsPerDay; p++) if (isTeacherAvailable(t, d, p, times)) n++;
    out.set(t.id, n);
  }
  return out;
}

function limitReason(t: Teacher, availablePeriods: Map<ID, number>): string {
  const avail = availablePeriods.get(t.id) ?? 0;
  return avail < t.weeklyHours ? ` (available for ${avail} periods)` : ` (limit ${t.weeklyHours} h)`;
}

/**
 * Most hours that can be handed out, if each subject's hours may go to any qualified
 * teacher and no teacher goes over their free hours. Edmonds-Karp on
 * source -> subject -> teacher -> sink. Graphs here are tiny (tens of nodes).
 */
export function maxAssignableHours(demand: Map<ID, number>, teachers: Teacher[], free: Map<ID, number>): number {
  const subjectIds = [...demand.keys()];
  const S = 0;
  const subjectNode = (i: number) => 1 + i;
  const teacherNode = (j: number) => 1 + subjectIds.length + j;
  const T = 1 + subjectIds.length + teachers.length;
  const n = T + 1;
  const cap = Array.from({ length: n }, () => new Array<number>(n).fill(0));

  subjectIds.forEach((sid, i) => {
    cap[S][subjectNode(i)] = demand.get(sid)!;
    teachers.forEach((t, j) => {
      if (t.subjectIds.includes(sid)) cap[subjectNode(i)][teacherNode(j)] = Infinity;
    });
  });
  teachers.forEach((t, j) => (cap[teacherNode(j)][T] = free.get(t.id) ?? 0));

  let flow = 0;
  for (;;) {
    const prev = new Array<number>(n).fill(-1);
    prev[S] = S;
    const queue = [S];
    while (queue.length && prev[T] === -1) {
      const u = queue.shift()!;
      for (let v = 0; v < n; v++)
        if (prev[v] === -1 && cap[u][v] > 0) {
          prev[v] = u;
          queue.push(v);
        }
    }
    if (prev[T] === -1) return flow;
    let push = Infinity;
    for (let v = T; v !== S; v = prev[v]) push = Math.min(push, cap[prev[v]][v]);
    for (let v = T; v !== S; v = prev[v]) {
      cap[prev[v]][v] -= push;
      cap[v][prev[v]] += push;
    }
    flow += push;
  }
}
