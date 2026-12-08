import type { Group, Lesson, Subject, Teacher, TimeConfig } from "./types";
import { periodTimes, sortedDays, toMinutes, DAY_NAMES } from "./time";
import { hashString, mulberry32, shuffle } from "./utils";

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
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const groupLabel = (g: Group) => `${g.grade} ${g.name}`.trim();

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
  const rand = mulberry32(seed);
  const load = new Map<string, number>(teachers.map((t) => [t.id, 0]));
  const capacity = (t: Teacher) => Math.min(t.weeklyHours, availCount(t.id));
  const groupTeachers = new Map<string, Set<string>>(); // groupId -> teachers already teaching it

  type Item = { group: Group; subjectId: string; hours: number; teacherId: string | null; fixed: boolean };
  const items: Item[] = [];
  for (const g of groups) {
    groupTeachers.set(g.id, new Set());
    for (const c of g.curriculum) {
      if (!subjectName.has(c.subjectId) || c.hoursPerWeek <= 0) continue;
      const fixedTeacher = c.teacherId && teacherById.has(c.teacherId) ? c.teacherId : null;
      items.push({ group: g, subjectId: c.subjectId, hours: c.hoursPerWeek, teacherId: fixedTeacher, fixed: !!fixedTeacher });
      if (fixedTeacher) {
        load.set(fixedTeacher, (load.get(fixedTeacher) ?? 0) + c.hoursPerWeek);
        groupTeachers.get(g.id)!.add(fixedTeacher);
      }
    }
  }

  const qualified = (subjectId: string) => teachers.filter((t) => t.subjectIds.includes(subjectId));
  const autoItems = shuffle(
    items.filter((i) => !i.fixed),
    rand,
  ).sort((a, b) => qualified(a.subjectId).length - qualified(b.subjectId).length || b.hours - a.hours);

  for (const item of autoItems) {
    const options = qualified(item.subjectId);
    if (!options.length) {
      warnings.push(
        `No teacher teaches ${subjectName.get(item.subjectId)} (${groupLabel(item.group)}). Its lessons have no teacher.`,
      );
      continue;
    }
    const fits = options.filter((t) => capacity(t) - (load.get(t.id) ?? 0) >= item.hours);
    const pool = fits.length ? fits : options;
    const scored = pool
      .map((t) => {
        const remaining = capacity(t) - (load.get(t.id) ?? 0);
        let score = 0;
        // Part-time teachers first, until their contracted hours are met.
        if (t.employment === "part-time" && remaining > 0) score -= 100;
        // Continuity: same teacher already in this group.
        if (groupTeachers.get(item.group.id)!.has(t.id)) score -= 5;
        // Balance: prefer the teacher with the most free capacity (relative).
        score -= (remaining / Math.max(1, capacity(t))) * 20;
        score += rand() * 3;
        return { t, score };
      })
      .sort((a, b) => a.score - b.score);
    const chosen = scored[0].t;
    item.teacherId = chosen.id;
    load.set(chosen.id, (load.get(chosen.id) ?? 0) + item.hours);
    groupTeachers.get(item.group.id)!.add(chosen.id);
  }

  for (const t of teachers) {
    const l = load.get(t.id) ?? 0;
    const a = availCount(t.id);
    if (l > t.weeklyHours)
      warnings.push(`${t.name} is assigned ${l} h/week, above their ${t.weeklyHours} h limit.`);
    if (l > a) warnings.push(`${t.name} is assigned ${l} h but is only available for ${a} periods.`);
    if (t.employment === "part-time" && l < t.weeklyHours)
      warnings.push(
        `${t.name} (part-time) only has ${l} of ${t.weeklyHours} contracted hours. Add curriculum hours for their subjects or assign them explicitly.`,
      );
  }

  // ---------- Step 2: expand into units ----------
  const units: Unit[] = [];
  for (const item of items) {
    for (let h = 0; h < item.hours; h++)
      units.push({ key: units.length, groupId: item.group.id, subjectId: item.subjectId, teacherId: item.teacherId, itemHours: item.hours });
  }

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

  // Describe any teacher who has no availability at all.
  for (const t of teachers) {
    if (t.employment === "part-time" && availCount(t.id) === 0 && (load.get(t.id) ?? 0) > 0)
      warnings.push(
        `${t.name}'s availability (${t.availability.start}–${t.availability.end} on ${t.availability.days
          .map((d) => DAY_NAMES[d])
          .join(", ")}) does not cover any full period.`,
      );
  }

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
