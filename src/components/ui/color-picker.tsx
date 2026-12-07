"use client";

import { Check } from "lucide-react";
import { PALETTE, cn, readableText } from "@/lib/utils";

export function ColorPicker({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-full ring-offset-2 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
            value.toLowerCase() === c && "ring-2 ring-slate-900",
          )}
          style={{ backgroundColor: c }}
          aria-label={`Color ${c}`}
          aria-pressed={value.toLowerCase() === c}
        >
          {value.toLowerCase() === c && <Check className="h-4 w-4" style={{ color: readableText(c) }} />}
        </button>
      ))}
      <label
        className={cn(
          "relative flex h-8 cursor-pointer items-center gap-2 rounded-full border px-2 text-xs font-medium text-slate-600 hover:bg-slate-50",
          invalid ? "border-red-300" : "border-slate-200",
        )}
      >
        <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: value }} />
        Custom
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Custom color"
        />
      </label>
    </div>
  );
}
