"use client";

import { useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { CheckCircle2, Download, FileUp, XCircle } from "lucide-react";
import { useStore } from "@/lib/store";
import { csvSubjectRow } from "@/lib/validation";
import { Modal } from "@/components/ui/modal";
import { Badge, Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { PALETTE, cn, downloadBlob, uid } from "@/lib/utils";

interface Row {
  line: number;
  name: string;
  code: string;
  color: string;
  error?: string;
}

const TEMPLATE = "name,code,color\nMathematics,MAT,#2563eb\nLanguage Arts,LAN,#dc2626\nScience,SCI,\n";

function parseCsv(text: string, existingNames: Set<string>, existingCount: number): Row[] {
  const parsed = Papa.parse<string[]>(text.trim(), { skipEmptyLines: true });
  let rows = parsed.data;
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  let idx = { name: 0, code: 1, color: 2 };
  if (header.includes("name")) {
    idx = { name: header.indexOf("name"), code: header.indexOf("code"), color: header.indexOf("color") };
    rows = rows.slice(1);
  }
  const seen = new Set<string>();
  let colorI = existingCount;
  return rows.map((r, i) => {
    const name = (r[idx.name] ?? "").trim();
    const code = (idx.code >= 0 ? r[idx.code] ?? "" : "").trim().toUpperCase();
    const rawColor = (idx.color >= 0 ? r[idx.color] ?? "" : "").trim();
    const color = rawColor || PALETTE[colorI++ % PALETTE.length];
    const res = csvSubjectRow.safeParse({ name, code, color });
    let error = res.success ? undefined : res.error.issues[0].message;
    const key = name.toLowerCase();
    if (!error && existingNames.has(key)) error = "already exists";
    if (!error && seen.has(key)) error = "duplicate in file";
    seen.add(key);
    return { line: i + 1, name, code, color, error };
  });
}

export function CsvImport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const toast = useToast();
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(
    () => (text.trim() ? parseCsv(text, new Set(data.subjects.map((s) => s.name.toLowerCase())), data.subjects.length) : []),
    [text, data.subjects],
  );
  const valid = rows.filter((r) => !r.error);

  const close = () => {
    setText("");
    setFileName(null);
    onClose();
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 1_000_000) {
      toast.error("File too large", "CSV files must be under 1 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setText(String(reader.result ?? ""));
      setFileName(f.name);
    };
    reader.onerror = () => toast.error("Could not read file");
    reader.readAsText(f);
  };

  const doImport = () => {
    dispatch({
      type: "addSubjects",
      subjects: valid.map((r) => ({ id: uid("s"), name: r.name, code: r.code, color: r.color.toLowerCase() })),
    });
    toast.success(`Imported ${valid.length} subject${valid.length === 1 ? "" : "s"}`, rows.length > valid.length ? `${rows.length - valid.length} row(s) skipped` : undefined);
    close();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Import subjects from CSV"
      description="Columns: name (required), code (optional, ≤ 6 chars), color (optional, #RRGGBB). A header row is optional."
      footer={
        <>
          <Button variant="ghost" onClick={() => downloadBlob(new Blob([TEMPLATE], { type: "text/csv" }), "subjects-template.csv")} className="mr-auto">
            <Download className="h-4 w-4" /> Template
          </Button>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={doImport} disabled={!valid.length}>
            Import {valid.length || ""} subject{valid.length === 1 ? "" : "s"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            onFile(e.dataTransfer.files[0]);
          }}
          onClick={() => fileRef.current?.click()}
          className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-200 px-6 py-8 text-center transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
        >
          <FileUp className="mb-2 h-8 w-8 text-indigo-500" />
          <p className="text-sm font-medium text-slate-700">{fileName ?? "Drop a .csv file here or click to browse"}</p>
          <p className="text-xs text-slate-500">…or paste the contents below</p>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setFileName(null);
          }}
          rows={4}
          placeholder={"name,code,color\nMathematics,MAT,#2563eb"}
          className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
          aria-label="CSV content"
        />
        {rows.length > 0 && (
          <div>
            <div className="mb-2 flex gap-2">
              <Badge tone="green">{valid.length} valid</Badge>
              {rows.length - valid.length > 0 && <Badge tone="red">{rows.length - valid.length} with errors</Badge>}
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Color</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.line} className={cn("border-t border-slate-100", r.error && "bg-red-50/50")}>
                      <td className="px-3 py-1.5 text-slate-400">{r.line}</td>
                      <td className="px-3 py-1.5">{r.name || <span className="text-slate-400">—</span>}</td>
                      <td className="px-3 py-1.5 font-mono text-xs">{r.code}</td>
                      <td className="px-3 py-1.5">
                        <span className="inline-block h-4 w-4 rounded" style={{ backgroundColor: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : "transparent" }} />
                      </td>
                      <td className="px-3 py-1.5">
                        {r.error ? (
                          <span className="flex items-center gap-1 text-xs text-red-600">
                            <XCircle className="h-3.5 w-3.5" /> {r.error}
                          </span>
                        ) : (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
