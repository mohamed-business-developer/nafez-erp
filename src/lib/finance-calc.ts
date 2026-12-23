import {
  DEFAULT_FX_RATES,
  STUDIO_EQUITY_MAX_PCT,
  STUDIO_EQUITY_MIN_PCT,
} from "./constants";

export function convertToUsd(
  amount: number,
  currency: string,
  fxRates: Record<string, number> = DEFAULT_FX_RATES
): number {
  if (currency === "USD") return roundCurrency(amount);
  const rate = fxRates[currency] ?? DEFAULT_FX_RATES[currency] ?? 1;
  return roundCurrency(amount * rate);
}

export function convertToEgp(
  amount: number,
  currency: string,
  fxRates: Record<string, number> = DEFAULT_FX_RATES
): number {
  if (currency === "EGP") return roundCurrency(amount);
  const usd = convertToUsd(amount, currency, fxRates);
  const egpToUsd = fxRates.EGP ?? DEFAULT_FX_RATES.EGP ?? 0.02;
  if (egpToUsd <= 0) return roundCurrency(usd * 50);
  return roundCurrency(usd / egpToUsd);
}

export function validateStudioEquityRange(pct: number): {
  valid: boolean;
  pct: number;
  min: number;
  max: number;
} {
  return {
    valid: pct >= STUDIO_EQUITY_MIN_PCT && pct <= STUDIO_EQUITY_MAX_PCT,
    pct,
    min: STUDIO_EQUITY_MIN_PCT,
    max: STUDIO_EQUITY_MAX_PCT,
  };
}

export function calculateInvoiceTotal(amount: number, taxPct: number): number {
  const safeTax = Math.max(0, taxPct);
  return roundCurrency(amount * (1 + safeTax / 100));
}

export function calculatePayrollItemNet(input: {
  baseSalary: number;
  bonus: number;
  deductions: number;
}): number {
  return Math.max(
    0,
    roundCurrency(input.baseSalary + input.bonus - input.deductions)
  );
}

export interface CostCenterUtilization {
  monthlyBudget: number;
  directSpend: number;
  pendingSpend: number;
  allocatedTeamCost: number;
  totalBurn: number;
  remainingBudget: number;
  utilizationPct: number;
  isOverBudget: boolean;
}

export function calculateCostCenterUtilization(input: {
  monthlyBudget: number;
  directSpend: number;
  pendingSpend?: number;
  allocatedTeamCost?: number;
}): CostCenterUtilization {
  const pendingSpend = input.pendingSpend ?? 0;
  const allocatedTeamCost = input.allocatedTeamCost ?? 0;
  const totalBurn = roundCurrency(input.directSpend + allocatedTeamCost);
  const remainingBudget = roundCurrency(input.monthlyBudget - totalBurn);
  const utilizationPct =
    input.monthlyBudget > 0
      ? Math.round((totalBurn / input.monthlyBudget) * 1000) / 10
      : 0;

  return {
    monthlyBudget: input.monthlyBudget,
    directSpend: roundCurrency(input.directSpend),
    pendingSpend: roundCurrency(pendingSpend),
    allocatedTeamCost: roundCurrency(allocatedTeamCost),
    totalBurn,
    remainingBudget,
    utilizationPct,
    isOverBudget: input.monthlyBudget > 0 && totalBurn > input.monthlyBudget,
  };
}

export interface VentureBuildEconomics {
  cumulativeBuildCostUsd: number;
  buildBudgetCapUsd: number;
  budgetRemainingUsd: number;
  budgetUsedPct: number;
  isOverCap: boolean;
  costPer1PctEquityUsd: number;
}

export function calculateVentureBuildEconomics(input: {
  cumulativeDirectUsd: number;
  cumulativePayrollUsd: number;
  buildBudgetCapUsd: number;
  studioEquityPct: number;
}): VentureBuildEconomics {
  const cumulativeBuildCostUsd = roundCurrency(
    Math.max(0, input.cumulativeDirectUsd) + Math.max(0, input.cumulativePayrollUsd)
  );
  const cap = Math.max(0, input.buildBudgetCapUsd);
  const budgetRemainingUsd = roundCurrency(cap - cumulativeBuildCostUsd);
  const budgetUsedPct =
    cap > 0 ? Math.round((cumulativeBuildCostUsd / cap) * 1000) / 10 : 0;
  const costPer1PctEquityUsd =
    input.studioEquityPct > 0
      ? roundCurrency(cumulativeBuildCostUsd / input.studioEquityPct)
      : 0;

  return {
    cumulativeBuildCostUsd,
    buildBudgetCapUsd: cap,
    budgetRemainingUsd,
    budgetUsedPct,
    isOverCap: cap > 0 && cumulativeBuildCostUsd > cap,
    costPer1PctEquityUsd,
  };
}

