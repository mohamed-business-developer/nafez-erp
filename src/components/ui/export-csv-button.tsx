"use client";

import { Download } from "lucide-react";

export function ExportCsvButton({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        window.location.assign(href);
      }}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
    >
      <Download className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}
