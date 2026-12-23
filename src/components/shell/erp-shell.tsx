"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  LayoutDashboard,
  CheckSquare,
  Rocket,
  Wallet,
  Users,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  Calendar,
  Bell,
  CheckCheck,
  Search,
  Plus,
  PanelLeftClose,
  PanelLeftOpen,
  KeyRound,
  type LucideIcon,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";
import {
  canApproveExpenses,
  canApproveLeaves,
  canViewStudio,
  type SessionViewer,
} from "@/lib/rbac";
import { logoutAction } from "@/app/actions/auth";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { LanguageToggle } from "./language-toggle";
import { ThemeToggle } from "./theme-toggle";
import { CommandPalette, type CommandRecord } from "./command-palette";
import type { Theme } from "@/lib/theme";

export interface ShellNotification {
  id: string;
  title: string;
  titleAr: string;
  body: string;
  href: string;
  category: string;
  read: boolean;
  createdAt: Date;
}

export interface ShellSearchIndex {
  ventures: {
    id: string;
    name: string;
    nameAr: string;
    sector: string;
    stage: string;
  }[];
  members: {
    id: string;
    name: string;
    nameAr: string;
    title: string;
    titleAr: string;
    arm: string;
  }[];
}

export function ErpShell({
  viewer,
  lang,
  initialTheme = "light",
  pendingApprovalsCount,
  notifications,
  searchIndex,
  children,
}: {
  viewer: SessionViewer;
  lang: Lang;
  initialTheme?: Theme;
  pendingApprovalsCount: number;
  notifications: ShellNotification[];
  searchIndex?: ShellSearchIndex;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const t = dict[lang];
  const isAr = lang === "ar";

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showApprovals =
    canApproveExpenses(viewer.role) || canApproveLeaves(viewer.role);
  const showStudio = canViewStudio(viewer.role);
  const unreadCount = notifications.filter((n) => !n.read).length;

  interface NavItem {
    href: string;
    label: string;
    icon: LucideIcon;
    visible: boolean;
    accent: string;
    badge?: number;
  }

  const navGroups = useMemo<{ title: string; items: NavItem[] }[]>(
    () =>
      [
        {
          title: t.navSections.overview,
          items: [
            {
              href: "/",
              label: t.nav.hq,
              icon: LayoutDashboard,
              visible: true,
              accent: "text-indigo-600 dark:text-indigo-400",
            },
            {
              href: "/approvals",
              label: t.nav.approvals,
              icon: CheckSquare,
              visible: showApprovals,
              badge: pendingApprovalsCount,
              accent: "text-amber-600 dark:text-amber-400",
            },
          ].filter((i) => i.visible),
        },
        {
          title: t.navSections.arms,
          items: [
            {
              href: "/studio",
              label: t.nav.studio,
              icon: Rocket,
              visible: showStudio,
              accent: "text-violet-600 dark:text-violet-400",
            },
          ].filter((i) => i.visible),
        },
        {
          title: t.navSections.ops,
          items: [
            {
              href: "/finance",
              label: t.nav.finance,
              icon: Wallet,
              visible: true,
              accent: "text-sky-600 dark:text-sky-400",
            },
            {
              href: "/team",
              label: t.nav.team,
              icon: Users,
              visible: true,
              accent: "text-cyan-600 dark:text-cyan-400",
            },
            {
              href: "/vault",
              label: t.nav.vault,
              icon: ShieldCheck,
              visible: true,
              accent: "text-slate-600 dark:text-slate-300",
            },
            {
              href: "/access",
              label: t.nav.access,
              icon: KeyRound,
              visible: true,
              accent: "text-indigo-600 dark:text-indigo-400",
            },
          ].filter((i) => i.visible),
        },
      ].filter((g) => g.items.length > 0),
    [t, showApprovals, pendingApprovalsCount, showStudio]
  );

  const allItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
  const currentItem =
    allItems.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) ?? allItems[0];

  const commandRecords = useMemo<CommandRecord[]>(() => {
    const list: CommandRecord[] = allItems.map((item) => ({
      id: `mod-${item.href}`,
      label: item.label,
      sublabel: item.href,
      href: item.href,
      group: "module",
    }));
    if (searchIndex) {
      for (const v of searchIndex.ventures) {
        list.push({
          id: `v-${v.id}`,
          label: isAr ? v.nameAr : v.name,
          sublabel: `${v.sector} • ${t.ventureStages[v.stage as keyof typeof t.ventureStages] ?? v.stage}`,
          href: `/studio/${v.id}`,
          group: "venture",
        });
      }
      for (const m of searchIndex.members) {
        list.push({
          id: `m-${m.id}`,
          label: isAr ? m.nameAr : m.name,
          sublabel: `${isAr ? m.titleAr : m.title} • ${m.arm}`,
          href: "/team",
          group: "member",
        });
      }
    }
    return list;
  }, [allItems, searchIndex, isAr, t]);

  const quickActions = [
    {
      label: isAr ? "تقديم طلب صرف / فاتورة" : "Submit Expense / Invoice",
      href: "/finance",
      icon: Wallet,
      visible: true,
    },
    {
      label: isAr ? "طلب إجازة (PTO)" : "Request PTO / Leave",
      href: "/team",
      icon: Users,
      visible: true,
    },
    {
      label: isAr ? "إضافة وثيقة بالخزينة" : "Upload Vault Document",
      href: "/vault",
      icon: ShieldCheck,
      visible: true,
    },
    {
      label: isAr ? "إدارة مشاريع Nafez Studio" : "Open Nafez Studio",
      href: "/studio",
      icon: Rocket,
      visible: showStudio,
    },
  ].filter((a) => a.visible);

  const displayName = lang === "ar" ? viewer.nameAr : viewer.name;
  const roleLabel =
    t.roles[viewer.role as keyof typeof t.roles] ?? viewer.role;
  const initials = viewer.name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  function renderSidebar(isMobileDrawer: boolean) {
    const compact = collapsed && !isMobileDrawer;
    return (
      <div className="flex h-full flex-col justify-between bg-white text-slate-700 dark:bg-[#0b101b] dark:text-slate-300">
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div
            className={cn(
              "flex h-14 items-center border-b border-slate-200/90 dark:border-slate-800/90",
              compact ? "justify-center px-2" : "justify-between px-4"
            )}
          >
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 min-w-0"
              title="Nafez Venture ERP"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-emerald-500 text-xs font-extrabold text-white">
                NV
              </div>
              {!compact ? (
                <div dir="ltr" className="text-left min-w-0">
                  <div className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
                    Nafez Venture
                  </div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 truncate">
                    Enterprise ERP
                  </div>
                </div>
              ) : null}
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            ) : !compact ? (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label={isAr ? "تصغير القائمة" : "Collapse sidebar"}
                title={isAr ? "تصغير القائمة" : "Collapse sidebar"}
                className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <PanelLeftClose className="h-4 w-4 rtl:rotate-180" />
              </button>
            ) : null}
          </div>

          {compact ? (
            <div className="flex justify-center pt-2.5 pb-1">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label={isAr ? "توسيع القائمة" : "Expand sidebar"}
                title={isAr ? "توسيع القائمة" : "Expand sidebar"}
                className="inline-flex rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <PanelLeftOpen className="h-4 w-4 rtl:rotate-180" />
              </button>
            </div>
          ) : null}

          <nav className={cn("space-y-4 py-4", compact ? "px-2" : "px-3")}>
            {navGroups.map((group) => (
              <div key={group.title}>
                {!compact ? (
                  <div className="px-2.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {group.title}
                  </div>
                ) : (
                  <div className="mx-2 my-1 border-t border-slate-100 dark:border-slate-800/80" />
                )}
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={compact ? item.label : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex items-center rounded-lg text-[13px] font-medium transition-colors",
                          compact
                            ? "justify-center p-2.5"
                            : "justify-between px-2.5 py-2",
                          active
                            ? "border-s-2 border-indigo-600 bg-indigo-50/80 font-semibold text-indigo-900 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-white"
                            : "border-s-2 border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100"
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={cn(
                              "h-4 w-4 shrink-0",
                              active
                                ? item.accent
                                : "text-slate-400 dark:text-slate-500"
                            )}
                          />
                          {!compact ? (
                            <span className="truncate">{item.label}</span>
                          ) : null}
                        </span>
                        {!compact &&
                        typeof item.badge === "number" &&
                        item.badge > 0 ? (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-400 dark:text-slate-950 tabular-nums">
                            {item.badge}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        <div className="border-t border-slate-200/90 p-3 dark:border-slate-800/90 space-y-2.5">
          {!compact ? (
            <div className="flex items-center justify-between px-1 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {isAr ? "النظام متصل" : "Ledger Synced"}
              </span>
              <span dir="ltr" className="font-mono">
                USD Base
              </span>
            </div>
          ) : null}

          <div
            className={cn(
              "rounded-lg border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/90",
              compact ? "p-2 flex flex-col items-center gap-2" : "p-2.5"
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-[11px] font-bold text-indigo-700 border border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30">
                {initials}
              </div>
              {!compact ? (
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {displayName}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {roleLabel}
                  </div>
                </div>
              ) : null}
            </div>
            <form action={logoutAction} className={compact ? "" : "mt-2.5"}>
              <button
                type="submit"
                title={compact ? t.nav.logout : undefined}
                aria-label={t.nav.logout}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700/80 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700 cursor-pointer",
                  compact ? "h-7 w-7 p-0" : "w-full px-2.5 py-1.5"
                )}
              >
                <LogOut className="h-3.5 w-3.5 rtl:rotate-180" />
                {!compact ? <span>{t.nav.logout}</span> : null}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className="min-h-screen bg-slate-50 dark:bg-[#090d16] flex flex-col lg:flex-row overflow-x-clip"
    >
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-68 max-w-[85vw] border-e border-slate-200 dark:border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebar(true)}
          </aside>
        </div>
      ) : null}

      <aside
        className={cn(
          "hidden lg:block lg:fixed lg:inset-y-0 lg:start-0 lg:z-40 lg:border-e lg:border-slate-200 dark:lg:border-slate-800 transition-all duration-150",
          collapsed ? "lg:w-18" : "lg:w-64"
        )}
      >
        {renderSidebar(false)}
      </aside>

      <div
        className={cn(
          "flex-1 min-w-0 flex flex-col transition-all duration-150",
          collapsed ? "lg:ps-18" : "lg:ps-64"
        )}
      >
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 lg:px-7">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span
                dir="ltr"
                className="hidden text-xs font-bold text-indigo-600 dark:text-indigo-400 sm:inline"
              >
                Nafez Venture
              </span>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">
                /
              </span>
              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {currentItem?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Command Search (Ctrl+K) */}
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label={isAr ? "بحث سريع في النظام" : "Quick ERP search"}
              className="inline-flex h-8.5 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {isAr ? "بحث سريع..." : "Quick search..."}
              </span>
              <kbd
                dir="ltr"
                className="hidden lg:inline-flex items-center rounded border border-slate-200 bg-white px-1 py-0.2 text-[10px] font-mono text-slate-400 dark:border-slate-700 dark:bg-slate-900"
              >
                Ctrl+K
              </kbd>
            </button>

            {/* Quick Create Menu */}
            <div className="relative">
              <button
                type="button"
                aria-label={isAr ? "إجراء سريع" : "Quick create"}
                onClick={() => {
                  setBellOpen(false);
                  setQuickCreateOpen((o) => !o);
                }}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {isAr ? "إجراء" : "Create"}
                </span>
              </button>

              {quickCreateOpen ? (
                <div className="absolute end-0 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-800 dark:bg-slate-900 z-50">
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isAr ? "وصول سريع لوحدات العمل" : "Quick ERP Actions"}
                  </div>
                  {quickActions.map((act) => {
                    const Icon = act.icon;
                    return (
                      <Link
                        key={act.href}
                        href={act.href}
                        onClick={() => setQuickCreateOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Icon className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">{act.label}</span>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <span
              dir="ltr"
              className="hidden xl:inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
            >
              <Calendar className="h-3 w-3 text-slate-400" />
              FY26 • P12
            </span>

            {showApprovals && pendingApprovalsCount > 0 ? (
              <Link
                href="/approvals"
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-bold text-amber-800 hover:bg-amber-100/70 dark:border-amber-800/70 dark:bg-amber-950/70 dark:text-amber-300 dark:hover:bg-amber-900/60"
              >
                <CheckSquare className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span className="hidden md:inline">
                  {isAr ? "موافقات:" : "Pending:"}
                </span>
                <span className="tabular-nums">{pendingApprovalsCount}</span>
              </Link>
            ) : null}

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => {
                  setQuickCreateOpen(false);
                  setBellOpen((o) => !o);
                }}
                className="relative inline-flex h-8.5 w-8.5 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              {bellOpen ? (
                <div className="absolute end-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900 z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {isAr ? "التنبيهات" : "Notifications"}
                    </span>
                    {unreadCount > 0 ? (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => {
                          startTransition(async () => {
                            await markAllNotificationsReadAction();
                            router.refresh();
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        {isAr ? "تحديد الكل كمقروء" : "Mark all read"}
                      </button>
                    ) : null}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-400">
                        {t.common.noData}
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setBellOpen(false);
                            startTransition(async () => {
                              if (!n.read) {
                                await markNotificationReadAction(n.id);
                              }
                              router.push(n.href);
                              router.refresh();
                            });
                          }}
                          className={`w-full px-4 py-3 text-start transition hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer ${
                            !n.read ? "bg-indigo-50/40 dark:bg-indigo-950/30" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {isAr ? n.titleAr : n.title}
                            </span>
                            {!n.read ? (
                              <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400 shrink-0" />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                            {n.body}
                          </p>
                          <div className="mt-1 text-[10px] text-slate-400">
                            {formatDate(n.createdAt, lang)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            <ThemeToggle initialTheme={initialTheme} lang={lang} />
            <LanguageToggle lang={lang} />
          </div>
        </header>

        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-7">
            {children}
          </div>
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        lang={lang}
        records={commandRecords}
      />
    </div>
  );
}
