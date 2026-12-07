"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, GraduationCap, Sparkles, Users, AlertTriangle } from "lucide-react";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, PageHeader } from "@/components/ui/primitives";
import { useConfirm } from "@/components/ui/modal";
import { demoData } from "@/lib/defaults";
import { replaceAndReload } from "@/lib/storage";
import { scheduleStats } from "@/lib/schedule-helpers";
import { cn } from "@/lib/utils";

export function Dashboard() {
  const { data } = useStore();
  const { confirm, dialog } = useConfirm();
  const empty = !data.subjects.length && !data.teachers.length && !data.groups.length;
  const active = data.schedules.find((s) => s.id === data.activeScheduleId) ?? data.schedules[0] ?? null;
  const stats = useMemo(() => (active ? scheduleStats(active, data) : null), [active, data]);

  // Demand (curriculum hours) vs capacity (sum of qualified teachers' hours) per subject.
  const coverage = useMemo(
    () =>
      data.subjects
        .map((s) => {
          const demand = data.groups.reduce((n, g) => n + g.curriculum.filter((c) => c.subjectId === s.id).reduce((a, c) => a + c.hoursPerWeek, 0), 0);
          const qualified = data.teachers.filter((t) => t.subjectIds.includes(s.id));
          const capacity = qualified.reduce((n, t) => n + t.weeklyHours, 0);
          return { s, demand, capacity, teachers: qualified.length };
        })
        .filter((r) => r.demand > 0 || r.teachers > 0),
    [data],
  );

  const loadDemo = async () => {
    if (!empty) {
      const ok = await confirm({
        title: "Replace current data with the demo school?",
        danger: true,
        confirmLabel: "Load demo",
        message: "All current subjects, teachers, groups and schedules will be replaced.",
      });
      if (!ok) return;
    }
    replaceAndReload(demoData());
  };

  const cards = [
    { label: "Subjects", value: data.subjects.length, icon: BookOpen, href: "/subjects", sub: "with custom colors" },
    {
      label: "Teachers",
      value: data.teachers.length,
      icon: Users,
      href: "/teachers",
      sub: `${data.teachers.filter((t) => t.employment === "full-time").length} full · ${data.teachers.filter((t) => t.employment === "part-time").length} part time`,
    },
    {
      label: "Groups",
      value: data.groups.length,
      icon: GraduationCap,
      href: "/groups",
      sub: `${new Set(data.groups.map((g) => g.grade)).size} grades`,
    },
    { label: "Schedule options", value: data.schedules.length, icon: CalendarDays, href: "/schedule", sub: active ? `Active: ${active.name}` : "None yet" },
  ];

  const steps = [
    { done: data.subjects.length > 0, label: "Add subjects", href: "/subjects" },
    { done: data.teachers.length > 0, label: "Add teachers", href: "/teachers" },
    { done: data.groups.some((g) => g.curriculum.length), label: "Set up grades & groups", href: "/groups" },
    { done: data.schedules.length > 0, label: "Generate a schedule", href: "/schedule" },
  ];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Overview of ${data.settings.schoolName}'s timetable setup.`}
        actions={
          <Button variant={empty ? "primary" : "outline"} onClick={loadDemo}>
            <Sparkles className="h-4 w-4" /> Load demo school
          </Button>
        }
      />

      {empty && (
        <Card className="mb-6 overflow-hidden border-indigo-100 bg-gradient-to-br from-indigo-600 to-violet-600 p-6 text-white sm:p-8">
          <h2 className="text-xl font-semibold">Welcome! Let&apos;s build your school timetable.</h2>
          <p className="mt-2 max-w-2xl text-sm text-indigo-100">
            Add subjects, teachers and groups, then let the generator build a conflict-free schedule for every group. You can fine-tune it by dragging
            lessons and breaks. Want to look around first? Load a demo school with 11 teachers and 6 groups.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" className="bg-white text-indigo-700 hover:bg-indigo-50" onClick={loadDemo}>
              <Sparkles className="h-4 w-4" /> Load demo school
            </Button>
            <Link href="/subjects" className="inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium text-white ring-1 ring-white/40 hover:bg-white/10">
              Start from scratch <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href}>
            <Card className="group flex items-center gap-4 p-5 transition-shadow hover:shadow-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <c.icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-500">{c.label}</p>
                <p className="text-2xl font-semibold text-slate-900 tabular-nums">{c.value}</p>
                <p className="truncate text-xs text-slate-400">{c.sub}</p>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-slate-500" />
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="font-semibold text-slate-900">Setup progress</h2>
          <p className="mb-4 text-sm text-slate-500">
            {steps.filter((s) => s.done).length} of {steps.length} steps complete
          </p>
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={s.href}>
                <Link href={s.href} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
                  <span className={cn("flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold", s.done ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500")}>
                    {s.done ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={cn("text-sm", s.done ? "text-slate-500 line-through" : "font-medium text-slate-800")}>{s.label}</span>
                </Link>
              </li>
            ))}
          </ol>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-slate-900">Active schedule</h2>
          {active && stats ? (
            <>
              <p className="mb-4 text-sm text-slate-500">{active.name}</p>
              <dl className="grid grid-cols-2 gap-3">
                {[
                  ["Lessons placed", `${stats.placed}/${stats.total}`, stats.unplaced ? "amber" : "green"],
                  ["Conflicts", stats.conflicts, stats.conflicts ? "red" : "green"],
                  ["Group gaps", stats.groupGaps, "slate"],
                  ["Part-timers short", stats.partTimeShort, stats.partTimeShort ? "amber" : "green"],
                ].map(([label, value, tone]) => (
                  <div key={label as string} className="rounded-xl bg-slate-50 p-3">
                    <dt className="text-xs text-slate-500">{label}</dt>
                    <dd
                      className={cn(
                        "text-xl font-semibold tabular-nums",
                        tone === "red" ? "text-red-600" : tone === "amber" ? "text-amber-600" : tone === "green" ? "text-emerald-600" : "text-slate-800",
                      )}
                    >
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              <Link href="/schedule" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline">
                Open schedule <ArrowRight className="h-4 w-4" />
              </Link>
            </>
          ) : (
            <div className="mt-6 flex flex-col items-center text-center">
              <CalendarDays className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm text-slate-500">No schedule generated yet.</p>
              <Link href="/schedule" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:underline">
                Go to schedule <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold text-slate-900">Subject coverage</h2>
          <p className="mb-4 text-sm text-slate-500">Weekly hours needed vs. qualified teachers&apos; hours</p>
          {coverage.length === 0 ? (
            <p className="text-sm text-slate-400">Add subjects and groups to see coverage.</p>
          ) : (
            <ul className="flex max-h-72 flex-col gap-3 overflow-y-auto pr-1">
              {coverage.map(({ s, demand, capacity, teachers }) => {
                const short = demand > capacity;
                return (
                  <li key={s.id}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                        <span className="truncate text-slate-700">{s.name}</span>
                      </span>
                      {short ? (
                        <Badge tone="red">
                          <AlertTriangle className="h-3 w-3" /> {demand}/{capacity} h
                        </Badge>
                      ) : (
                        <span className="text-xs text-slate-500 tabular-nums">
                          {demand}/{capacity} h · {teachers} t.
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full" style={{ width: `${capacity ? Math.min(100, (demand / capacity) * 100) : 100}%`, backgroundColor: short ? "#dc2626" : s.color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {dialog}
    </>
  );
}
