"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckSquare,
  LayoutDashboard,
  Rocket,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { Lang } from "@/lib/i18n";

export interface CommandRecord {
  id: string;
  label: string;
  sublabel?: string;
  href: string;
  group: "module" | "venture" | "member";
}

export function CommandPalette({
  open,
  onClose,
  lang,
  records,
}: {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  records: CommandRecord[];
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const isAr = lang === "ar";

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records.slice(0, 12);
    return records
      .filter((r) =>
        `${r.label} ${r.sublabel ?? ""} ${r.group}`.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [records, query]);

  const clampedIdx = Math.min(activeIndex, Math.max(0, filtered.length - 1));

  function handleClose() {
    setQuery("");
    setActiveIndex(0);
    onClose();
  }

  function navigate(href: string) {
    handleClose();
    router.push(href);
  }

  if (!open) return null;

  const groupLabel: Record<CommandRecord["group"], string> = {
    module: isAr ? "الوحدات" : "Modules",
    venture: "Nafez Studio",
    member: isAr ? "الفريق" : "People",
  };

  function renderIcon(rec: CommandRecord) {
    if (rec.group === "venture")
      return <Rocket className="h-3.5 w-3.5 text-violet-500 shrink-0" />;
    if (rec.group === "member")
      return <Users className="h-3.5 w-3.5 text-cyan-500 shrink-0" />;
    if (rec.href === "/finance")
      return <Wallet className="h-3.5 w-3.5 text-sky-500 shrink-0" />;
    if (rec.href === "/studio")
      return <Rocket className="h-3.5 w-3.5 text-violet-500 shrink-0" />;
    if (rec.href === "/approvals")
      return <CheckSquare className="h-3.5 w-3.5 text-amber-500 shrink-0" />;
    if (rec.href === "/vault")
      return <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />;
    return <LayoutDashboard className="h-3.5 w-3.5 text-indigo-500 shrink-0" />;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 pt-[12vh] px-4 backdrop-blur-xs dark:bg-black/70"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            handleClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIndex((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && filtered[clampedIdx]) {
            e.preventDefault();
            navigate(filtered[clampedIdx].href);
          }
        }}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-3.5 py-2.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={
              isAr
                ? "بحث سريع: مشروع، صفقة، موظف، وحدة ERP..."
                : "Jump to module, venture, deal, or team member..."
            }
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80 p-1.5">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              {isAr ? "لا توجد نتائج مطابقة" : "No matching ERP records"}
            </p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.href)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-xs transition-none cursor-pointer ${
                  idx === clampedIdx
                    ? "bg-indigo-50 text-indigo-900 dark:bg-indigo-950/70 dark:text-indigo-100"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60"
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {renderIcon(item)}
                  <span className="min-w-0">
                    <span className="block font-semibold truncate">
                      {item.label}
                    </span>
                    {item.sublabel ? (
                      <span className="block text-[11px] text-slate-400 truncate">
                        {item.sublabel}
                      </span>
                    ) : null}
                  </span>
                </span>
                <span className="flex items-center gap-2 shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {groupLabel[item.group]}
                  <ArrowUpRight className="h-3 w-3 rtl:rotate-180" />
                </span>
              </button>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3.5 py-2 text-[10px] text-slate-400 dark:border-slate-800 dark:bg-slate-950/60">
          <span>{isAr ? "تنقل بالأسهم ↑↓ و Enter للفتح" : "↑↓ Navigate • Enter to open"}</span>
          <span dir="ltr" className="font-mono">ESC</span>
        </div>
      </div>
    </div>
  );
}
