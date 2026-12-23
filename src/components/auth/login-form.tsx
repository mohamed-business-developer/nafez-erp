"use client";

import { useActionState, useRef } from "react";
import { loginAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { LanguageToggle } from "@/components/shell/language-toggle";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import type { Lang } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";

const DEMO_ACCOUNTS = [
  {
    email: "founder@nafez.vc",
    labelAr: "المؤسس والشريك الإداري",
    labelEn: "Founder / Managing Partner",
    badge: "FOUNDER",
  },
  {
    email: "finance@nafez.vc",
    labelAr: "المالية والعمليات",
    labelEn: "Finance & Ops Lead",
    badge: "FINANCE_OPS",
  },
  {
    email: "studio@nafez.vc",
    labelAr: "مدير Nafez Studio",
    labelEn: "Studio Lead",
    badge: "STUDIO_LEAD",
  },
  {
    email: "dev@nafez.vc",
    labelAr: "مهندس برمجيات (باني شركات)",
    labelEn: "Staff Product Engineer",
    badge: "TEAM_MEMBER",
  },
  {
    email: "design@nafez.vc",
    labelAr: "مصممة منتجات (الخدمات المشتركة)",
    labelEn: "Product Designer (Shared)",
    badge: "TEAM_MEMBER",
  },
  {
    email: "eir@nafez.vc",
    labelAr: "رائد أعمال مقيم (EIR)",
    labelEn: "Venture Founder / EIR",
    badge: "VENTURE_FOUNDER",
  },
];

export function LoginForm({
  lang,
  initialTheme = "light",
}: {
  lang: Lang;
  initialTheme?: Theme;
}) {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  const isAr = lang === "ar";

  function fillDemo(email: string) {
    if (emailRef.current) emailRef.current.value = email;
    if (passRef.current) passRef.current.value = "nafez123";
  }

  return (
    <div
      dir={isAr ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-100 dark:bg-[#090d16] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 overflow-hidden rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl">
        {/* Brand Panel */}
        <div className="bg-slate-900 dark:bg-slate-950 p-7 sm:p-8 text-white flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-emerald-500 text-base font-extrabold">
                  NV
                </div>
                <div dir="ltr" className="text-left">
                  <h1 className="text-lg font-extrabold tracking-tight">
                    Nafez Venture
                  </h1>
                  <p className="text-[11px] text-slate-400">
                    Venture Builder Operating System
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeToggle initialTheme={initialTheme} lang={lang} darkSurface />
                <LanguageToggle lang={lang} dark />
              </div>
            </div>

            <div className="mt-8 space-y-3">
              <h2 className="text-xl sm:text-2xl font-bold leading-snug">
                {isAr
                  ? "نظام التشغيل الإداري لباني الشركات — Nafez Venture"
                  : "Venture Builder Operating System — Nafez Venture"}
              </h2>
              <p className="text-sm leading-relaxed text-slate-300">
                {isAr
                  ? "منظومة متكاملة لإدارة Nafez HQ (مصر) ومصنع الشركات Nafez Studio من الفكرة حتى التأسيس والانفصال، مع حصص (20%–40%) وتوزيع وقت الفريق والرواتب المركزية بعملتَي EGP/USD."
                  : "Unified Venture Builder ERP linking Nafez HQ LLC operations (EGP/USD), Nafez Studio 20%–40% equity venture builds, squad allocations, actual-cost payroll recharges & spin-out SPVs."}
              </p>
            </div>
          </div>

          <div dir="ltr" className="mt-8 grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-xs font-bold text-indigo-400">Nafez HQ</div>
              <div className="mt-1 text-[11px] text-slate-400">
                {isAr ? "EGP محلي / USD مجمّع" : "LLC • EGP/USD Ops"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-xs font-bold text-violet-400">Nafez Studio</div>
              <div className="mt-1 text-[11px] text-slate-400">
                {isAr ? "بناء وحصص 20–40%" : "20–40% Equity Builds"}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-xs font-bold text-sky-400">Spin-Out SPVs</div>
              <div className="mt-1 text-[11px] text-slate-400">
                {isAr ? "نقل الرواتب والكيان" : "Entity & Payroll Cutover"}
              </div>
            </div>
          </div>
        </div>

        {/* Login Form */}
        <div className="p-7 sm:p-8 flex flex-col justify-between bg-white dark:bg-slate-900">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {isAr ? "تسجيل الدخول" : "Sign in to Nafez Venture"}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isAr
                ? "استخدم حساب الشركة أو اختر حساب تجربة لاختبار الصلاحيات."
                : "Sign in with your company credentials or click a demo role below."}
            </p>

            <form action={formAction} className="mt-6 space-y-4">
              <div>
                <Label htmlFor="email">
                  {isAr ? "البريد الإلكتروني" : "Email Address"}
                </Label>
                <Input
                  ref={emailRef}
                  id="email"
                  name="email"
                  type="email"
                  required
                  defaultValue="founder@nafez.vc"
                  placeholder="founder@nafez.vc"
                />
              </div>

              <div>
                <Label htmlFor="password">
                  {isAr ? "كلمة المرور" : "Password"}
                </Label>
                <Input
                  ref={passRef}
                  id="password"
                  name="password"
                  type="password"
                  required
                  defaultValue="nafez123"
                />
              </div>

              {state?.error ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300">
                  {state.error}
                </div>
              ) : null}

              <Button
                type="submit"
                variant="accent"
                size="lg"
                disabled={isPending}
                className="w-full"
              >
                {isPending
                  ? isAr
                    ? "جاري الدخول..."
                    : "Signing in..."
                  : isAr
                    ? "دخول للنظام"
                    : "Sign In"}
              </Button>
            </form>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
            <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <span>
                {isAr
                  ? "حسابات تجريبية سريعة (كلمة المرور: nafez123)"
                  : "Quick Role Switcher (password: nafez123)"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemo(acc.email)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-start transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/40 cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                    {isAr ? acc.labelAr : acc.labelEn}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {acc.email}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