export interface SquadBenchMetrics {
  totalHeadcount: number;
  totalMonthlyPayrollUsd: number;
  averageUtilizationPct: number;
  allocatedMonthlyCostUsd: number;
  idleBenchCostUsd: number;
  overAllocatedCount: number;
}

export function calculateSquadBenchMetrics(
  members: { monthlyCost: number; allocatedPct: number }[]
): SquadBenchMetrics {
  const totalHeadcount = members.length;
  let totalMonthlyPayrollUsd = 0;
  let allocatedMonthlyCostUsd = 0;
  let utilSum = 0;
  let overAllocatedCount = 0;

  for (const m of members) {
    const cost = Math.max(0, m.monthlyCost);
    const pct = Math.max(0, m.allocatedPct);
    const cappedPct = Math.min(100, pct);
    totalMonthlyPayrollUsd += cost;
    allocatedMonthlyCostUsd += (cost * cappedPct) / 100;
    utilSum += pct;
    if (pct > 100) overAllocatedCount++;
  }

  const totalRounded = roundCurrency(totalMonthlyPayrollUsd);
  const allocRounded = roundCurrency(allocatedMonthlyCostUsd);
  const idleBenchCostUsd = Math.max(0, roundCurrency(totalRounded - allocRounded));

  return {
    totalHeadcount,
    totalMonthlyPayrollUsd: totalRounded,
    averageUtilizationPct:
      totalHeadcount > 0 ? Math.round((utilSum / totalHeadcount) * 10) / 10 : 0,
    allocatedMonthlyCostUsd: allocRounded,
    idleBenchCostUsd,
    overAllocatedCount,
  };
}

export function calculateTreasuryRunway(input: {
  accounts: { currency: string; balance: number; active: boolean }[];
  netMonthlyBurnUsd: number;
  fxRates?: Record<string, number>;
}): { totalCashUsd: number; totalCashEgp: number; runwayMonths: number | null } {
  const fx = input.fxRates ?? DEFAULT_FX_RATES;
  const totalCashUsd = roundCurrency(
    input.accounts
      .filter((a) => a.active)
      .reduce((sum, a) => sum + convertToUsd(a.balance, a.currency, fx), 0)
  );
  const totalCashEgp = convertToEgp(totalCashUsd, "USD", fx);
  return {
    totalCashUsd,
    totalCashEgp,
    runwayMonths: calculateRunwayMonths(totalCashUsd, input.netMonthlyBurnUsd),
  };
}

export function validateAllocationCapacity(
  otherVenturesPct: number,
  newPct: number
): { nextTotalPct: number; isOverAllocated: boolean } {
  const nextTotalPct = Math.max(0, otherVenturesPct) + Math.max(0, newPct);
  return {
    nextTotalPct,
    isOverAllocated: nextTotalPct > 100,
  };
}

export function validateCapTableSum(
  existingPctWithoutCurrent: number,
  addedPct: number
): { nextTotalPct: number; isOver100: boolean } {
  const nextTotalPct = roundCurrency(
    Math.max(0, existingPctWithoutCurrent) + Math.max(0, addedPct)
  );
  return {
    nextTotalPct,
    isOver100: nextTotalPct > 100.01,
  };
}

export function calculateRunwayMonths(
  cashOnHand: number,
  monthlyBurn: number
): number | null {
  if (monthlyBurn <= 0) return null;
  return Math.round((cashOnHand / monthlyBurn) * 10) / 10;
}

export function calculateAllocatedMemberCost(
  monthlyCost: number,
  percentage: number
): number {
  const clampedPct = Math.max(0, Math.min(100, percentage));
  return roundCurrency((monthlyCost * clampedPct) / 100);
}

export function calculateActualPayrollRecharge(input: {
  actualCostUsd: number;
  allocationPct: number;
  fxUsdToEgp?: number;
}): { rechargedUsd: number; rechargedEgp: number } {
  const pct = Math.max(0, Math.min(100, input.allocationPct));
  const fx = input.fxUsdToEgp && input.fxUsdToEgp > 0 ? input.fxUsdToEgp : 50;
  const rechargedUsd = roundCurrency((input.actualCostUsd * pct) / 100);
  const rechargedEgp = roundCurrency(rechargedUsd * fx);
  return { rechargedUsd, rechargedEgp };
}

export interface GlJournalRow {
  entryDate: string;
  entityCode: string;
  journalRef: string;
  accountCode: string;
  accountName: string;
  costCenter: string;
  debitEgp: number;
  creditEgp: number;
  debitUsd: number;
  creditUsd: number;
  nativeCurrency: string;
  nativeAmount: number;
  description: string;
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}
