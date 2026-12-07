"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { exportGridCsv, exportListCsv, exportPdf, type ExportCtx, type ViewMode } from "@/lib/export";

export function ExportMenu({ ctx, mode, entityId, entityLabel }: { ctx: ExportCtx; mode: ViewMode; entityId: string | null; entityLabel: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = async (label: string, fn: () => void | Promise<void>) => {
    setOpen(false);
    setBusy(true);
    try {
      await fn();
      toast.success("Export ready", label);
    } catch (e) {
      console.error(e);
      toast.error("Export failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const all = mode === "group" ? "all groups" : "all teachers";
  const items = [
    { icon: FileText, label: `PDF — ${entityLabel}`, disabled: !entityId, fn: () => exportPdf(mode, ctx, entityId!) },
    { icon: FileText, label: `PDF — ${all}`, fn: () => exportPdf(mode, ctx) },
    { icon: FileSpreadsheet, label: `CSV — ${entityLabel}`, disabled: !entityId, fn: () => exportGridCsv(mode, ctx, entityId!) },
    { icon: FileSpreadsheet, label: `CSV — ${all} (grids)`, fn: () => exportGridCsv(mode, ctx) },
    { icon: FileSpreadsheet, label: "CSV — every lesson (list)", fn: () => exportListCsv(ctx) },
  ];

  return (
    <div className="relative" ref={ref}>
      <Button variant="outline" onClick={() => setOpen((o) => !o)} loading={busy} aria-haspopup="menu" aria-expanded={open}>
        {!busy && <Download className="h-4 w-4" />} Export <ChevronDown className="h-4 w-4" />
      </Button>
      {open && (
        <div role="menu" className="animate-fade-in absolute right-0 z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          {items.map((it) => (
            <button
              key={it.label}
              role="menuitem"
              disabled={it.disabled}
              onClick={() => run(it.label, it.fn)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <it.icon className="h-4 w-4 text-slate-400" />
              <span className="truncate">{it.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
