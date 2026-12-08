import type { Group, Teacher } from "./types";
import { shuffle } from "./utils";

/**
 * Step 1 of the generator: decide who teaches each curriculum item.
 *
 * Rules, in order:
 * 1. A teacher's weekly hours are a hard cap. Their usable capacity is
 *    min(weeklyHours, periods inside their availability).
 * 2. A fixed teacher (set on the curriculum item) gets the item's hours up to
 *    their capacity. Hours above that stay without a teacher, with a warning.
 * 3. Other items go to one qualified teacher when someone has room for all of
 *    their hours. Otherwise the hours are split between qualified teachers,
 *    largest free capacity first, so as few teachers as possible share it.
 * 4. Hours that still do not fit stay without a teacher, with a warning that
 *    names the group, subject, missing hours and the teachers who are full.
 * 5. Part-time teachers below their contract take hours over from full-time
 *    teachers in their subjects, splitting items when needed, until the
 *    contract is met or nothing is left to take.
 */

/** A block of an item's hours taught by one teacher (null = nobody available). */
export interface AssignmentChunk {
  teacherId: string | null;
  hours: number;
}

export interface AssignedItem {
  group: Group;
  subjectId: string;
  hours: number;
  /** Teacher chosen in the curriculum, if any. */
  fixedTeacherId: string | null;
  /** Sums to `hours`. More than one teacher chunk means the item is split. */
  chunks: AssignmentChunk[];
}

export interface AssignInput {
  teachers: Teacher[];
  groups: Group[];
  /** Subjects that exist; curriculum items with other subject ids are skipped. */
  subjectName: Map<string, string>;
  /** Periods per week inside each teacher's availability. */
  availablePeriods: Map<string, number>;
  rand: () => number;
}

export interface AssignResult {
  items: AssignedItem[];
  /** Assigned hours per teacher id. Never above the teacher's capacity. */
  load: Map<string, number>;
  warnings: string[];
}

export const groupLabel = (g: Group) => `${g.grade} ${g.name}`.trim();

