import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { getTheme } from "@/lib/theme-server";
import { LoginForm } from "@/components/auth/login-form";

async function LoginContent() {
  const [user, lang, theme] = await Promise.all([
    getSessionUser(),
    getLang(),
    getTheme(),
  ]);
  if (user) {
    redirect("/");
  }
  return <LoginForm lang={lang} initialTheme={theme} />;
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={<div className="min-h-screen bg-slate-100 dark:bg-slate-950" />}
    >
      <LoginContent />
    </Suspense>
  );
}
