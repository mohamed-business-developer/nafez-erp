"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";
import { setLanguageAction } from "@/app/actions/auth";
import type { Lang } from "@/lib/i18n";

export function LanguageToggle({
  lang,
  dark = false,
}: {
  lang: Lang;
  dark?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const nextLang: Lang = lang === "ar" ? "en" : "ar";

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          await setLanguageAction(nextLang);
          router.refresh();
        });
      }}
      className={
        dark
          ? "inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700 cursor-pointer"
          : "inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
      }
    >
      <Languages className="h-3.5 w-3.5" />
      <span>{lang === "ar" ? "English" : "العربية"}</span>
    </button>
  );
}
