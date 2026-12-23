import { Suspense } from "react";
import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { getTheme } from "@/lib/theme-server";
import {
  canApproveExpenses,
  canApproveLeaves,
  canViewStudio,
  getLeaveScopeWhere,
  getVentureScopeWhere,
} from "@/lib/rbac";
import { CURRENT_PERIOD } from "@/lib/constants";
import { prisma } from "@/lib/prisma";
import { ErpShell } from "@/components/shell/erp-shell";

async function AuthenticatedShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [viewer, lang, theme] = await Promise.all([
    requireSession(),
    getLang(),
    getTheme(),
  ]);

  const showStudio = canViewStudio(viewer.role);
  const canExpenses = canApproveExpenses(viewer.role);
  const canLeaves = canApproveLeaves(viewer.role);

  const myAllocations =
    viewer.role === "TEAM_MEMBER"
      ? await prisma.allocation.findMany({
          where: { userId: viewer.id, periodLabel: CURRENT_PERIOD },
          select: { ventureId: true },
        })
      : [];
  const allocatedIds = myAllocations.map((a) => a.ventureId);
  const ventureWhere = getVentureScopeWhere(viewer, allocatedIds);

  const peopleWhere =
    viewer.role === "FOUNDER" || viewer.role === "FINANCE_OPS"
      ? { active: true }
      : viewer.role === "STUDIO_LEAD"
        ? { active: true, arm: { in: ["STUDIO", "SHARED"] } }
        : viewer.role === "VENTURE_FOUNDER"
          ? viewer.ventureId
            ? {
                active: true,
                OR: [
                  { id: viewer.id },
                  {
                    allocations: {
                      some: {
                        ventureId: viewer.ventureId,
                        periodLabel: CURRENT_PERIOD,
                      },
                    },
                  },
                ],
              }
            : { id: viewer.id }
          : { id: viewer.id };

  const [
    pendingExpenses,
    pendingLeaves,
    notifications,
    venturesIndex,
    teamIndex,
  ] = await Promise.all([
    canExpenses
      ? prisma.expenseRequest.count({
          where: {
            AND: [
              { status: "PENDING" },
              { costCenter: { type: { not: "CAPITAL" } } },
            ],
          },
        })
      : Promise.resolve(0),
    canLeaves
      ? prisma.leaveRequest.count({
          where: { AND: [{ status: "PENDING" }, getLeaveScopeWhere(viewer)] },
        })
      : Promise.resolve(0),
    prisma.notification.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    showStudio
      ? prisma.venture.findMany({
          where: { AND: [ventureWhere, { stage: { not: "ARCHIVED" } }] },
          select: {
            id: true,
            name: true,
            nameAr: true,
            sector: true,
            stage: true,
          },
          take: 12,
        })
      : Promise.resolve([]),
    prisma.user.findMany({
      where: peopleWhere,
      select: {
        id: true,
        name: true,
        nameAr: true,
        title: true,
        titleAr: true,
        arm: true,
      },
      take: 15,
    }),
  ]);

  return (
    <ErpShell
      viewer={viewer}
      lang={lang}
      initialTheme={theme}
      pendingApprovalsCount={pendingExpenses + pendingLeaves}
      notifications={notifications}
      searchIndex={{
        ventures: venturesIndex,
        members: teamIndex,
      }}
    >
      {children}
    </ErpShell>
  );
}

function ShellFallback() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090d16] flex items-center justify-center">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 px-5 py-3">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 dark:border-indigo-400 border-t-transparent" />
        <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Nafez Venture ERP...
        </span>
      </div>
    </div>
  );
}

export default function ErpLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
