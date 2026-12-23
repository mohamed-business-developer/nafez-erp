import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { getFxRatesMap } from "@/lib/fx";
import { CURRENT_PERIOD } from "@/lib/constants";
import {
  canAccessVenture,
  canApproveExpenses,
  canManageStudio,
  canViewCompensation,
  getExpenseScopeWhere,
} from "@/lib/rbac";
import {
  calculateAllocatedMemberCost,
  calculateVentureBuildEconomics,
  convertToUsd,
} from "@/lib/finance-calc";
import { VentureDetailClient } from "@/components/studio/venture-detail-client";

export default async function VentureDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, viewer, lang, fxRates] = await Promise.all([
    params,
    requireSession(),
    getLang(),
    getFxRatesMap(),
  ]);

  const expenseScope = getExpenseScopeWhere(viewer);

  const venture = await prisma.venture.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, name: true, nameAr: true } },
      costCenter: {
        include: {
          expenses: {
            where: expenseScope,
            include: { submitter: { select: { name: true, nameAr: true } } },
            orderBy: { createdAt: "desc" },
          },
        },
      },
      allocations: {
        where: { periodLabel: CURRENT_PERIOD },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              nameAr: true,
              title: true,
              titleAr: true,
              monthlyCost: true,
            },
          },
        },
      },
      milestones: {
        include: { owner: { select: { name: true, nameAr: true } } },
        orderBy: [{ status: "asc" }, { dueDate: "asc" }],
      },
      capTableEntries: {
        orderBy: { ownershipPct: "desc" },
      },
      serviceRequests: {
        include: {
          requester: { select: { name: true, nameAr: true } },
          assignee: { select: { name: true, nameAr: true } },
        },
        orderBy: { createdAt: "desc" },
      },
      gateReviews: {
        include: { reviewer: { select: { name: true, nameAr: true } } },
        orderBy: { createdAt: "desc" },
      },
      kpiUpdates: {
        include: { reporter: { select: { name: true, nameAr: true } } },
        orderBy: [{ periodLabel: "desc" }, { createdAt: "desc" }],
      },
      operatingEntity: { select: { name: true, nameAr: true, code: true } },
      spvEntity: {
        select: { name: true, nameAr: true, code: true, taxRegNo: true },
      },
      payrollRecharges: {
        include: { user: { select: { name: true, nameAr: true } } },
        orderBy: [{ periodLabel: "desc" }, { createdAt: "desc" }],
      },
    },
  });

  if (!venture) notFound();

  const isAllocated = venture.allocations.some((a) => a.user.id === viewer.id);
  if (
    !canAccessVenture(
      viewer,
      { id: venture.id, stage: venture.stage, leadId: venture.leadId },
      isAllocated
    )
  ) {
    redirect("/studio");
  }

  const canSeeComp = canViewCompensation(viewer.role);
  const canManage = canManageStudio(viewer.role);
  const canTransferSpinOut = canApproveExpenses(viewer.role);
  const showFinancials =
    canManage ||
    canApproveExpenses(viewer.role) ||
    viewer.role === "VENTURE_FOUNDER";
  const showCapTable = showFinancials;

  const [roster, approvedCcExpenses] = await Promise.all([
    canManage
      ? prisma.user.findMany({
          where: { active: true },
          select: { id: true, name: true, nameAr: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
    showFinancials
      ? prisma.expenseRequest.findMany({
          where: {
            costCenterId: venture.costCenterId,
            status: { in: ["APPROVED", "PAID"] },
          },
          select: { amount: true, currency: true },
        })
      : Promise.resolve([]),
  ]);

  const directSpend = showFinancials
    ? approvedCcExpenses.reduce(
        (sum, e) => sum + convertToUsd(e.amount, e.currency, fxRates),
        0
      )
    : 0;

  const cumulativePayrollUsd = canSeeComp
    ? venture.payrollRecharges.reduce((sum, r) => sum + r.rechargedUsd, 0)
    : 0;

  const buildEcon = calculateVentureBuildEconomics({
    cumulativeDirectUsd: directSpend,
    cumulativePayrollUsd,
    buildBudgetCapUsd: venture.buildBudgetCapUsd || venture.allocatedBudget,
    studioEquityPct: venture.studioEquityPct,
  });

  const allocatedTeamCost = canSeeComp
    ? venture.allocations.reduce(
        (sum, a) =>
          sum + calculateAllocatedMemberCost(a.user.monthlyCost, a.percentage),
        0
      )
    : null;

  const sanitizedAllocations = venture.allocations.map((a) => ({
    id: a.id,
    percentage: a.percentage,
    roleOnVenture: a.roleOnVenture,
    user: {
      id: a.user.id,
      name: a.user.name,
      nameAr: a.user.nameAr,
      title: a.user.title,
      titleAr: a.user.titleAr,
      monthlyCostShare: canSeeComp
        ? calculateAllocatedMemberCost(a.user.monthlyCost, a.percentage)
        : null,
    },
  }));

  return (
    <VentureDetailClient
      lang={lang}
      canManage={canManage}
      canEditMilestones={
        canManage ||
        (viewer.role === "VENTURE_FOUNDER" && viewer.ventureId === venture.id)
      }
      canTransferSpinOut={canTransferSpinOut}
      showFinancials={showFinancials}
      showCapTable={showCapTable}
      venture={{
        id: venture.id,
        name: venture.name,
        nameAr: venture.nameAr,
        sector: venture.sector,
        stage: venture.stage,
        healthStatus: venture.healthStatus,
        stageGateScore: venture.stageGateScore,
        thesis: venture.thesis,
        allocatedBudget: showFinancials ? venture.allocatedBudget : 0,
        buildBudgetCapUsd: showFinancials
          ? venture.buildBudgetCapUsd || venture.allocatedBudget
          : 0,
        monthlyBudget: showFinancials ? venture.costCenter.monthlyBudget : 0,
        costCenterId: venture.costCenterId,
        costCenterCode: venture.costCenter.code,
        studioEquityPct: showFinancials ? venture.studioEquityPct : 0,
        sweatEquityValue: showFinancials ? venture.sweatEquityValue : 0,
        cumulativeBuildCostUsd: showFinancials
          ? buildEcon.cumulativeBuildCostUsd
          : 0,
        costPer1PctEquityUsd: showFinancials ? buildEcon.costPer1PctEquityUsd : 0,
        budgetUsedPct: showFinancials ? buildEcon.budgetUsedPct : 0,
        operatingEntityLabel: venture.operatingEntity
          ? `${venture.operatingEntity.name} (${venture.operatingEntity.code})`
          : "Nafez HQ LLC",
        spvEntityLabel: venture.spvEntity
          ? `${venture.spvEntity.name} (${venture.spvEntity.code})`
          : null,
        spinOutEffectiveDate: venture.spinOutEffectiveDate,
        killOrGoNotes: venture.killOrGoNotes,
        targetLaunch: venture.targetLaunch,
        leadId: venture.lead?.id ?? "",
        lead: venture.lead,
        directSpend,
        allocatedTeamCost,
        allocations: sanitizedAllocations,
        recharges:
          showFinancials && canSeeComp
            ? venture.payrollRecharges.slice(0, 12)
            : [],
        milestones: venture.milestones,
        capTableEntries: showCapTable ? venture.capTableEntries : [],
        expenses: venture.costCenter.expenses,
        serviceRequests: venture.serviceRequests,
        gateReviews: venture.gateReviews,
        kpiUpdates: venture.kpiUpdates,
      }}
      roster={roster}
    />
  );
}
