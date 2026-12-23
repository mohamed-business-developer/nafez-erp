import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { canApproveExpenses, canApproveLeaves, getLeaveScopeWhere } from "@/lib/rbac";
import { getFxRatesMap } from "@/lib/fx";
import { convertToEgp } from "@/lib/finance-calc";
import { ApprovalsClient } from "@/components/approvals/approvals-client";

export default async function ApprovalsPage() {
  const [viewer, lang, fxRates] = await Promise.all([
    requireSession(),
    getLang(),
    getFxRatesMap(),
  ]);

  const canExpenses = canApproveExpenses(viewer.role);
  const canLeaves = canApproveLeaves(viewer.role);

  if (!canExpenses && !canLeaves) {
    redirect("/");
  }

  const [pendingExpenses, recentExpenses, pendingLeaves] = await Promise.all([
    canExpenses
      ? prisma.expenseRequest.findMany({
          where: { status: { in: ["PENDING", "APPROVED"] } },
          include: {
            submitter: { select: { name: true, nameAr: true, title: true } },
            costCenter: { select: { code: true, name: true, nameAr: true, type: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
    canExpenses
      ? prisma.expenseRequest.findMany({
          where: { status: { in: ["PAID", "REJECTED"] } },
          include: {
            submitter: { select: { name: true, nameAr: true } },
            costCenter: { select: { code: true, name: true, nameAr: true } },
            approvedBy: { select: { name: true, nameAr: true } },
          },
          orderBy: { updatedAt: "desc" },
          take: 10,
        })
      : Promise.resolve([]),
    canLeaves
      ? prisma.leaveRequest.findMany({
          where: {
            AND: [{ status: "PENDING" }, getLeaveScopeWhere(viewer)],
          },
          include: {
            user: {
              select: {
                name: true,
                nameAr: true,
                arm: true,
                leaveBalanceDays: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const pendingWithEgp = pendingExpenses.map((e) => ({
    ...e,
    amountEgp: e.amountEgp ?? convertToEgp(e.amount, e.currency, fxRates),
  }));
  const recentWithEgp = recentExpenses.map((e) => ({
    ...e,
    amountEgp: e.amountEgp ?? convertToEgp(e.amount, e.currency, fxRates),
  }));

  return (
    <ApprovalsClient
      lang={lang}
      canExpenses={canExpenses}
      canLeaves={canLeaves}
      pendingExpenses={pendingWithEgp}
      recentExpenses={recentWithEgp}
      pendingLeaves={pendingLeaves}
    />
  );
}
