import type { AppData, CurriculumItem, Group, Subject, Teacher, TimeConfig } from "./types";

export const DEFAULT_TIME: TimeConfig = {
  days: [0, 1, 2, 3, 4],
  startTime: "07:30",
  periodsPerDay: 7,
  periodMinutes: 50,
  passingMinutes: 5,
  recesses: [
    { id: "rc_main", label: "Recess", afterPeriod: 3, durationMinutes: 30 },
    { id: "rc_short", label: "Break", afterPeriod: 5, durationMinutes: 10 },
  ],
};

export function emptyData(): AppData {
  return {
    version: 1,
    settings: { schoolName: "My School", time: DEFAULT_TIME },
    subjects: [],
    teachers: [],
    groups: [],
    schedules: [],
    activeScheduleId: null,
  };
}

const S = (id: string, name: string, code: string, color: string): Subject => ({ id, name, code, color });

export function demoData(): AppData {
  const subjects: Subject[] = [
    S("s_math", "Mathematics", "MAT", "#2563eb"),
    S("s_lang", "Language Arts", "LAN", "#dc2626"),
    S("s_sci", "Science", "SCI", "#16a34a"),
    S("s_hist", "History", "HIS", "#ca8a04"),
    S("s_geo", "Geography", "GEO", "#0d9488"),
    S("s_fr", "French", "FRE", "#9333ea"),
    S("s_pe", "Physical Education", "PE", "#ea580c"),
    S("s_art", "Art", "ART", "#db2777"),
    S("s_mus", "Music", "MUS", "#4f46e5"),
    S("s_cs", "Computer Science", "CS", "#475569"),
  ];
  const all = [0, 1, 2, 3, 4];
  const FT = (id: string, name: string, subjectIds: string[], weeklyHours = 25): Teacher => ({
    id,
    name,
    email: `${name.split(" ")[0].toLowerCase()}@school.edu`,
    subjectIds,
    employment: "full-time",
    weeklyHours,
    availability: { days: all, start: "07:30", end: "14:20" },
  });
  const PT = (id: string, name: string, subjectIds: string[], weeklyHours: number, days: number[], start: string, end: string): Teacher => ({
    id,
    name,
    email: `${name.split(" ")[0].toLowerCase()}@school.edu`,
    subjectIds,
    employment: "part-time",
    weeklyHours,
    availability: { days, start, end },
  });
  const teachers: Teacher[] = [
    FT("t_ana", "Ana Martínez", ["s_math"]),
    FT("t_carlos", "Carlos Rivera", ["s_math", "s_cs"]),
    FT("t_laura", "Laura Gómez", ["s_lang", "s_hist"]),
    FT("t_sofia", "Sofía Herrera", ["s_lang", "s_fr"]),
    FT("t_david", "David Chen", ["s_hist", "s_geo"]),
    FT("t_miguel", "Miguel Torres", ["s_sci"]),
    PT("t_elena", "Elena Ruiz", ["s_sci"], 8, all, "07:30", "10:10"),
    PT("t_pierre", "Pierre Dubois", ["s_fr"], 12, [1, 2, 3], "07:30", "14:20"),
    PT("t_jorge", "Jorge Navarro", ["s_pe"], 12, all, "10:40", "14:20"),
    PT("t_valeria", "Valeria Castro", ["s_art"], 12, [0, 2, 4], "07:30", "14:20"),
    PT("t_tomas", "Tomás Ortega", ["s_mus"], 6, [3, 4], "07:30", "12:25"),
  ];
  const plan: [string, number][] = [
    ["s_math", 6], ["s_lang", 6], ["s_sci", 4], ["s_hist", 3], ["s_geo", 2],
    ["s_fr", 3], ["s_pe", 2], ["s_art", 2], ["s_mus", 1], ["s_cs", 1],
  ];
  const groups: Group[] = [];
  for (const grade of ["1st Grade", "2nd Grade", "3rd Grade"]) {
    for (const name of ["A", "B"]) {
      const gid = `g_${grade[0]}${name.toLowerCase()}`;
      const curriculum: CurriculumItem[] = plan.map(([subjectId, hoursPerWeek]) => ({
        id: `${gid}_${subjectId}`,
        subjectId,
        hoursPerWeek,
        teacherId: null,
      }));
      groups.push({ id: gid, grade, name, curriculum });
    }
  }
  // Example of a fixed assignment: Ana always teaches Math to 1st Grade A.
  groups[0].curriculum[0].teacherId = "t_ana";

  return {
    version: 1,
    settings: { schoolName: "Riverside Elementary", time: DEFAULT_TIME },
    subjects,
    teachers,
    groups,
    schedules: [],
    activeScheduleId: null,
  };
}
