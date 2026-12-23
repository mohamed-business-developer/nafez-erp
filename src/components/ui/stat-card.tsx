import * as React from "react";
import { cn } from "@/lib/utils";

const iconBgTones = {
  indigo:
    "bg-indigo-50 text-indigo-600 border-indigo-100 dark:bg-indigo-950/70 dark:text-indigo-400 dark:border-indigo-800/70",
  violet:
    "bg-violet-50 text-violet-600 border-violet-100 dark:bg-violet-950/70 dark:text-violet-400 dark:border-violet-800/70",
  emerald:
    "bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-400 dark:border-emerald-800/70",
  amber:
    "bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-950/70 dark:text-amber-400 dark:border-amber-800/70",
  rose: "bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-950/70 dark:text-rose-400 dark:border-rose-800/70",
  slate:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
} as const;

export interface StatCardProps {
  label: string;
  value: string | number;
  meta?: string;
  icon?: React.ReactNode;
  tone?: keyof typeof iconBgTones;
  valueClassName?: string;
  borderless?: boolean;
}

export function StatCard({
  label,
  value,
  meta,
  icon,
  tone = "indigo",
  valueClassName,
  borderless = false,
}: StatCardProps) {
  return (
    <div
      className={cn(
        "p-4",
        borderless
          ? ""
          : "rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </span>
        {icon ? (
          <div
            className={cn(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border",
              iconBgTones[tone]
            )}
          >
            {icon}
          </div>
        ) : null}
      </div>
      <div
        className={cn(
          "mt-2 text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums sm:text-2xl",
          valueClassName
        )}
      >
        {value}
      </div>
      {meta ? (
        <div className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {meta}
        </div>
      ) : null}
    </div>
  );
}

export function KpiGrid({
  children,
  columns = 4,
}: {
  children: React.ReactNode;
  columns?: 2 | 3 | 4;
}) {
  const colClass =
    columns === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : columns === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4";

  return (
    <div
      className={cn(
        "grid overflow-hidden rounded-xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200/80 dark:divide-slate-800",
        colClass
      )}
    >
      {children}
    </div>
  );
}
