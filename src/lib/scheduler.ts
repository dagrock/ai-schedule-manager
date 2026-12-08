import type { Group, Lesson, Subject, Teacher, TimeConfig } from "./types";
import { periodTimes, sortedDays, toMinutes } from "./time";
import { hashString, mulberry32, shuffle } from "./utils";
import { assignTeachers, groupLabel } from "./teacher-assignment";

export interface GenerateInput {
  subjects: Subject[];
  teachers: Teacher[];
  groups: Group[];
  time: TimeConfig;
  seed: number;
}

export interface GenerateResult {
  lessons: Lesson[];
  warnings: string[];
  unplaced: number;
  attempts: number;
}

/** A stable hash of everything the generator depends on. */
export function sourceHashOf(subjects: Subject[], teachers: Teacher[], groups: Group[]): string {
  return hashString(JSON.stringify({ subjects: subjects.map((s) => s.id), teachers, groups }));
}

/** A stable hash of the school day settings (days, periods, times and recesses). */
export function settingsHashOf(time: TimeConfig): string {
  return hashString(JSON.stringify(time));
}

/** Can teacher `t` teach at (day, period) given the day's period times? */
export function isTeacherAvailable(
  t: Teacher,
  day: number,
  period: number,
  times: { start: number; end: number }[],
): boolean {
  if (t.employment === "full-time") return true;
  const { days, start, end } = t.availability;
  if (!days.includes(day)) return false;
  const pt = times[period];
  if (!pt) return false;
  return pt.start >= toMinutes(start) && pt.end <= toMinutes(end);
}

interface Unit {
  key: number; // index into units
  groupId: string;
  subjectId: string;
  teacherId: string | null;
  itemHours: number;
}

export function generateSchedule(input: GenerateInput): GenerateResult {
  const { subjects, teachers, groups, time, seed } = input;
  const warnings: string[] = [];
  const days = sortedDays(time.days);
  const P = time.periodsPerDay;
  const totalSlots = days.length * P;
  const times = periodTimes(time);
  const subjectName = new Map(subjects.map((s) => [s.id, s.name]));

  // Availability per teacher (slot index -> boolean)
  const avail = new Map<string, boolean[]>();
  for (const t of teachers) {
    const arr: boolean[] = [];
    days.forEach((d) => {
      for (let p = 0; p < P; p++) arr.push(isTeacherAvailable(t, d, p, times));
    });
    avail.set(t.id, arr);
  }
  const availCount = (id: string) => avail.get(id)?.filter(Boolean).length ?? 0;

  // ---------- Pre-flight checks ----------
  for (const g of groups) {
    const total = g.curriculum.reduce((s, c) => s + c.hoursPerWeek, 0);
    if (total > totalSlots)
      warnings.push(
        `${groupLabel(g)} needs ${total} h/week but only ${totalSlots} periods exist. Some lessons will stay unplaced.`,
      );
  }

  // ---------- Step 1: assign teachers to curriculum items ----------
  const assignment = assignTeachers({
    teachers,
    groups,
    subjectName,
    availablePeriods: new Map(teachers.map((t) => [t.id, availCount(t.id)])),
    rand: mulberry32(seed),
  });
  warnings.push(...assignment.warnings);

  // ---------- Step 2: expand into units (one per lesson) ----------
  const units: Unit[] = [];
  for (const item of assignment.items)
    for (const chunk of item.chunks)
      for (let h = 0; h < chunk.hours; h++)
        units.push({ key: units.length, groupId: item.group.id, subjectId: item.subjectId, teacherId: chunk.teacherId, itemHours: item.hours });

  // ---------- Step 3: placement (multiple randomized attempts, keep the best) ----------
  const ATTEMPTS = units.length > 800 ? 12 : 40;
  let best: { slots: number[]; unplaced: number; penalty: number } | null = null;
  const deadline = Date.now() + 2500;
  let attempts = 0;
  for (let a = 0; a < ATTEMPTS; a++) {
    attempts++;
    const res = placeAttempt(units, avail, days.length, P, mulberry32(seed * 7919 + a * 104729 + 1));
    if (!best || res.unplaced < best.unplaced || (res.unplaced === best.unplaced && res.penalty < best.penalty))
      best = res;
    if (best.unplaced === 0 && a >= 8) break;
    if (Date.now() > deadline) break;
  }

  const lessons: Lesson[] = units.map((u, i) => {
    const s = best!.slots[i];
    return {
      id: `l${seed.toString(36)}_${i}`,
      groupId: u.groupId,
      subjectId: u.subjectId,
      teacherId: u.teacherId,
      day: s >= 0 ? days[Math.floor(s / P)] : null,
      period: s >= 0 ? s % P : null,
    };
  });

  if (best && best.unplaced > 0)
    warnings.push(
      `${best.unplaced} lesson(s) could not be placed without conflicts. They are waiting in the "Unplaced" tray — drag them onto the grid.`,
    );

  return { lessons, warnings: Array.from(new Set(warnings)), unplaced: best?.unplaced ?? 0, attempts };
}