export function assignTeachers({ teachers, groups, subjectName, availablePeriods, rand }: AssignInput): AssignResult {
  const warnings: string[] = [];
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const load = new Map<string, number>(teachers.map((t) => [t.id, 0]));
  const capacity = (t: Teacher) => Math.max(0, Math.min(t.weeklyHours, availablePeriods.get(t.id) ?? 0));
  const free = (t: Teacher) => capacity(t) - (load.get(t.id) ?? 0);
  const qualified = (subjectId: string) => teachers.filter((t) => t.subjectIds.includes(subjectId));
  const subject = (id: string) => subjectName.get(id) ?? "Unknown subject";

  const give = (item: AssignedItem, teacherId: string | null, hours: number) => {
    if (hours <= 0) return;
    if (teacherId) load.set(teacherId, (load.get(teacherId) ?? 0) + hours);
    const existing = item.chunks.find((c) => c.teacherId === teacherId);
    if (existing) existing.hours += hours;
    else item.chunks.push({ teacherId, hours });
  };
  const take = (item: AssignedItem, chunk: AssignmentChunk, hours: number) => {
    chunk.hours -= hours;
    if (chunk.teacherId) load.set(chunk.teacherId, (load.get(chunk.teacherId) ?? 0) - hours);
    if (chunk.hours === 0) item.chunks.splice(item.chunks.indexOf(chunk), 1);
  };
  const teachesItem = (item: AssignedItem, teacherId: string) => item.chunks.some((c) => c.teacherId === teacherId);
  const usage = (t: Teacher) => {
    const a = availablePeriods.get(t.id) ?? 0;
    const used = load.get(t.id) ?? 0;
    return a < t.weeklyHours ? `${used} h, availability allows ${a}` : `${used}/${t.weeklyHours} h`;
  };
  /** Hours left without a teacher, per subject, reported together at the end. */
  const shortfalls = new Map<string, { group: Group; missing: number; hours: number }[]>();
  const addShortfall = (item: AssignedItem, missing: number) => {
    give(item, null, missing);
    const list = shortfalls.get(item.subjectId) ?? [];
    list.push({ group: item.group, missing, hours: item.hours });
    shortfalls.set(item.subjectId, list);
  };

  // ---------- Build items, in curriculum order ----------
  const items: AssignedItem[] = [];
  const groupTeachers = new Map<string, Set<string>>(groups.map((g) => [g.id, new Set()]));
  for (const g of groups)
    for (const c of g.curriculum) {
      if (!subjectName.has(c.subjectId) || c.hoursPerWeek <= 0) continue;
      const fixed = c.teacherId && teacherById.has(c.teacherId) ? c.teacherId : null;
      items.push({ group: g, subjectId: c.subjectId, hours: c.hoursPerWeek, fixedTeacherId: fixed, chunks: [] });
    }

  // ---------- Fixed teachers, up to their capacity ----------
  for (const item of items) {
    if (!item.fixedTeacherId) continue;
    const t = teacherById.get(item.fixedTeacherId)!;
    const hours = Math.min(item.hours, Math.max(0, free(t)));
    give(item, t.id, hours);
    if (hours > 0) groupTeachers.get(item.group.id)!.add(t.id);
    const missing = item.hours - hours;
    if (missing > 0) {
      give(item, null, missing);
      warnings.push(
        `${groupLabel(item.group)} – ${subject(item.subjectId)}: ${missing} of ${item.hours} h have no teacher. ${t.name} is set as its teacher but is full (${usage(t)}). Pick another teacher or raise their hours.`,
      );
    }
  }

  // ---------- Everything else: one teacher if possible, otherwise split ----------
  const autoItems = shuffle(
    items.filter((i) => !i.fixedTeacherId),
    rand,
  ).sort((a, b) => qualified(a.subjectId).length - qualified(b.subjectId).length || b.hours - a.hours);

  for (const item of autoItems) {
    const options = qualified(item.subjectId);
    const inGroup = groupTeachers.get(item.group.id)!;
    if (!options.length) {
      addShortfall(item, item.hours);
      continue;
    }

    const fits = options.filter((t) => free(t) >= item.hours);
    if (fits.length) {
      const chosen = fits
        .map((t) => {
          let score = 0;
          // Part-time teachers first, until their contracted hours are met.
          if (t.employment === "part-time") score -= 100;
          // Continuity: same teacher already in this group.
          if (inGroup.has(t.id)) score -= 5;
          // Balance: prefer the teacher with the most free capacity (relative).
          score -= (free(t) / Math.max(1, capacity(t))) * 20;
          score += rand() * 3;
          return { t, score };
        })
        .sort((a, b) => a.score - b.score)[0].t;
      give(item, chosen.id, item.hours);
      inGroup.add(chosen.id);
      continue;
    }

    // Nobody has room for all of it: split, largest free capacity first (fewest teachers).
    let left = item.hours;
    const splitOrder = options
      .filter((t) => free(t) > 0)
      .sort((a, b) => free(b) - free(a) || Number(inGroup.has(b.id)) - Number(inGroup.has(a.id)));
    for (const t of splitOrder) {
      const hours = Math.min(left, free(t));
      give(item, t.id, hours);
      inGroup.add(t.id);
      left -= hours;
      if (left === 0) break;
    }
    if (left > 0) addShortfall(item, left);
  }

  // ---------- Top up part-time teachers to their contract ----------
  for (const t of teachers) {
    if (t.employment !== "part-time") continue;
    while (free(t) > 0) {
      const gap = free(t);
      // Hours this teacher could take over from a full-time teacher. (Unassigned hours
      // can't help here: they only exist when every qualified teacher was already full.)
      const sources = items.flatMap((item) =>
        item.fixedTeacherId || !t.subjectIds.includes(item.subjectId)
          ? []
          : item.chunks
              .filter((c) => c.teacherId !== null && teacherById.get(c.teacherId)?.employment === "full-time")
              .map((chunk) => ({ item, chunk })),
      );
      if (!sources.length) break;
      const rank = ({ item, chunk }: (typeof sources)[number]) =>
        (teachesItem(item, t.id) ? 0 : 20) + // avoid adding a new teacher to an item
        (chunk.hours <= gap ? 0 : 10) + // a whole chunk avoids a new split
        Math.abs(chunk.hours - gap);
      const { item, chunk } = sources.sort((a, b) => rank(a) - rank(b))[0];
      const hours = Math.min(gap, chunk.hours);
      take(item, chunk, hours);
      give(item, t.id, hours);
    }
  }

  // ---------- Notes: hours without a teacher, per subject ----------
  for (const [subjectId, list] of shortfalls) {
    const total = list.reduce((sum, x) => sum + x.missing, 0);
    const where = list
      .sort((a, b) => groupLabel(a.group).localeCompare(groupLabel(b.group)))
      .map((x) => `${groupLabel(x.group)} (${x.missing} of ${x.hours} h)`)
      .join(", ");
    const options = qualified(subjectId);
    const reason = options.length
      ? `All qualified teachers are full: ${options.map((t) => `${t.name} (${usage(t)})`).join(", ")}.`
      : "No teacher teaches this subject.";
    warnings.push(`${subject(subjectId)}: ${total} h have no teacher in ${where}. ${reason}`);
  }

  // ---------- Notes: part-time contracts not met ----------
  for (const t of teachers) {
    const l = load.get(t.id) ?? 0;
    const a = availablePeriods.get(t.id) ?? 0;
    if (t.employment !== "part-time" || l >= t.weeklyHours) continue;
    const gap = t.weeklyHours - l;
    if (a < t.weeklyHours)
      warnings.push(
        `${t.name} (part-time) has ${l} of ${t.weeklyHours} contracted hours (${gap} h short): their availability only covers ${a} periods.`,
      );
    else
      warnings.push(
        `${t.name} (part-time) has ${l} of ${t.weeklyHours} contracted hours (${gap} h short): there are not enough hours of their subjects left. Add curriculum hours or assign them explicitly.`,
      );
  }

  return { items, load, warnings };
}
