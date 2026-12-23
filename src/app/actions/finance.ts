"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireActionSession } from "@/lib/auth";
import {
  canApproveExpenses,
  canManageStudio,
  canManageTeam,
  getAllowedInvoiceArms,
  getCostCenterScopeWhere,
} from "@/lib/rbac";
import { getFeatureFlags } from "@/lib/features";
import { getFxRatesMap } from "@/lib/fx";
import { recordAuditLog } from "@/lib/audit";
import { notifyRoles, notifyUser } from "@/lib/notifications";
import {
  calculateActualPayrollRecharge,
  calculateInvoiceTotal,
  calculatePayrollItemNet,
  convertToEgp,
  roundCurrency,
} from "@/lib/finance-calc";
import { ARMS, CURRENCIES, EXPENSE_CATEGORIES, TAX_TYPES } from "@/lib/constants";

const createExpenseSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(600).optional(),
  amount: z.coerce.number().positive(),
  currency: z.enum(CURRENCIES).default("USD"),
  category: z.enum(EXPENSE_CATEGORIES),
  costCenterId: z.string().min(1),
  receiptRef: z.string().max(120).optional(),
  attachmentUrl: z.string().max(300).optional(),
});

export async function createExpenseAction(formData: FormData) {
  const session = await requireActionSession();

  const parsed = createExpenseSchema.parse({
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    amount: formData.get("amount"),
    currency: formData.get("currency") || "USD",
    category: formData.get("category"),
    costCenterId: formData.get("costCenterId"),
    receiptRef: formData.get("receiptRef") || undefined,
    attachmentUrl: formData.get("attachmentUrl") || undefined,
  });

  const allowedCc = await prisma.costCenter.findFirst({
    where: {
      AND: [
        { id: parsed.costCenterId },
        getCostCenterScopeWhere(session),
      ],
    },
    select: { id: true },
  });
  if (!allowedCc) {
    throw new Error(
      "Forbidden: You cannot submit expenses to this cost center."
    );
  }

  const fxRates = await getFxRatesMap();
  const amountEgp = convertToEgp(parsed.amount, parsed.currency, fxRates);

  const expense = await prisma.expenseRequest.create({
    data: {
      title: parsed.title,
      description: parsed.description,
      amount: parsed.amount,
      currency: parsed.currency,
      amountEgp,
      category: parsed.category,
      costCenterId: parsed.costCenterId,
      receiptRef: parsed.receiptRef,
      attachmentUrl: parsed.attachmentUrl,
      submitterId: session.id,
      status: "PENDING",
    },
  });

  await Promise.all([
    recordAuditLog({
      actorId: session.id,
      action: "EXPENSE_SUBMITTED",
      entityType: "ExpenseRequest",
      entityId: expense.id,
      summary: `Submitted expense "${expense.title}" (${expense.amount} ${expense.currency})`,
    }),
    notifyRoles(["FOUNDER", "FINANCE_OPS"], {
      title: `New Expense Request: ${expense.title}`,
      titleAr: `طلب صرف جديد: ${expense.title}`,
      body: `${session.name} submitted ${expense.amount} ${expense.currency} for approval.`,
      href: "/approvals",
      category: "APPROVAL",
      excludeUserId: session.id,
    }),
  ]);

  revalidatePath("/finance");
  revalidatePath("/approvals");
  revalidatePath("/studio");
  revalidatePath("/");
}

export async function reviewExpenseAction(input: {
  expenseId: string;
  status: "APPROVED" | "REJECTED" | "PAID";
  rejectionReason?: string;
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Finance & Ops can review expenses."
    );
  }

  const existing = await prisma.expenseRequest.findUnique({
    where: { id: input.expenseId },
  });
  if (!existing) throw new Error("Expense request not found.");

  const reason =
    input.status === "REJECTED"
      ? input.rejectionReason?.trim() || "Declined during review"
      : null;

  const updated = await prisma.expenseRequest.update({
    where: { id: input.expenseId },
    data: {
      status: input.status,
      rejectionReason: reason,
      approvedById: session.id,
      approvedAt: new Date(),
    },
  });

  await Promise.all([
    recordAuditLog({
      actorId: session.id,
      action: `EXPENSE_${input.status}`,
      entityType: "ExpenseRequest",
      entityId: updated.id,
      summary: `Marked expense "${updated.title}" (${updated.amount} ${updated.currency}) as ${input.status}${reason ? ` — ${reason}` : ""}`,
    }),
    notifyUser(updated.submitterId, {
      title: `Expense ${input.status}: ${updated.title}`,
      titleAr: `تم تحديث طلب الصرف (${input.status}): ${updated.title}`,
      body: reason ?? `${updated.amount} ${updated.currency} updated by ${session.name}.`,
      href: "/finance",
      category: "APPROVAL",
    }),
  ]);

  revalidatePath("/finance");
  revalidatePath("/approvals");
  revalidatePath("/studio");
  revalidatePath("/");
}