function placeAttempt(
  units: Unit[],
  avail: Map<string, boolean[]>,
  D: number,
  P: number,
  rand: () => number,
): { slots: number[]; unplaced: number; penalty: number } {
  const S = D * P;
  const slots = new Array<number>(units.length).fill(-1);
  const groupOcc = new Map<string, number[]>(); // slot -> unit key or -1
  const teacherOcc = new Map<string, number[]>();
  const occ = (m: Map<string, number[]>, id: string) => {
    let a = m.get(id);
    if (!a) {
      a = new Array<number>(S).fill(-1);
      m.set(id, a);
    }
    return a;
  };
  const tAvail = (tid: string | null, s: number) => (tid ? avail.get(tid)?.[s] ?? false : true);

  // Count of same subject per group per day, for spreading.
  const subjDay = new Map<string, number[]>();
  const subjDayArr = (u: Unit) => {
    const k = `${u.groupId}|${u.subjectId}`;
    let a = subjDay.get(k);
    if (!a) {
      a = new Array<number>(D).fill(0);
      subjDay.set(k, a);
    }
    return a;
  };

  const canPlace = (u: Unit, s: number) =>
    occ(groupOcc, u.groupId)[s] === -1 &&
    (!u.teacherId || occ(teacherOcc, u.teacherId)[s] === -1) &&
    tAvail(u.teacherId, s);

  const place = (u: Unit, s: number) => {
    slots[u.key] = s;
    occ(groupOcc, u.groupId)[s] = u.key;
    if (u.teacherId) occ(teacherOcc, u.teacherId)[s] = u.key;
    subjDayArr(u)[Math.floor(s / P)]++;
  };
  const unplace = (u: Unit) => {
    const s = slots[u.key];
    if (s < 0) return;
    occ(groupOcc, u.groupId)[s] = -1;
    if (u.teacherId) occ(teacherOcc, u.teacherId)[s] = -1;
    subjDayArr(u)[Math.floor(s / P)]--;
    slots[u.key] = -1;
  };

  const penaltyFor = (u: Unit, s: number) => {
    const d = Math.floor(s / P);
    const p = s % P;
    const sd = subjDayArr(u);
    let pen = 0;
    if (sd[d] > 0) {
      const g = occ(groupOcc, u.groupId);
      const adjacent =
        (p > 0 && g[s - 1] >= 0 && units[g[s - 1]].subjectId === u.subjectId) ||
        (p < P - 1 && g[s + 1] >= 0 && units[g[s + 1]].subjectId === u.subjectId);
      // If there are more hours than days a double period is fine (adjacent preferred).
      const unavoidable = u.itemHours > D;
      pen += (unavoidable ? 3 : 12) * sd[d] - (adjacent ? 4 : 0);
    }
    // Keep group days compact: prefer earlier periods.
    pen += p * 0.6;
    // Balance teacher load across the week.
    if (u.teacherId) {
      const t = occ(teacherOcc, u.teacherId);
      let dayCount = 0;
      for (let q = 0; q < P; q++) if (t[d * P + q] >= 0) dayCount++;
      pen += dayCount * 0.8;
    }
    return pen + rand() * 2.5;
  };

  // Most constrained first: teachers with few available slots, then large items.
  const tAvailCount = (tid: string | null) => (tid ? avail.get(tid)?.filter(Boolean).length ?? 0 : S);
  const order = shuffle(units, rand).sort(
    (a, b) => tAvailCount(a.teacherId) - tAvailCount(b.teacherId) || b.itemHours - a.itemHours,
  );

  let unplaced = 0;
  let penalty = 0;
  for (const u of order) {
    let bestSlot = -1;
    let bestPen = Infinity;
    for (let s = 0; s < S; s++) {
      if (!canPlace(u, s)) continue;
      const pen = penaltyFor(u, s);
      if (pen < bestPen) {
        bestPen = pen;
        bestSlot = s;
      }
    }
    if (bestSlot >= 0) {
      place(u, bestSlot);
      penalty += bestPen;
      continue;
    }
    // Repair: free a slot by moving one blocking lesson elsewhere.
    if (tryRepair(u)) continue;
    unplaced++;
  }

  function tryRepair(u: Unit): boolean {
    const candidates = shuffle(
      Array.from({ length: S }, (_, i) => i),
      rand,
    );
    for (const s of candidates) {
      if (!tAvail(u.teacherId, s)) continue;
      const gBlock = occ(groupOcc, u.groupId)[s];
      const tBlock = u.teacherId ? occ(teacherOcc, u.teacherId)[s] : -1;
      const blockers = Array.from(new Set([gBlock, tBlock].filter((k) => k >= 0)));
      if (blockers.length !== 1) continue;
      const blocker = units[blockers[0]];
      unplace(blocker);
      if (!canPlace(u, s)) {
        place(blocker, s);
        continue;
      }
      place(u, s);
      let moved = -1;
      for (let s2 = 0; s2 < S; s2++) {
        if (s2 !== s && canPlace(blocker, s2)) {
          moved = s2;
          break;
        }
      }
      if (moved >= 0) {
        place(blocker, moved);
        return true;
      }
      unplace(u);
      place(blocker, s);
    }
    return false;
  }

  return { slots, unplaced, penalty };
}
