export type ID = string;

/** 0 = Monday … 6 = Sunday */
export type DayIndex = number;

export interface Subject {
  id: ID;
  name: string;
  code: string;
  color: string;
}

export type Employment = "full-time" | "part-time";

export interface Availability {
  /** Days the teacher can teach (only used for part-time teachers). */
  days: DayIndex[];
  /** "HH:MM" */
  start: string;
  /** "HH:MM" */
  end: string;
}

export interface Teacher {
  id: ID;
  name: string;
  email: string;
  subjectIds: ID[];
  employment: Employment;
  /**
   * Part-time: contracted hours per week that must be met.
   * Full-time: maximum teaching hours per week.
   */
  weeklyHours: number;
  availability: Availability;
}

export interface CurriculumItem {
  id: ID;
  subjectId: ID;
  hoursPerWeek: number;
  /** Fixed teacher; null lets the generator pick one. */
  teacherId: ID | null;
}

export interface Group {
  id: ID;
  grade: string;
  name: string;
  curriculum: CurriculumItem[];
}

export interface Recess {
  id: ID;
  label: string;
  /** Recess happens after this period (1-based). */
  afterPeriod: number;
  durationMinutes: number;
}

export interface TimeConfig {
  days: DayIndex[];
  startTime: string;
  periodsPerDay: number;
  periodMinutes: number;
  /** Break between consecutive classes (passing time). */
  passingMinutes: number;
  recesses: Recess[];
}

export interface Lesson {
  id: ID;
  groupId: ID;
  subjectId: ID;
  teacherId: ID | null;
  /** null = not placed on the grid yet */
  day: DayIndex | null;
  /** 0-based period index */
  period: number | null;
}

export interface Schedule {
  id: ID;
  name: string;
  createdAt: number;
  updatedAt: number;
  seed: number;
  time: TimeConfig;
  lessons: Lesson[];
  /** Hash of the input data this schedule was generated from. */
  sourceHash: string;
  /**
   * Hash of the school day settings (Settings > School Day) this schedule was generated from.
   * Missing on schedules generated before this field existed.
   */
  settingsHash?: string;
  warnings: string[];
}

export interface SchoolSettings {
  schoolName: string;
  time: TimeConfig;
}

export interface AppData {
  version: 1;
  settings: SchoolSettings;
  subjects: Subject[];
  teachers: Teacher[];
  groups: Group[];
  schedules: Schedule[];
  activeScheduleId: ID | null;
}

export type ConflictKind =
  | "group-overlap"
  | "teacher-overlap"
  | "teacher-unavailable"
  | "teacher-unqualified"
  | "missing-teacher";

export interface Conflict {
  kind: ConflictKind;
  message: string;
  lessonIds: ID[];
}
