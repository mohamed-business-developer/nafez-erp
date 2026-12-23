import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { getFxRatesMap } from "@/lib/fx";
import { CURRENT_PERIOD } from "@/lib/constants";
import {
  canApproveExpenses,
  canExportReports,
  canSeeCostCenterBudgets,
  canViewInvoices,
  getAllowedInvoiceArms,
  getCostCenterScopeWhere,
  getExpenseScopeWhere,
  getInvoiceScopeWhere,
  getVentureScopeWhere,
} from "@/lib/rbac";
import { getFeatureFlags } from "@/lib/features";
import {
  calculateAllocatedMemberCost,
  calculateCostCenterUtilization,
  calculateTreasuryRunway,
  convertToUsd,
} from "@/lib/finance-calc";
import { FinanceClient } from "@/components/finance/finance-client";

export default async function FinancePage() {
  const [viewer, lang, fxRates, features] = await Promise.all([
    requireSession(),
    getLang(),
    getFxRatesMap(),
    getFeatureFlags(),
  ]);

  const isPrivileged = canApproveExpenses(viewer.role);
  const canSeeBudgets = canSeeCostCenterBudgets(viewer.role);
  const canIssueInvoice = canViewInvoices(viewer.role);
  const allowedInvoiceArms = getAllowedInvoiceArms(viewer.role);

  const [
    costCenters,
    expenses,
    subscriptions,
    allocations,
    payrollRuns,
    invoices,
    ventures,
    treasuryAccounts,
  ] = await Promise.all([
    prisma.costCenter.findMany({
      where: getCostCenterScopeWhere(viewer),
      include: {
        venture: { select: { id: true, name: true, nameAr: true } },
        entity: { select: { code: true, name: true, nameAr: true } },
      },
      orderBy: [{ type: "asc" }, { code: "asc" }],
    }),
    prisma.expenseRequest.findMany({
      where: getExpenseScopeWhere(viewer),
      include: {
        costCenter: {
          select: { id: true, code: true, name: true, nameAr: true, type: true },
        },
        submitter: { select: { name: true, nameAr: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    isPrivileged
      ? prisma.subscription.findMany({
          include: { owner: { select: { name: true, nameAr: true } } },
          orderBy: { monthlyCost: "desc" },
        })
      : Promise.resolve([]),
    isPrivileged || viewer.role === "STUDIO_LEAD"
      ? prisma.allocation.findMany({
          where: { periodLabel: CURRENT_PERIOD },
          include: {
            user: { select: { monthlyCost: true } },
            venture: { select: { costCenterId: true } },
          },
        })
      : Promise.resolve([]),
    isPrivileged
      ? prisma.payrollRun.findMany({
          include: {
            items: {
              include: {
                user: {
                  select: { name: true, nameAr: true, title: true, titleAr: true },
                },
              },
              orderBy: { baseSalary: "desc" },
            },
            recharges: {
              include: {
                user: { select: { name: true, nameAr: true } },
                venture: { select: { name: true, nameAr: true } },
              },
              orderBy: { rechargedUsd: "desc" },
            },
          },
          orderBy: { periodLabel: "desc" },
        })
      : Promise.resolve([]),
    canIssueInvoice
      ? prisma.revenueInvoice.findMany({
          where: getInvoiceScopeWhere(viewer),
          include: {
            venture: { select: { id: true, name: true, nameAr: true } },
          },
          orderBy: { issueDate: "desc" },
        })
      : Promise.resolve([]),
    canIssueInvoice && features.intercompanyInvoicing
      ? prisma.venture.findMany({
          where: getVentureScopeWhere(viewer),
          select: { id: true, name: true, nameAr: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    isPrivileged
      ? prisma.treasuryAccount.findMany({
          include: { legalEntity: { select: { code: true, name: true, nameAr: true } } },
          orderBy: [{ active: "desc" }, { currency: "asc" }],
        })
      : Promise.resolve([]),
  ]);

  const directSpendByCc = new Map<string, number>();
  const pendingSpendByCc = new Map<string, number>();

  const enrichedExpenses = expenses.map((exp) => {
    const amountUsd = convertToUsd(exp.amount, exp.currency, fxRates);
    if (exp.status === "APPROVED" || exp.status === "PAID") {
      directSpendByCc.set(
        exp.costCenterId,
        (directSpendByCc.get(exp.costCenterId) ?? 0) + amountUsd
      );
    } else if (exp.status === "PENDING") {
      pendingSpendByCc.set(
        exp.costCenterId,
        (pendingSpendByCc.get(exp.costCenterId) ?? 0) + amountUsd
      );
    }
    return { ...exp, amountUsd };
  });

  const teamCostByCc = new Map<string, number>();
  if (isPrivileged) {
    for (const alloc of allocations) {
      const ccId = alloc.venture.costCenterId;
      const cost = calculateAllocatedMemberCost(
        alloc.user.monthlyCost,
        alloc.percentage
      );
      teamCostByCc.set(ccId, (teamCostByCc.get(ccId) ?? 0) + cost);
    }
  }

  const costCenterSummaries = canSeeBudgets
    ? costCenters.map((cc) => ({
        ...cc,
        metrics: calculateCostCenterUtilization({
          monthlyBudget: cc.monthlyBudget,
          directSpend: directSpendByCc.get(cc.id) ?? 0,
          pendingSpend: pendingSpendByCc.get(cc.id) ?? 0,
          allocatedTeamCost: teamCostByCc.get(cc.id) ?? 0,
        }),
      }))
    : [];

  const enrichedInvoices = invoices.map((inv) => ({
    ...inv,
    totalAmountUsd: convertToUsd(inv.totalAmount, inv.currency, fxRates),
  }));

  const selectableCostCenters = costCenters.map((cc) => ({
    id: cc.id,
    code: cc.code,
    name: cc.name,
    nameAr: cc.nameAr,
  }));

  const totalApprovedExpensesUsd = enrichedExpenses
    .filter((e) => e.status === "APPROVED" || e.status === "PAID")
    .reduce((s, e) => s + e.amountUsd, 0);
  const activeSaasUsd = subscriptions
    .filter((s) => s.active)
    .reduce((s, sub) => s + sub.monthlyCost, 0);
  const latestPayrollUsd = payrollRuns[0]?.totalNetUsd ?? 0;
  const collectedRevenueUsd = enrichedInvoices
    .filter((i) => i.status === "PAID")
    .reduce((s, i) => s + i.totalAmountUsd, 0);
  const estNetBurnUsd = Math.max(
    0,
    latestPayrollUsd + activeSaasUsd + totalApprovedExpensesUsd - collectedRevenueUsd
  );

  const enrichedTreasury = treasuryAccounts.map((acc) => ({
    ...acc,
    balanceUsd: convertToUsd(acc.balance, acc.currency, fxRates),
  }));
  const treasurySummary = calculateTreasuryRunway({
    accounts: treasuryAccounts,
    netMonthlyBurnUsd: estNetBurnUsd,
    fxRates,
  });

  return (
    <FinanceClient
      lang={lang}
      viewerRole={viewer.role}
      isPrivileged={isPrivileged}
      canSeeBudgets={canSeeBudgets}
      canIssueInvoice={canIssueInvoice}
      allowedInvoiceArms={allowedInvoiceArms}
      intercompanyInvoicing={features.intercompanyInvoicing}
      canExport={canExportReports(viewer.role)}
      fxRates={fxRates}
      costCenters={costCenterSummaries}
      selectableCostCenters={selectableCostCenters}
      expenses={enrichedExpenses}
      subscriptions={subscriptions}
      payrollRuns={payrollRuns}
      invoices={enrichedInvoices}
      ventures={ventures}
      treasuryAccounts={enrichedTreasury}
      treasurySummary={treasurySummary}
    />
  );
}
