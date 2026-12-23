import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canAccessVenture,
  canApproveExpenses,
  canApproveSpecificLeave,
  canSeeCostCenterBudgets,
  canViewCompensation,
  canViewRestrictedDocs,
  canViewStudio,
  getAllowedDocumentArms,
  getAllowedInvoiceArms,
  getCostCenterScopeWhere,
  getDocumentScopeWhere,
  getExpenseScopeWhere,
  getInvoiceScopeWhere,
  getLeaveScopeWhere,
  getRoleScopeSummary,
  getVentureScopeWhere,
  sanitizeTeamMember,
} from "../rbac";
import {
  calculateActualPayrollRecharge,
  calculateAllocatedMemberCost,
  calculateCostCenterUtilization,
  calculateInvoiceTotal,
  calculatePayrollItemNet,
  calculateRunwayMonths,
  calculateSquadBenchMetrics,
  calculateTreasuryRunway,
  calculateVentureBuildEconomics,
  convertToEgp,
  convertToUsd,
  validateAllocationCapacity,
  validateCapTableSum,
  validateStudioEquityRange,
} from "../finance-calc";

describe("RBAC permissions & data sanitization", () => {
  it("allows founders and finance to view compensation, blocks team members", () => {
    assert.equal(canViewCompensation("FOUNDER"), true);
    assert.equal(canViewCompensation("FINANCE_OPS"), true);
    assert.equal(canViewCompensation("STUDIO_LEAD"), false);
    assert.equal(canViewCompensation("TEAM_MEMBER"), false);
  });

  it("enforces pure Venture Builder RBAC boundaries across HQ, Studio, and Ventures", () => {
    assert.equal(canViewStudio("FOUNDER"), true);
    assert.equal(canViewStudio("STUDIO_LEAD"), true);
    assert.equal(canViewStudio("TEAM_MEMBER"), true);
    assert.equal(canApproveExpenses("FINANCE_OPS"), true);
    assert.equal(canApproveExpenses("STUDIO_LEAD"), false);
  });

  it("strips monthlyCost for other employees when viewer lacks compensation permission", () => {
    const member = { id: "u2", name: "Dev", monthlyCost: 3200 };
    const studioViewer = {
      id: "u3",
      email: "studio@nafez.vc",
      name: "Studio",
      nameAr: "استوديو",
      role: "STUDIO_LEAD",
      arm: "STUDIO",
      ventureId: null,
    };
    const selfViewer = { ...studioViewer, id: "u2" };
    const founderViewer = { ...studioViewer, id: "u1", role: "FOUNDER" };

    assert.equal(sanitizeTeamMember(member, studioViewer).monthlyCost, null);
    assert.equal(sanitizeTeamMember(member, selfViewer).monthlyCost, 3200);
    assert.equal(sanitizeTeamMember(member, founderViewer).monthlyCost, 3200);
  });

  it("enforces row-level isolation across ventures, cost centers, invoices, docs, and leaves", () => {
    const base = {
      email: "user@nafez.vc",
      name: "User",
      nameAr: "مستخدم",
    };
    const studioLead = { ...base, id: "u-studio", role: "STUDIO_LEAD", arm: "STUDIO", ventureId: null };
    const member = { ...base, id: "u-dev", role: "TEAM_MEMBER", arm: "STUDIO", ventureId: null };
    const eir = { ...base, id: "u-eir", role: "VENTURE_FOUNDER", arm: "STUDIO", ventureId: "v-khatwa" };
    const eirUnassigned = { ...base, id: "u-eir-0", role: "VENTURE_FOUNDER", arm: "STUDIO", ventureId: null };

    // Cost center & expense scopes
    assert.equal(canSeeCostCenterBudgets("TEAM_MEMBER"), false);
    assert.equal(canSeeCostCenterBudgets("STUDIO_LEAD"), true);
    assert.deepEqual(getExpenseScopeWhere(member), { submitterId: "u-dev" });
    assert.deepEqual(getExpenseScopeWhere(eir), {
      costCenter: { venture: { id: "v-khatwa" } },
    });
    assert.deepEqual(getCostCenterScopeWhere(eirUnassigned), { id: "__none__" });
    assert.deepEqual(getCostCenterScopeWhere(studioLead), {
      type: { in: ["STUDIO", "VENTURE"] },
    });

    // Invoice scopes & allowed arms
    assert.deepEqual(getAllowedInvoiceArms("FOUNDER"), ["CORE", "STUDIO"]);
    assert.deepEqual(getAllowedInvoiceArms("STUDIO_LEAD"), ["STUDIO"]);
    assert.deepEqual(getAllowedInvoiceArms("TEAM_MEMBER"), []);
    assert.deepEqual(getInvoiceScopeWhere(studioLead), { arm: "STUDIO" });
    assert.deepEqual(getInvoiceScopeWhere(member), { id: "__none__" });

    // Venture access isolation
    const ideaVenture = { id: "v-idea", stage: "IDEA", leadId: "u-studio" };
    const khatwa = { id: "v-khatwa", stage: "MVP_BUILD", leadId: "u-studio" };
    assert.equal(canAccessVenture(studioLead, ideaVenture, false), true);
    assert.equal(canAccessVenture(eir, khatwa, false), true);
    assert.equal(canAccessVenture(eir, ideaVenture, true), false);
    assert.equal(canAccessVenture(member, khatwa, true), true);
    assert.equal(canAccessVenture(member, khatwa, false), false);
    assert.deepEqual(getVentureScopeWhere(eirUnassigned), { id: "__none__" });
    assert.deepEqual(getVentureScopeWhere(member, ["v-khatwa"]), {
      OR: [{ id: { in: ["v-khatwa"] } }, { leadId: "u-dev" }],
    });

    // Leave approval arm boundaries
    assert.equal(canApproveSpecificLeave(studioLead, "STUDIO", "TEAM_MEMBER"), true);
    assert.equal(canApproveSpecificLeave(studioLead, "CORE", "TEAM_MEMBER"), false);
    assert.equal(canApproveSpecificLeave(studioLead, "STUDIO", "FOUNDER"), false);
    assert.deepEqual(getLeaveScopeWhere(eir), { userId: "u-eir" });

    // Document vault scopes
    assert.equal(canViewRestrictedDocs("FOUNDER"), true);
    assert.equal(canViewRestrictedDocs("FINANCE_OPS"), true);
    assert.equal(canViewRestrictedDocs("STUDIO_LEAD"), false);
    assert.deepEqual(getAllowedDocumentArms("FOUNDER"), ["CORE", "STUDIO", "SHARED"]);
    assert.deepEqual(getAllowedDocumentArms("STUDIO_LEAD"), ["STUDIO", "SHARED"]);
    assert.deepEqual(getAllowedDocumentArms("VENTURE_FOUNDER"), ["SHARED"]);
    assert.deepEqual(getDocumentScopeWhere(eir), {
      OR: [{ restricted: false, arm: "SHARED" }, { uploadedById: "u-eir" }],
    });

    // Role scope summary copy exists cleanly
    assert.ok(getRoleScopeSummary("VENTURE_FOUNDER", "ar").badge.length > 0);
  });
});

