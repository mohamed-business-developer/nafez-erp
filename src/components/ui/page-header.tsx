import * as React from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  eyebrowTone = "default",
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  eyebrowTone?: "default" | "studio" | "capital" | "hq";
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const toneStyles = {
    default:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    hq: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800/70",
    studio:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800/70",
    capital:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800/70",
  };

  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          {eyebrow ? (
            <span
              className={cn(
                "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                toneStyles[eyebrowTone]
              )}
            >
              {eyebrow}
            </span>
          ) : null}
        </div>
        <h1 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-xl">
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
