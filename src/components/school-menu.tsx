"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, School, Settings2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { schoolNameSchema } from "@/lib/validation";
import { Button, Input } from "./ui/primitives";
import { useToast } from "./ui/toast";

/** Header dropdown: shows the school name and lets you rename it. */
export function SchoolMenu() {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const schoolName = data.settings.schoolName;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(schoolName);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    setEditing(false);
    setError(null);
  };

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const startEditing = () => {
    setDraft(schoolName);
    setError(null);
    setEditing(true);
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const res = schoolNameSchema.safeParse(draft);
    if (!res.success) {
      setError(res.error.issues[0]?.message ?? "Invalid name");
      return;
    }
    dispatch({ type: "setSchoolName", name: res.data });
    toast.success("School name saved", res.data);
    close();
  };

  return (
    <div className="relative min-w-0" ref={ref}>
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex max-w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
      >
        <School className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{schoolName}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
      </button>

      {open && (
        <div role="menu" className="animate-fade-in absolute left-0 z-40 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <div className="px-3 py-2">
            <p className="text-xs text-slate-500">School</p>
            <p className="truncate text-sm font-semibold text-slate-900">{schoolName}</p>
          </div>
          <div className="my-1 border-t border-slate-100" />
          {editing ? (
            <form onSubmit={save} noValidate className="flex flex-col gap-2 p-2">
              <label htmlFor="school-name-input" className="text-xs font-medium text-slate-600">
                School name
              </label>
              <Input
                id="school-name-input"
                autoFocus
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setError(null);
                }}
                invalid={!!error}
              />
              {error && <p className="text-xs text-red-600">{error}</p>}
              <Button type="submit" size="sm">
                Save
              </Button>
            </form>
          ) : (
            <button
              type="button"
              role="menuitem"
              onClick={startEditing}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
            >
              <Settings2 className="h-4 w-4 text-slate-400" /> Configuration
            </button>
          )}
        </div>
      )}
    </div>
  );
}