export async function updateExchangeRateAction(input: {
  currency: (typeof CURRENCIES)[number];
  rateToUsd: number;
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }
  if (input.currency === "USD") return;
  const rate = z.number().positive().parse(input.rateToUsd);

  await prisma.exchangeRate.upsert({
    where: { currency: input.currency },
    update: { rateToUsd: rate },
    create: { currency: input.currency, rateToUsd: rate },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "FX_RATE_UPDATED",
    entityType: "ExchangeRate",
    entityId: input.currency,
    summary: `Set 1 ${input.currency} = ${rate} USD`,
  });

  revalidatePath("/finance");
  revalidatePath("/studio");
  revalidatePath("/");
}

export async function generatePayrollRunAction(periodLabel: string) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const cleanPeriod = z.string().regex(/^\d{4}-\d{2}$/).parse(periodLabel.trim());

  const [existing, hqEntity, fxRates] = await Promise.all([
    prisma.payrollRun.findUnique({ where: { periodLabel: cleanPeriod } }),
    prisma.legalEntity.findFirst({
      where: { entityType: "HQ_OPERATING", active: true },
      select: { id: true },
    }),
    getFxRatesMap(),
  ]);
  if (existing) {
    throw new Error(`Payroll run for ${cleanPeriod} already exists.`);
  }

  const periodStart = new Date(`${cleanPeriod}-01T00:00:00.000Z`);
  const periodEnd = new Date(
    Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth() + 1, 0, 23, 59, 59)
  );
  const egpToUsd = fxRates.EGP && fxRates.EGP > 0 ? fxRates.EGP : 0.02;
  const fxUsdToEgp = roundCurrency(1 / egpToUsd);

  const activeUsers = await prisma.user.findMany({
    where: { active: true },
    include: {
      assignments: {
        orderBy: { effectiveFrom: "desc" },
      },
    },
    orderBy: { name: "asc" },
  });

  // Only include staff centrally on Nafez HQ payroll for this period (exclude staff transferred to a Spin-Out SPV)
  const hqPayrollUsers = activeUsers.filter((u) => {
    if (!hqEntity || u.assignments.length === 0) return true;
    const hqActive = u.assignments.some(
      (a) =>
        a.legalEntityId === hqEntity.id &&
        a.effectiveFrom <= periodEnd &&
        (a.effectiveTo === null || a.effectiveTo >= periodStart)
    );
    return hqActive;
  });

  const totalBase = roundCurrency(
    hqPayrollUsers.reduce((s, u) => s + u.monthlyCost, 0)
  );

  const run = await prisma.payrollRun.create({
    data: {
      periodLabel: cleanPeriod,
      entityId: hqEntity?.id ?? null,
      fxUsdToEgp,
      status: "DRAFT",
      totalBaseUsd: totalBase,
      totalBonusUsd: 0,
      totalDeductionsUsd: 0,
      totalNetUsd: totalBase,
      totalNetEgp: roundCurrency(totalBase * fxUsdToEgp),
      items: {
        create: hqPayrollUsers.map((u) => ({
          userId: u.id,
          arm: u.arm,
          baseSalary: u.monthlyCost,
          bonus: 0,
          deductions: 0,
          netPay: u.monthlyCost,
        })),
      },
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "PAYROLL_GENERATED",
    entityType: "PayrollRun",
    entityId: run.id,
    summary: `Generated ${cleanPeriod} Nafez HQ payroll draft ($${totalBase} / ${roundCurrency(totalBase * fxUsdToEgp)} EGP across ${hqPayrollUsers.length} HQ-assigned members)`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

export async function updatePayrollItemAction(input: {
  itemId: string;
  bonus: number;
  deductions: number;
  notes?: string;
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const bonus = z.number().nonnegative().parse(input.bonus);
  const deductions = z.number().nonnegative().parse(input.deductions);

  await prisma.$transaction(async (tx) => {
    const item = await tx.payrollItem.findUnique({
      where: { id: input.itemId },
      include: { payrollRun: true },
    });
    if (!item || item.payrollRun.status !== "DRAFT") {
      throw new Error("Only DRAFT payroll items can be edited.");
    }

    const netPay = calculatePayrollItemNet({
      baseSalary: item.baseSalary,
      bonus,
      deductions,
    });

    await tx.payrollItem.update({
      where: { id: input.itemId },
      data: { bonus, deductions, netPay, notes: input.notes ?? null },
    });

    const allItems = await tx.payrollItem.findMany({
      where: { payrollRunId: item.payrollRunId },
    });

    await tx.payrollRun.update({
      where: { id: item.payrollRunId },
      data: {
        totalBaseUsd: roundCurrency(
          allItems.reduce((s, i) => s + i.baseSalary, 0)
        ),
        totalBonusUsd: roundCurrency(allItems.reduce((s, i) => s + i.bonus, 0)),
        totalDeductionsUsd: roundCurrency(
          allItems.reduce((s, i) => s + i.deductions, 0)
        ),
        totalNetUsd: roundCurrency(allItems.reduce((s, i) => s + i.netPay, 0)),
        totalNetEgp: roundCurrency(
          allItems.reduce((s, i) => s + i.netPay, 0) * item.payrollRun.fxUsdToEgp
        ),
      },
    });
  });

  revalidatePath("/finance");
}

export async function reviewPayrollRunAction(input: {
  runId: string;
  status: "APPROVED" | "PAID";
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const run = await prisma.$transaction(async (tx) => {
    const updated = await tx.payrollRun.update({
      where: { id: input.runId },
      data: {
        status: input.status,
        approvedById: session.id,
        ...(input.status === "PAID" ? { paidAt: new Date() } : {}),
      },
      include: { items: true },
    });

    if (input.status === "PAID") {
      await tx.payrollCostRecharge.deleteMany({
        where: { payrollRunId: updated.id },
      });

      const allocations = await tx.allocation.findMany({
        where: { periodLabel: updated.periodLabel },
        include: { venture: { select: { id: true, costCenterId: true } } },
      });

      const rechargeRows: {
        payrollRunId: string;
        payrollItemId: string;
        ventureId: string;
        costCenterId: string;
        userId: string;
        periodLabel: string;
        allocationPct: number;
        rechargedUsd: number;
        rechargedEgp: number;
      }[] = [];

      for (const item of updated.items) {
        const userAllocs = allocations.filter((a) => a.userId === item.userId);
        for (const alloc of userAllocs) {
          const calc = calculateActualPayrollRecharge({
            actualCostUsd: item.netPay,
            allocationPct: alloc.percentage,
            fxUsdToEgp: updated.fxUsdToEgp,
          });
          rechargeRows.push({
            payrollRunId: updated.id,
            payrollItemId: item.id,
            ventureId: alloc.ventureId,
            costCenterId: alloc.venture.costCenterId,
            userId: item.userId,
            periodLabel: updated.periodLabel,
            allocationPct: alloc.percentage,
            rechargedUsd: calc.rechargedUsd,
            rechargedEgp: calc.rechargedEgp,
          });
        }
      }

      if (rechargeRows.length > 0) {
        await tx.payrollCostRecharge.createMany({ data: rechargeRows });
      }
    }

    return updated;
  });

  await recordAuditLog({
    actorId: session.id,
    action: `PAYROLL_${input.status}`,
    entityType: "PayrollRun",
    entityId: run.id,
    summary: `Marked payroll ${run.periodLabel} ($${run.totalNetUsd} / ${run.totalNetEgp} EGP) as ${input.status} with actual-cost venture recharges`,
  });

  if (input.status === "PAID") {
    await notifyRoles(
      ["FOUNDER", "FINANCE_OPS", "STUDIO_LEAD", "TEAM_MEMBER"],
      {
        title: `Payroll Settled: ${run.periodLabel}`,
        titleAr: `تم صرف مسير رواتب ${run.periodLabel}`,
        body: `Monthly payroll for ${run.periodLabel} has been marked as PAID.`,
        href: "/finance",
        category: "PAYROLL",
      }
    );
  }

  revalidatePath("/finance");
  revalidatePath("/");
}

const createInvoiceSchema = z.object({
  clientName: z.string().min(2).max(140),
  title: z.string().min(2).max(180),
  arm: z.enum(["CORE", "STUDIO"]).default("STUDIO"),
  ventureId: z.string().optional(),
  amount: z.coerce.number().positive(),
  taxPct: z.coerce.number().min(0).max(50).default(14),
  taxType: z.enum(TAX_TYPES).default("EG_VAT_14"),
  currency: z.enum(CURRENCIES).default("EGP"),
  dueDate: z.string().min(4),
});

export async function createInvoiceAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role) && !canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const flags = await getFeatureFlags();
  const rawVentureId = String(formData.get("ventureId") ?? "").trim();
  const parsed = createInvoiceSchema.parse({
    clientName: formData.get("clientName"),
    title: formData.get("title"),
    arm: formData.get("arm") || "STUDIO",
    ventureId: rawVentureId || undefined,
    amount: formData.get("amount"),
    taxPct: formData.get("taxPct") ?? 14,
    taxType: formData.get("taxType") || "EG_VAT_14",
    currency: formData.get("currency") || "EGP",
    dueDate: formData.get("dueDate"),
  });

  if (!flags.intercompanyInvoicing && parsed.ventureId) {
    throw new Error(
      "Monthly intercompany service invoices to Studio ventures are disabled under Phase 1 Equity-Only policy (20%-40%). Legal & tax review required before enabling."
    );
  }

  const allowedArms = getAllowedInvoiceArms(session.role);
  if (!allowedArms.includes(parsed.arm)) {
    throw new Error(
      "Forbidden: You can only issue invoices for your authorized arm."
    );
  }

  const hqEntity = await prisma.legalEntity.findFirst({
    where: { entityType: "HQ_OPERATING", active: true },
    select: { id: true },
  });

  const totalAmount = calculateInvoiceTotal(parsed.amount, parsed.taxPct);
  const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const etaStatus = flags.etaLiveSubmit ? "PENDING_ETA" : "SKIPPED_EXTERNAL_CPA";

  const inv = await prisma.revenueInvoice.create({
    data: {
      invoiceNumber,
      entityId: hqEntity?.id ?? null,
      clientName: parsed.clientName,
      title: parsed.title,
      arm: parsed.arm,
      ventureId: parsed.ventureId ?? null,
      amount: parsed.amount,
      taxPct: parsed.taxPct,
      taxType: parsed.taxType,
      totalAmount,
      currency: parsed.currency,
      etaStatus,
      status: "SENT",
      dueDate: new Date(parsed.dueDate),
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "INVOICE_CREATED",
    entityType: "RevenueInvoice",
    entityId: inv.id,
    summary: `Issued external invoice ${inv.invoiceNumber} (${etaStatus}) to ${inv.clientName} (${inv.totalAmount} ${inv.currency})`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

export async function updateInvoiceStatusAction(input: {
  invoiceId: string;
  status: "SENT" | "PAID" | "OVERDUE";
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const inv = await prisma.revenueInvoice.update({
    where: { id: input.invoiceId },
    data: {
      status: input.status,
      ...(input.status === "PAID" ? { paidAt: new Date() } : {}),
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: `INVOICE_${input.status}`,
    entityType: "RevenueInvoice",
    entityId: inv.id,
    summary: `Marked invoice ${inv.invoiceNumber} (${inv.totalAmount} ${inv.currency}) as ${input.status}`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

const costCenterSchema = z.object({
  code: z.string().min(2).max(24),
  name: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  type: z.enum(["HQ", "STUDIO"]),
  monthlyBudget: z.coerce.number().nonnegative(),
});

export async function createCostCenterAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const parsed = costCenterSchema.parse({
    code: String(formData.get("code") ?? "")
      .trim()
      .toUpperCase(),
    name: formData.get("name"),
    nameAr: formData.get("nameAr"),
    type: formData.get("type"),
    monthlyBudget: formData.get("monthlyBudget"),
  });

  const cc = await prisma.costCenter.create({ data: parsed });

  await recordAuditLog({
    actorId: session.id,
    action: "COST_CENTER_CREATED",
    entityType: "CostCenter",
    entityId: cc.id,
    summary: `Created cost center ${cc.code} with $${cc.monthlyBudget}/mo budget`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

export async function updateCostCenterBudgetAction(input: {
  costCenterId: string;
  monthlyBudget: number;
}) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }

  const budget = z.number().nonnegative().parse(input.monthlyBudget);
  const cc = await prisma.costCenter.update({
    where: { id: input.costCenterId },
    data: { monthlyBudget: budget },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "COST_CENTER_BUDGET_UPDATED",
    entityType: "CostCenter",
    entityId: cc.id,
    summary: `Updated ${cc.code} monthly budget to $${budget}`,
  });

  revalidatePath("/finance");
  revalidatePath("/studio");
  revalidatePath("/");
}

const createSubscriptionSchema = z.object({
  name: z.string().min(2).max(120),
  vendor: z.string().min(2).max(120),
  arm: z.enum(ARMS),
  monthlyCost: z.coerce.number().nonnegative(),
  billingCycle: z.enum(["MONTHLY", "YEARLY"]).default("MONTHLY"),
  seats: z.coerce.number().int().positive().default(1),
  renewalDate: z.string().min(4),
});

export async function createSubscriptionAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role) && !canManageTeam(session.role)) {
    throw new Error("Forbidden");
  }

  const parsed = createSubscriptionSchema.parse({
    name: formData.get("name"),
    vendor: formData.get("vendor"),
    arm: formData.get("arm"),
    monthlyCost: formData.get("monthlyCost"),
    billingCycle: formData.get("billingCycle") || "MONTHLY",
    seats: formData.get("seats") || 1,
    renewalDate: formData.get("renewalDate"),
  });

  const sub = await prisma.subscription.create({
    data: {
      ...parsed,
      renewalDate: new Date(parsed.renewalDate),
      ownerId: session.id,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "SUBSCRIPTION_ADDED",
    entityType: "Subscription",
    entityId: sub.id,
    summary: `Added SaaS subscription "${sub.name}" ($${sub.monthlyCost}/mo)`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

export async function toggleSubscriptionAction(id: string) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error("Forbidden");
  }
  const existing = await prisma.subscription.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  await prisma.subscription.update({
    where: { id },
    data: { active: !existing.active },
  });

  revalidatePath("/finance");
  revalidatePath("/");
}

const treasuryAccountSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  accountType: z.enum(["BANK_EGP", "BANK_USD", "SAFE_CASH"]),
  currency: z.enum(CURRENCIES),
  balance: z.coerce.number().min(0),
  institution: z.string().max(120).optional(),
});

export async function upsertTreasuryAccountAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Finance & Ops can manage HQ Treasury accounts."
    );
  }

  const rawId = String(formData.get("id") ?? "").trim();
  const parsed = treasuryAccountSchema.parse({
    id: rawId || undefined,
    name: formData.get("name"),
    nameAr: formData.get("nameAr"),
    accountType: formData.get("accountType") || "BANK_EGP",
    currency: formData.get("currency") || "EGP",
    balance: formData.get("balance") ?? 0,
    institution: String(formData.get("institution") ?? "").trim() || undefined,
  });

  const hqEntity = await prisma.legalEntity.findFirst({
    where: { entityType: "HQ_OPERATING", active: true },
    select: { id: true },
  });

  const account = parsed.id
    ? await prisma.treasuryAccount.update({
        where: { id: parsed.id },
        data: {
          name: parsed.name,
          nameAr: parsed.nameAr,
          accountType: parsed.accountType,
          currency: parsed.currency,
          balance: parsed.balance,
          institution: parsed.institution ?? null,
        },
      })
    : await prisma.treasuryAccount.create({
        data: {
          name: parsed.name,
          nameAr: parsed.nameAr,
          accountType: parsed.accountType,
          currency: parsed.currency,
          balance: parsed.balance,
          institution: parsed.institution ?? null,
          legalEntityId: hqEntity?.id ?? null,
        },
      });

  await recordAuditLog({
    actorId: session.id,
    action: parsed.id ? "TREASURY_UPDATED" : "TREASURY_CREATED",
    entityType: "TreasuryAccount",
    entityId: account.id,
    summary: `Set treasury "${account.name}" balance to ${account.balance} ${account.currency}`,
  });

  revalidatePath("/finance");
  revalidatePath("/");
}
