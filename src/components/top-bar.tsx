"use client";

import { AlertCircle, Check, Loader2, Save } from "lucide-react";
import { useStore } from "@/lib/store";
import { useToast } from "./ui/toast";
import { Button } from "./ui/primitives";
import { SchoolMenu } from "./school-menu";

export function TopBar() {
  const { saveStatus, saveError, saveNow } = useStore();
  const toast = useToast();

  return (
    <div className="relative z-30 border-b border-slate-200 bg-white/70 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <SchoolMenu />
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:flex" aria-live="polite">
            {saveStatus === "pending" && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
              </>
            )}
            {saveStatus === "saved" && (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" /> All changes saved
              </>
            )}
            {saveStatus === "error" && (
              <span className="flex items-center gap-1.5 text-red-600">
                <AlertCircle className="h-3.5 w-3.5" /> {saveError}
              </span>
            )}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (saveNow()) toast.success("Saved", "Your school data is stored in this browser.");
              else toast.error("Save failed", saveError ?? undefined);
            }}
          >
            <Save className="h-4 w-4" /> Save
          </Button>
        </div>
      </div>
    </div>
  );
}
