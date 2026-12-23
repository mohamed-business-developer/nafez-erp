import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { getFxRatesMap } from "@/lib/fx";
import { CURRENT_PERIOD } from "@/lib/constants";
import {
  canApproveExpenses,
  canExportReports,
  canManageStudio,
  canViewCompensation,
  getVentureScopeWhere,
} from "@/lib/rbac";
import {
  calculateAllocatedMemberCost,
  calculateSquadBenchMetrics,
  calculateVentureBuildEconomics,
  convertToUsd,
} from "@/lib/finance-calc";
import { StudioClient } from "@/components/studio/studio-client";

export default async function StudioPage() {
  const [viewer, lang, fxRates] = await Promise.all([
    requireSession(),
    getLang(),
    getFxRatesMap(),
  ]);

  const canManage = canManageStudio(viewer.role);
  const canSeeComp = canViewCompensation(viewer.role);
  const showFinancials =
    canManage ||
    canApproveExpenses(viewer.role) ||
    viewer.role === "VENTURE_FOUNDER";

  const myAllocations =
    viewer.role === "TEAM_MEMBER"
      ? await prisma.allocation.findMany({
          where: { userId: viewer.id, periodLabel: CURRENT_PERIOD },
          select: { ventureId: true },
        })
      : [];
  const allocatedIds = myAllocations.map((a) => a.ventureId);
  const ventureWhere = getVentureScopeWhere(viewer, allocatedIds);

  const ventures = await prisma.venture.findMany({
    where: ventureWhere,
    include: {
      lead: { select: { id: true, name: true, nameAr: true } },
      costCenter: true,
      allocations: {
        where: { periodLabel: CURRENT_PERIOD },
        include: {
          user: {
            select: { id: true, name: true, nameAr: true, monthlyCost: true },
          },
        },
      },
      milestones: { select: { status: true } },
      payrollRecharges: { select: { rechargedUsd: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const visibleVentureIds = ventures.map((v) => v.id);
  const visibleCostCenterIds = ventures.map((v) => v.costCenterId);

  const rosterWhere =
    canManage || canApproveExpenses(viewer.role)
      ? { active: true }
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

  const [teamMembers, serviceRequests, approvedExpenses, ideationTheses] =
    await Promise.all([
      prisma.user.findMany({
        where: rosterWhere,
        include: {
          allocations: {
            where: {
              periodLabel: CURRENT_PERIOD,
              ...(canManage || canApproveExpenses(viewer.role)
                ? {}
                : { ventureId: { in: visibleVentureIds } }),
            },
            include: {
              venture: { select: { id: true, name: true, nameAr: true } },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.sharedServiceRequest.findMany({
        where:
          canManage || canApproveExpenses(viewer.role)
            ? undefined
            : { ventureId: { in: visibleVentureIds } },
        include: {
          venture: { select: { id: true, name: true, nameAr: true } },
          requester: { select: { name: true, nameAr: true } },
          assignee: { select: { name: true, nameAr: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      showFinancials
        ? prisma.expenseRequest.findMany({
            where: {
              status: { in: ["APPROVED", "PAID"] },
              costCenterId: { in: visibleCostCenterIds },
            },
            select: { costCenterId: true, amount: true, currency: true },
          })
        : Promise.resolve([]),
      canManage || canApproveExpenses(viewer.role)
        ? prisma.ideationThesis.findMany({
            include: {
              author: { select: { name: true, nameAr: true } },
              promotedVenture: { select: { id: true, name: true, nameAr: true } },
            },
            orderBy: [{ status: "asc" }, { validationScore: "desc" }],
          })
        : Promise.resolve([]),
    ]);

  const directSpendMap = new Map<string, number>();
  for (const e of approvedExpenses) {
    const usd = convertToUsd(e.amount, e.currency, fxRates);
    directSpendMap.set(
      e.costCenterId,
      (directSpendMap.get(e.costCenterId) ?? 0) + usd
    );
  }

  const enrichedVentures = ventures.map((v) => {
    const directSpend = directSpendMap.get(v.costCenterId) ?? 0;
    const allocatedTeamCost = canSeeComp
      ? v.allocations.reduce(
          (sum, a) =>
            sum + calculateAllocatedMemberCost(a.user.monthlyCost, a.percentage),
          0
        )
      : 0;
    const cumulativePayrollUsd = canSeeComp
      ? v.payrollRecharges.reduce((sum, r) => sum + r.rechargedUsd, 0)
      : 0;
    const econ = calculateVentureBuildEconomics({
      cumulativeDirectUsd: directSpend,
      cumulativePayrollUsd,
      buildBudgetCapUsd: v.buildBudgetCapUsd || v.allocatedBudget,
      studioEquityPct: v.studioEquityPct,
    });
    const completedMilestones = v.milestones.filter(
      (m) => m.status === "COMPLETED"
    ).length;

    return {
      id: v.id,
      name: v.name,
      nameAr: v.nameAr,
      sector: v.sector,
      stage: v.stage,
      healthStatus: v.healthStatus,
      stageGateScore: v.stageGateScore,
      thesis: v.thesis,
      allocatedBudget: showFinancials ? v.allocatedBudget : 0,
      buildBudgetCapUsd: showFinancials
        ? v.buildBudgetCapUsd || v.allocatedBudget
        : 0,
      studioEquityPct: showFinancials ? v.studioEquityPct : 0,
      cumulativeBuildCostUsd: showFinancials ? econ.cumulativeBuildCostUsd : 0,
      costPer1PctEquityUsd: showFinancials ? econ.costPer1PctEquityUsd : 0,
      targetLaunch: v.targetLaunch,
      lead: v.lead,
      monthlyBudget: showFinancials ? v.costCenter.monthlyBudget : 0,
      directSpend: showFinancials ? directSpend : 0,
      allocatedTeamCost: canSeeComp ? allocatedTeamCost : null,
      allocationsCount: v.allocations.length,
      milestonesDone: completedMilestones,
      milestonesTotal: v.milestones.length,
    };
  });

  const studioRoster = teamMembers.map((u) => ({
    id: u.id,
    name: u.name,
    nameAr: u.nameAr,
    arm: u.arm,
    employmentType: u.employmentType,
    title: u.title,
    titleAr: u.titleAr,
    totalPct: u.allocations.reduce((s, a) => s + a.percentage, 0),
    allocations: u.allocations.map((a) => ({
      id: a.id,
      percentage: a.percentage,
      roleOnVenture: a.roleOnVenture,
      ventureId: a.ventureId,
      ventureName: a.venture.name,
      ventureNameAr: a.venture.nameAr,
    })),
  }));

  const benchMetricsRaw = calculateSquadBenchMetrics(
    teamMembers.map((u) => ({
      monthlyCost: canSeeComp ? u.monthlyCost : 0,
      allocatedPct: u.allocations.reduce((s, a) => s + a.percentage, 0),
    }))
  );
  const benchMetrics = {
    ...benchMetricsRaw,
    idleBenchCostUsd: canSeeComp ? benchMetricsRaw.idleBenchCostUsd : null,
    totalMonthlyPayrollUsd: canSeeComp
      ? benchMetricsRaw.totalMonthlyPayrollUsd
      : null,
  };

  return (
    <StudioClient
      lang={lang}
      canManage={canManage}
      showFinancials={showFinancials}
      canExport={canExportReports(viewer.role)}
      ventures={enrichedVentures}
      theses={ideationTheses}
      benchMetrics={benchMetrics}
      roster={studioRoster}
      serviceRequests={serviceRequests}
    />
  );
}
