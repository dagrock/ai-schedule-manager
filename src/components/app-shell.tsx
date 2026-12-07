"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BookOpen, CalendarDays, GraduationCap, LayoutDashboard, Menu, Settings, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

export const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/subjects", label: "Subjects", icon: BookOpen },
  { href: "/teachers", label: "Teachers", icon: Users },
  { href: "/groups", label: "Grades & Groups", icon: GraduationCap },
  { href: "/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/settings", label: "School Day", icon: Settings },
] as const;

function Logo({ schoolName }: { schoolName?: string }) {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/30">
        <CalendarDays className="h-5 w-5" />
      </div>
      <div className="min-w-0 leading-tight">
        <p className="text-sm font-semibold text-slate-900">Timetable</p>
        <p className="truncate text-xs text-slate-500">{schoolName ?? "School Scheduler"}</p>
      </div>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <Icon className={cn("h-4.5 w-4.5", active ? "text-indigo-600" : "text-slate-400")} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children, schoolName }: { children: React.ReactNode; schoolName?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-slate-200 bg-white px-4 py-5 lg:flex print:hidden">
        <div className="px-2 pb-6">
          <Logo schoolName={schoolName} />
        </div>
        <NavLinks />
        <div className="mt-auto rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
          Data is stored in this browser. Export a backup from <span className="font-medium text-slate-700">School Day</span> to move it.
        </div>
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="animate-fade-in absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col bg-white px-4 py-5 shadow-xl">
            <div className="flex items-center justify-between px-2 pb-6">
              <Logo schoolName={schoolName} />
              <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:hidden print:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Logo schoolName={schoolName} />
        </div>
        {children}
      </div>
    </div>
  );
}

/** AppShell wired to the store, so the sidebar shows the configured school name. */
export function ConnectedAppShell({ children }: { children: React.ReactNode }) {
  const { data } = useStore();
  return <AppShell schoolName={data.settings.schoolName}>{children}</AppShell>;
}
