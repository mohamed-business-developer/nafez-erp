"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Moon, Sun } from "lucide-react";
import { setThemeAction } from "@/app/actions/auth";
import { THEME_COOKIE_NAME, type Theme } from "@/lib/theme";
import type { Lang } from "@/lib/i18n";

function applyThemeToDocument(next: Theme) {
  const root = document.documentElement;
  if (next === "dark") {
    root.classList.add("dark");
    root.style.colorScheme = "dark";
  } else {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
  }
  try {
    localStorage.setItem(THEME_COOKIE_NAME, next);
  } catch {
    // ignore storage errors
  }
}

export function ThemeToggle({
  initialTheme = "light",
  lang,
  darkSurface = false,
}: {
  initialTheme?: Theme;
  lang: Lang;
  darkSurface?: boolean;
}) {
  const router = useRouter();
  const [optimisticTheme, setOptimisticTheme] = useState<Theme | null>(null);
  const [, startTransition] = useTransition();

  const theme: Theme = optimisticTheme ?? initialTheme;

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const isDark = theme === "dark";
  const nextTheme: Theme = isDark ? "light" : "dark";
  const label = isDark
    ? lang === "ar"
      ? "فاتح"
      : "Light"
    : lang === "ar"
      ? "داكن"
      : "Dark";

  return (
    <button
      type="button"
      aria-label={
        isDark
          ? lang === "ar"
            ? "التبديل إلى الوضع الفاتح"
            : "Switch to light mode"
          : lang === "ar"
            ? "التبديل إلى الوضع الداكن"
            : "Switch to dark mode"
      }
      title={label}
      onClick={() => {
        setOptimisticTheme(nextTheme);
        applyThemeToDocument(nextTheme);
        startTransition(async () => {
          await setThemeAction(nextTheme);
          router.refresh();
        });
      }}
      className={
        darkSurface
          ? "inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 cursor-pointer"
          : "inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
      }
    >
      {isDark ? (
        <Sun className="h-3.5 w-3.5 text-amber-400" />
      ) : (
        <Moon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-300" />
      )}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
