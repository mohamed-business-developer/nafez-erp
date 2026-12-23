"use client";

import { useState } from "react";
import { Paperclip, CheckCircle2, Loader2 } from "lucide-react";

export function FileUploadInput({
  label,
  onUploaded,
}: {
  label: string;
  onUploaded: (result: { url: string; fileName: string }) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadedName, setUploadedName] = useState("");
  const [error, setError] = useState("");

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/uploads", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }
      setUploadedName(json.fileName);
      onUploaded({ url: json.url, fileName: json.fileName });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/40 cursor-pointer">
        <span className="flex items-center gap-2 min-w-0">
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400 shrink-0" />
          ) : uploadedName ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <Paperclip className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
          )}
          <span className="truncate">
            {uploadedName ? uploadedName : label}
          </span>
        </span>
        <span className="text-[10px] font-normal text-slate-400 shrink-0">
          PDF / PNG / DOCX (5MB)
        </span>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.xlsx,.csv,.txt"
          onChange={handleFileChange}
          className="sr-only"
        />
      </label>
      {error ? (
        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}
    </div>
  );
}
