import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { getFxRatesMap } from "@/lib/fx";
import { convertToEgp, convertToUsd, roundCurrency } from "@/lib/finance-calc";
import {
  canApproveExpenses,
  canExportReports,
  getExpenseScopeWhere,
  getVentureScopeWhere,
} from "@/lib/rbac";
import { csvCell } from "@/lib/utils";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!canExportReports(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { type } = await params;

  if (type === "expenses") {
    const [rows, fxRates] = await Promise.all([
      prisma.expenseRequest.findMany({
        where: getExpenseScopeWhere(session),
        include: {
          costCenter: true,
          submitter: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      getFxRatesMap(),
    ]);

    const lines = [
      [
        "ID",
        "Title",
        "Amount",
        "Currency",
        "AmountUSD",
        "Category",
        "Status",
        "CostCenter",
        "Submitter",
        "Receipt",
        "AttachmentUrl",
        "CreatedAt",
      ]
        .map(csvCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.title,
          r.amount,
          r.currency,
          convertToUsd(r.amount, r.currency, fxRates),
          r.category,
          r.status,
          r.costCenter.code,
          r.submitter.name,
          r.receiptRef ?? "",
          r.attachmentUrl ?? "",
          r.createdAt.toISOString(),
        ]
          .map(csvCell)
          .join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nafez-expenses.csv"',
      },
    });
  }

  if (type === "ventures") {
    const rows = await prisma.venture.findMany({
      where: getVentureScopeWhere(session),
      include: { lead: { select: { name: true } }, costCenter: true },
      orderBy: { createdAt: "desc" },
    });

    const lines = [
      [
        "Name",
        "Sector",
        "Stage",
        "Lead",
        "AllocatedBudget",
        "MonthlyBudget",
        "StudioEquityPct",
        "TargetLaunch",
      ]
        .map(csvCell)
        .join(","),
      ...rows.map((r) =>
        [
          r.name,
          r.sector,
          r.stage,
          r.lead?.name ?? "",
          r.allocatedBudget,
          r.costCenter.monthlyBudget,
          r.studioEquityPct,
          r.targetLaunch ?? "",
        ]
          .map(csvCell)
          .join(",")
      ),
    ];

    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nafez-studio-ventures.csv"',
      },
    });
  }

  if (type === "portfolio") {
    return NextResponse.json(
      { error: "Nafez Venture operates strictly as a Venture Builder OS." },
      { status: 403 }
    );
  }

  if (type === "gl") {
    if (!canApproveExpenses(session.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const [fxRates, expenses, payrollRuns, recharges, invoices] =
      await Promise.all([
        getFxRatesMap(),
        prisma.expenseRequest.findMany({
          where: { status: { in: ["APPROVED", "PAID"] } },
          include: {
            costCenter: {
              include: { entity: { select: { code: true } } },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.payrollRun.findMany({
          where: { status: { in: ["APPROVED", "PAID"] } },
          include: { entity: { select: { code: true } } },
          orderBy: { periodLabel: "desc" },
        }),
        prisma.payrollCostRecharge.findMany({
          include: {
            costCenter: {
              include: { entity: { select: { code: true } } },
            },
            venture: { select: { name: true } },
          },
          orderBy: { periodLabel: "desc" },
        }),
        prisma.revenueInvoice.findMany({
          include: { entity: { select: { code: true } } },
          orderBy: { issueDate: "desc" },
        }),
      ]);

    const glLines: string[] = [
      [
        "EntryDate",
        "EntityCode",
        "JournalRef",
        "AccountCode",
        "AccountName",
        "CostCenter",
        "DebitEGP",
        "CreditEGP",
        "DebitUSD",
        "CreditUSD",
        "NativeCurrency",
        "NativeAmount",
        "TaxOrEtaStatus",
        "Description",
      ]
        .map(csvCell)
        .join(","),
    ];

    const pushDoubleEntry = (p: {
      date: string;
      entity: string;
      ref: string;
      drCode: string;
      drName: string;
      crCode: string;
      crName: string;
      cc: string;
      egp: number;
      usd: number;
      currency: string;
      nativeAmt: number;
      taxStatus: string;
      desc: string;
    }) => {
      glLines.push(
        [
          p.date,
          p.entity,
          p.ref,
          p.drCode,
          p.drName,
          p.cc,
          roundCurrency(p.egp),
          0,
          roundCurrency(p.usd),
          0,
          p.currency,
          p.nativeAmt,
          p.taxStatus,
          p.desc,
        ]
          .map(csvCell)
          .join(",")
      );
      glLines.push(
        [
          p.date,
          p.entity,
          p.ref,
          p.crCode,
          p.crName,
          p.cc,
          0,
          roundCurrency(p.egp),
          0,
          roundCurrency(p.usd),
          p.currency,
          p.nativeAmt,
          p.taxStatus,
          p.desc,
        ]
          .map(csvCell)
          .join(",")
      );
    };

    for (const e of expenses) {
      const usd = convertToUsd(e.amount, e.currency, fxRates);
      const egp = e.amountEgp ?? convertToEgp(e.amount, e.currency, fxRates);
      pushDoubleEntry({
        date: e.createdAt.toISOString().slice(0, 10),
        entity: e.costCenter.entity?.code ?? "NAFEZ-HQ-EG",
        ref: `EXP-${e.id.slice(-6).toUpperCase()}`,
        drCode: "5100",
        drName: `Operating Expense (${e.category})`,
        crCode: e.status === "PAID" ? "1110" : "2100",
        crName: e.status === "PAID" ? "Cash & Bank (EGP/USD)" : "Accounts Payable",
        cc: e.costCenter.code,
        egp,
        usd,
        currency: e.currency,
        nativeAmt: e.amount,
        taxStatus: e.receiptRef ?? "RECEIPT_ATTACHED",
        desc: e.title,
      });
    }

    for (const r of payrollRuns) {
      const egp = r.totalNetEgp > 0 ? r.totalNetEgp : roundCurrency(r.totalNetUsd * r.fxUsdToEgp);
      pushDoubleEntry({
        date: (r.paidAt ?? r.createdAt).toISOString().slice(0, 10),
        entity: r.entity?.code ?? "NAFEZ-HQ-EG",
        ref: `PAY-${r.periodLabel}`,
        drCode: "5200",
        drName: "Centralized HQ Payroll Expense",
        crCode: r.status === "PAID" ? "1110" : "2200",
        crName: r.status === "PAID" ? "Cash & Bank Disbursement" : "Payroll Payable",
        cc: "HQ-CORE",
        egp,
        usd: r.totalNetUsd,
        currency: "EGP",
        nativeAmt: egp,
        taxStatus: `FX_${r.fxUsdToEgp}`,
        desc: `Payroll Run ${r.periodLabel}`,
      });
    }

    for (const rec of recharges) {
      pushDoubleEntry({
        date: rec.createdAt.toISOString().slice(0, 10),
        entity: rec.costCenter.entity?.code ?? "NAFEZ-HQ-EG",
        ref: `RCH-${rec.periodLabel}-${rec.id.slice(-5).toUpperCase()}`,
        drCode: "5210",
        drName: "Venture Sweat-Equity Cost Accumulation (Actual Recharge)",
        crCode: "5299",
        crName: "HQ Payroll Allocation Offset",
        cc: rec.costCenter.code,
        egp: rec.rechargedEgp,
        usd: rec.rechargedUsd,
        currency: "EGP",
        nativeAmt: rec.rechargedEgp,
        taxStatus: `ALLOC_${rec.allocationPct}PCT`,
        desc: `Actual-cost payroll recharge (${rec.allocationPct}%) to ${rec.venture.name}`,
      });
    }

    for (const inv of invoices) {
      const usd = convertToUsd(inv.totalAmount, inv.currency, fxRates);
      const egp = convertToEgp(inv.totalAmount, inv.currency, fxRates);
      pushDoubleEntry({
        date: inv.issueDate.toISOString().slice(0, 10),
        entity: inv.entity?.code ?? "NAFEZ-HQ-EG",
        ref: inv.invoiceNumber,
        drCode: inv.status === "PAID" ? "1110" : "1200",
        drName: inv.status === "PAID" ? "Cash & Bank" : "Accounts Receivable",
        crCode: "4100",
        crName: `External Revenue + VAT (${inv.taxType})`,
        cc: inv.arm === "STUDIO" ? "STD-GENERAL" : "HQ-CORE",
        egp,
        usd,
        currency: inv.currency,
        nativeAmt: inv.totalAmount,
        taxStatus: inv.etaStatus,
        desc: `${inv.clientName} — ${inv.title}`,
      });
    }

    return new NextResponse(glLines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="nafez-cpa-gl-export.csv"',
      },
    });
  }

  return NextResponse.json({ error: "Unknown export type" }, { status: 400 });
}
