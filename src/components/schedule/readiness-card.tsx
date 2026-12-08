"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, ClipboardCheck, XCircle } from "lucide-react";
import { issueHref, type FeasibilityIssue } from "@/lib/feasibility";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const VISIBLE = 5;

/** Pre-generation checks: what will go wrong before the user presses Generate. Each issue links to the item to fix. */
export function ReadinessCard({ issues, className }: { issues: FeasibilityIssue[]; className?: string }) {
  const [showAll, setShowAll] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  const shown = showAll ? issues : issues.slice(0, VISIBLE);

  const summary = errors
    ? `${errors} ${errors === 1 ? "problem" : "problems"} to fix before generating`
    : warnings
      ? `Ready, with ${warnings} ${warnings === 1 ? "warning" : "warnings"}`
      : "Ready to generate. All checks passed.";

  return (
    <section
      aria-label="Readiness"
      className={cn(
        "rounded-xl border text-left",
        errors ? "border-red-200 bg-red-50/60" : warnings ? "border-amber-200 bg-amber-50/60" : "border-emerald-200 bg-emerald-50/60",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        disabled={!issues.length}
        aria-expanded={!collapsed}
        className="flex w-full items-center gap-3 px-4 py-3 text-left disabled:cursor-default"
      >
        {errors ? (
          <XCircle className="h-5 w-5 shrink-0 text-red-600" />
        ) : warnings ? (
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        ) : (
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
        )}
        <span className="flex-1">
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ClipboardCheck className="h-4 w-4 text-slate-400" /> Readiness
          </span>
          <span className="text-sm text-slate-600">{summary}</span>
        </span>
        {errors > 0 && <Badge tone="red">{errors} {errors === 1 ? "error" : "errors"}</Badge>}
        {warnings > 0 && <Badge tone="amber">{warnings} {warnings === 1 ? "warning" : "warnings"}</Badge>}
        {issues.length > 0 && <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", collapsed && "-rotate-90")} />}
      </button>

      {!collapsed && issues.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-black/5 px-2 py-2">
          {shown.map((issue) => (
            <li key={issue.key}>
              <Link
                href={issueHref(issue.target)}
                className="group flex items-start gap-2.5 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-white/80"
              >
                {issue.severity === "error" ? (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                )}
                <span className="flex-1">{issue.message}</span>
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 group-hover:text-slate-500" />
              </Link>
            </li>
          ))}
          {issues.length > VISIBLE && (
            <li>
              <button
                type="button"
                onClick={() => setShowAll((s) => !s)}
                className="px-2 py-1.5 text-sm font-medium text-indigo-600 hover:underline"
              >
                {showAll ? "Show fewer" : `Show all ${issues.length}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