describe("ERP financial, FX, payroll, invoicing & Cap Table calculations", () => {
  it("normalizes multi-currency amounts accurately to USD", () => {
    const fx = { USD: 1, EGP: 0.02, SAR: 0.2667, AED: 0.2723 };
    assert.equal(convertToUsd(140000, "EGP", fx), 2800);
    assert.equal(convertToUsd(6937, "SAR", fx), 1850.1);
    assert.equal(convertToUsd(1500, "USD", fx), 1500);
  });

  it("calculates invoice totals with tax and payroll net pay safely", () => {
    assert.equal(calculateInvoiceTotal(6500, 14), 7410);
    assert.equal(
      calculatePayrollItemNet({ baseSalary: 3200, bonus: 800, deductions: 350 }),
      3650
    );
    assert.equal(
      calculatePayrollItemNet({ baseSalary: 1000, bonus: 0, deductions: 1500 }),
      0
    );
  });

  it("enforces Cap Table <= 100% ownership sum", () => {
    assert.deepEqual(validateCapTableSum(85, 15), {
      nextTotalPct: 100,
      isOver100: false,
    });
    assert.deepEqual(validateCapTableSum(85, 20), {
      nextTotalPct: 105,
      isOver100: true,
    });
  });

  it("calculates cost center utilization separating pending exposure", () => {
    const res = calculateCostCenterUtilization({
      monthlyBudget: 12000,
      directSpend: 3950,
      pendingSpend: 1450,
      allocatedTeamCost: 5420,
    });
    assert.equal(res.totalBurn, 9370);
    assert.equal(res.pendingSpend, 1450);
    assert.equal(res.remainingBudget, 2630);
    assert.equal(res.utilizationPct, 78.1);
    assert.equal(res.isOverBudget, false);
  });

  it("detects over-budget cost centers accurately", () => {
    const res = calculateCostCenterUtilization({
      monthlyBudget: 5000,
      directSpend: 4200,
      allocatedTeamCost: 1500,
    });
    assert.equal(res.isOverBudget, true);
    assert.equal(res.remainingBudget, -700);
  });

  it("calculates Venture Build unit economics (Cost per 1% Equity) accurately", () => {
    const econ = calculateVentureBuildEconomics({
      cumulativeDirectUsd: 14000,
      cumulativePayrollUsd: 28000,
      buildBudgetCapUsd: 50000,
      studioEquityPct: 28,
    });
    assert.equal(econ.cumulativeBuildCostUsd, 42000);
    assert.equal(econ.budgetRemainingUsd, 8000);
    assert.equal(econ.budgetUsedPct, 84);
    assert.equal(econ.isOverCap, false);
    assert.equal(econ.costPer1PctEquityUsd, 1500);
  });

  it("computes Studio Squad utilization, idle Bench Cost, and HQ Treasury Runway", () => {
    const bench = calculateSquadBenchMetrics([
      { monthlyCost: 4000, allocatedPct: 100 },
      { monthlyCost: 3000, allocatedPct: 50 },
      { monthlyCost: 2000, allocatedPct: 110 },
    ]);
    assert.equal(bench.totalHeadcount, 3);
    assert.equal(bench.totalMonthlyPayrollUsd, 9000);
    assert.equal(bench.allocatedMonthlyCostUsd, 7500);
    assert.equal(bench.idleBenchCostUsd, 1500);
    assert.equal(bench.overAllocatedCount, 1);

    const runway = calculateTreasuryRunway({
      accounts: [
        { currency: "EGP", balance: 5000000, active: true }, // $100,000
        { currency: "USD", balance: 140000, active: true },
        { currency: "USD", balance: 999999, active: false },
      ],
      netMonthlyBurnUsd: 24000,
      fxRates: { USD: 1, EGP: 0.02 },
    });
    assert.equal(runway.totalCashUsd, 240000);
    assert.equal(runway.totalCashEgp, 12000000);
    assert.equal(runway.runwayMonths, 10);
  });

  it("validates squad allocation capacity and runway safely", () => {
    assert.equal(calculateAllocatedMemberCost(3200, 60), 1920);
    assert.equal(calculateRunwayMonths(640000, 32000), 20);
    assert.equal(calculateRunwayMonths(640000, 0), null);
    assert.deepEqual(validateAllocationCapacity(60, 50), {
      nextTotalPct: 110,
      isOverAllocated: true,
    });
  });

  it("enforces Phase 1 equity-only range (20%-40%), dual EGP/USD FX, and actual-cost payroll recharges", () => {
    const fx = { USD: 1, EGP: 0.02, SAR: 0.2667, AED: 0.2723 };
    assert.equal(convertToEgp(1000, "USD", fx), 50000);
    assert.equal(convertToEgp(37500, "EGP", fx), 37500);

    assert.equal(validateStudioEquityRange(19).valid, false);
    assert.equal(validateStudioEquityRange(20).valid, true);
    assert.equal(validateStudioEquityRange(30).valid, true);
    assert.equal(validateStudioEquityRange(40).valid, true);
    assert.equal(validateStudioEquityRange(41).valid, false);

    // Actual-cost recharge (zero markup): $4,000 net pay * 60% = $2,400 = 120,000 EGP @ 50 EGP/USD
    assert.deepEqual(
      calculateActualPayrollRecharge({
        actualCostUsd: 4000,
        allocationPct: 60,
        fxUsdToEgp: 50,
      }),
      { rechargedUsd: 2400, rechargedEgp: 120000 }
    );
  });
});
