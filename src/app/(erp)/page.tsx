import Link from "next/link";
import {
  ArrowUpRight,
  CheckSquare,
  Landmark,
  Rocket,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { dict } from "@/lib/i18n";
import { prisma } from "@/lib/prisma";
import { getFxRatesMap } from "@/lib/fx";
import { CURRENT_PERIOD } from "@/lib/constants";
import {
  canApproveExpenses,
  canApproveLeaves,
  canManageStudio,
  canViewCompensation,
  getExpenseScopeWhere,
  getLeaveScopeWhere,
  getRoleScopeSummary,
  getVentureScopeWhere,
} from "@/lib/rbac";
import {
  calculateTreasuryRunway,
  convertToEgp,
  convertToUsd,
} from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { KpiGrid, StatCard } from "@/components/ui/stat-card";

export default async function FoundersHqPage() {
  const [viewer, lang, fxRates] = await Promise.all([
    requireSession(),
    getLang(),
    getFxRatesMap(),
  ]);
  const isAr = lang === "ar";
  const t = dict[lang];

  const showFinancialTotals = canViewCompensation(viewer.role);
  const showApprovals = canApproveExpenses(viewer.role);
  const showLeaveQueue = canApproveLeaves(viewer.role);
  const showVentureEquity =
    showFinancialTotals ||
    canManageStudio(viewer.role) ||
    viewer.role === "VENTURE_FOUNDER";
  const scopeInfo = getRoleScopeSummary(viewer.role, lang);

  const myAllocationsList =
    viewer.role === "TEAM_MEMBER"
      ? await prisma.allocation.findMany({
          where: { userId: viewer.id, periodLabel: CURRENT_PERIOD },
          select: { ventureId: true },
        })
      : [];
  const allocatedVentureIds = myAllocationsList.map((a) => a.ventureId);
  const ventureWhere = getVentureScopeWhere(viewer, allocatedVentureIds);

  const [
    users,
    subscriptions,
    expenses,
    paidInvoices,
    pendingLeaves,
    ventures,
    myAllocations,
    treasuryAccounts,
    latestKpis,
    recentLogs,
    legalEntities,
    featureFlags,
  ] = await Promise.all([
    showFinancialTotals
      ? prisma.user.findMany({
          where: { active: true },
          select: { id: true, arm: true, monthlyCost: true },
        })
      : Promise.resolve([]),
    showFinancialTotals
      ? prisma.subscription.findMany({
          where: { active: true },
          select: { arm: true, monthlyCost: true },
        })
      : Promise.resolve([]),
    prisma.expenseRequest.findMany({
      where: getExpenseScopeWhere(viewer),
      include: {
        costCenter: { select: { code: true, type: true } },
        submitter: { select: { name: true, nameAr: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    showFinancialTotals
      ? prisma.revenueInvoice.findMany({
          where: { status: "PAID" },
          select: { totalAmount: true, currency: true },
        })
      : Promise.resolve([]),
    showLeaveQueue
      ? prisma.leaveRequest.count({
          where: { AND: [{ status: "PENDING" }, getLeaveScopeWhere(viewer)] },
        })
      : Promise.resolve(0),
    prisma.venture.findMany({
      where: { AND: [ventureWhere, { stage: { not: "ARCHIVED" } }] },
      include: {
        lead: { select: { name: true, nameAr: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.allocation.findMany({
      where: { userId: viewer.id, periodLabel: CURRENT_PERIOD },
      include: { venture: { select: { id: true, name: true, nameAr: true } } },
    }),
    showFinancialTotals
      ? prisma.treasuryAccount.findMany({
          where: { active: true },
          select: { currency: true, balance: true, active: true },
        })
      : Promise.resolve([]),
    showVentureEquity
      ? prisma.ventureKpiUpdate.findMany({
          where: { venture: ventureWhere },
          include: {
            venture: { select: { id: true, name: true, nameAr: true, stage: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 6,
        })
      : Promise.resolve([]),
    showFinancialTotals
      ? prisma.auditLog.findMany({
          include: { actor: { select: { name: true, nameAr: true } } },
          orderBy: { createdAt: "desc" },
          take: 6,
        })
      : Promise.resolve([]),
    showFinancialTotals
      ? prisma.legalEntity.findMany({ orderBy: [{ entityType: "asc" }, { code: "asc" }] })
      : Promise.resolve([]),
    showFinancialTotals
      ? prisma.featureFlag.findMany({ orderBy: { key: "asc" } })
      : Promise.resolve([]),
  ]);

  const payrollTotal = users.reduce((s, u) => s + u.monthlyCost, 0);
  const saasTotal = subscriptions.reduce((s, sub) => s + sub.monthlyCost, 0);
  const approvedExpenses = expenses.filter(
    (e) => e.status === "APPROVED" || e.status === "PAID"
  );
  const approvedExpensesUsd = approvedExpenses.reduce(
    (s, e) => s + convertToUsd(e.amount, e.currency, fxRates),
    0
  );
  const collectedRevenueUsd = paidInvoices.reduce(
    (s, inv) => s + convertToUsd(inv.totalAmount, inv.currency, fxRates),
    0
  );

  const totalMonthlyBurn = payrollTotal + saasTotal + approvedExpensesUsd;
  const netMonthlyBurn = Math.max(0, totalMonthlyBurn - collectedRevenueUsd);
  const treasury = calculateTreasuryRunway({
    accounts: treasuryAccounts,
    netMonthlyBurnUsd: netMonthlyBurn || totalMonthlyBurn,
    fxRates,
  });

  const armBurn = {
    CORE: 0,
    STUDIO: 0,
  };
  for (const u of users) {
    if (u.arm === "STUDIO" || u.arm === "SHARED") armBurn.STUDIO += u.monthlyCost;
    else armBurn.CORE += u.monthlyCost;
  }
  for (const sub of subscriptions) {
    if (sub.arm === "STUDIO" || sub.arm === "SHARED")
      armBurn.STUDIO += sub.monthlyCost;
    else armBurn.CORE += sub.monthlyCost;
  }
  for (const exp of approvedExpenses) {
    const usd = convertToUsd(exp.amount, exp.currency, fxRates);
    if (exp.costCenter.type === "STUDIO" || exp.costCenter.type === "VENTURE")
      armBurn.STUDIO += usd;
    else armBurn.CORE += usd;
  }

  const pendingExpenses = expenses.filter((e) => e.status === "PENDING");

  const corePct =
    totalMonthlyBurn > 0 ? (armBurn.CORE / totalMonthlyBurn) * 100 : 0;
  const studioPct =
    totalMonthlyBurn > 0 ? (armBurn.STUDIO / totalMonthlyBurn) * 100 : 0;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const coreDash = (corePct / 100) * circumference;
  const studioDash = (studioPct / 100) * circumference;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nafez Venture — HQ Command"
        eyebrowTone="hq"
        title={
          isAr
            ? `أهلاً ${viewer.nameAr} — مركز القيادة`
            : `Welcome, ${viewer.name} — Nafez HQ`
        }
        subtitle={
          isAr
            ? "نظام إدارة باني الشركات — Nafez HQ (مصر • EGP محلي / USD مجمّع) وNafez Studio (حصص 20%–40%)"
            : "Venture Builder Operating System — Nafez HQ LLC (EGP Ledger / USD Reporting) & Nafez Studio"
        }
        actions={
          <>
            <Link
              href="/access"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Badge dot variant="primary">
                {scopeInfo.badge}
              </Badge>
            </Link>
            <Link
              href="/finance"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Wallet className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              {isAr ? "تقديم طلب صرف" : "Submit Expense"}
            </Link>
            {showApprovals || showLeaveQueue ? (
              <Link
                href="/approvals"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                <CheckSquare className="h-3.5 w-3.5 text-amber-400 dark:text-amber-600" />
                {isAr ? "الموافقات المعلقة" : "Approvals"} (
                <span className="tabular-nums">
                  {(showApprovals ? pendingExpenses.length : 0) + pendingLeaves}
                </span>
                )
              </Link>
            ) : null}
          </>
        }
      />

      {/* Transparent Role Scope Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-4 py-2.5 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-bold text-indigo-800 dark:text-indigo-300">
            {t.roles[viewer.role as keyof typeof t.roles]}:
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            {scopeInfo.description}
          </span>
        </div>
        <Link
          href="/access"
          className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline shrink-0"
        >
          {isAr ? "تفاصيل صلاحياتي" : "View Permissions"} →
        </Link>
      </div>

      {/* Top Executive KPI Strip */}
      <KpiGrid columns={4}>
        {showFinancialTotals ? (
          <StatCard
            borderless
            label={
              isAr
                ? "صافي الحرق الشهري والـ Runway"
                : "Net Burn & HQ Runway"
            }
            value={formatCurrency(netMonthlyBurn, "USD", lang)}
            meta={
              treasury.runwayMonths !== null
                ? `${isAr ? "كاش الخزينة:" : "Treasury:"} ${formatCurrency(treasury.totalCashUsd, "USD", lang)} • ${treasury.runwayMonths} ${t.common.months}`
                : `${formatCurrency(convertToEgp(netMonthlyBurn, "USD", fxRates), "EGP", lang)} • ${isAr ? "بعد الإيرادات" : "Net of revenue"}`
            }
            icon={<TrendingUp className="h-3.5 w-3.5" />}
            tone="indigo"
          />
        ) : (
          <StatCard
            borderless
            label={isAr ? "توزيع وقتي الحالي" : "My Studio Allocation"}
            value={`${myAllocations.reduce((s, a) => s + a.percentage, 0)}%`}
            meta={`${myAllocations.length} ${isAr ? "مشاريع مكلّف بها" : "active ventures"}`}
            icon={<Rocket className="h-3.5 w-3.5" />}
            tone="violet"
          />
        )}

        <StatCard
          borderless
          label={isAr ? "مشاريع Nafez Studio" : "Nafez Studio Builds"}
          value={ventures.length}
          meta={`${
            ventures.filter(
              (v) => v.stage === "MVP_BUILD" || v.stage === "SPIN_OUT"
            ).length
          } ${isAr ? "في مرحلة البناء أو الإطلاق" : "in MVP / Spin-out"}`}
          icon={<Rocket className="h-3.5 w-3.5" />}
          tone="violet"
        />

        {showFinancialTotals ? (
          <StatCard
            borderless
            label={
              isAr ? "متوسط حصة Nafez Studio" : "Avg Studio Equity Stake"
            }
            value={`${
              ventures.length > 0
                ? Math.round(
                    (ventures.reduce((s, v) => s + v.studioEquityPct, 0) /
                      ventures.length) *
                      10
                  ) / 10
                : 0
            }%`}
            meta={
              isAr
                ? "نطاق البناء المعتمد: 20%–40% حصص فقط"
                : "20%–40% Equity-Only Build Target"
            }
            icon={<Landmark className="h-3.5 w-3.5" />}
            tone="emerald"
            valueClassName="text-emerald-700 dark:text-emerald-400"
          />
        ) : (
          <StatCard
            borderless
            label={isAr ? "طلبات الصرف الخاصة بي" : "My Expense Claims"}
            value={expenses.length}
            meta={`${pendingExpenses.length} ${t.common.pending}`}
            icon={<Wallet className="h-3.5 w-3.5" />}
            tone="indigo"
          />
        )}

        <StatCard
          borderless
          label={
            showApprovals || showLeaveQueue
              ? isAr
                ? "قرارات بانتظار الاعتماد"
                : "Pending Approvals"
              : isAr
                ? "الذراع والدور"
                : "Arm Assignment"
          }
          value={
            showApprovals || showLeaveQueue
              ? (showApprovals ? pendingExpenses.length : 0) + pendingLeaves
              : t.arms[viewer.arm as keyof typeof t.arms]
          }
          meta={
            showApprovals || showLeaveQueue
              ? `${showApprovals ? pendingExpenses.length : 0} ${isAr ? "مصروفات" : "expenses"} • ${pendingLeaves} ${isAr ? "إجازات" : "leaves"}`
              : t.roles[viewer.role as keyof typeof t.roles]
          }
          icon={<CheckSquare className="h-3.5 w-3.5" />}
          tone="amber"
        />
      </KpiGrid>

      {/* Visual Cost Allocation Breakdown */}
      {showFinancialTotals ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>
                {isAr
                  ? "توزيع التكلفة الشهرية (Nafez HQ vs Nafez Studio)"
                  : "Monthly Cost Allocation (Nafez HQ vs Nafez Studio)"}
              </CardTitle>
              <CardDescription>
                {isAr
                  ? "إجمالي المصروفات التشغيلية (USD / EGP) من الرواتب المركزية وSaaS والمصروفات"
                  : "Gross monthly burn in USD & EGP (HQ Payroll + SaaS + FX-normalized expenses)"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="relative mx-auto h-36 w-36 shrink-0 sm:mx-0">
                <svg
                  viewBox="0 0 140 140"
                  className="h-full w-full -rotate-90"
                  aria-label="Arm burn distribution"
                >
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeWidth="16"
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth="16"
                    strokeDasharray={`${coreDash} ${circumference}`}
                    strokeDashoffset={0}
                  />
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#7c3aed"
                    strokeWidth="16"
                    strokeDasharray={`${studioDash} ${circumference}`}
                    strokeDashoffset={-coreDash}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-semibold text-slate-400">
                    {isAr ? "الإجمالي" : "Gross"}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatCurrency(totalMonthlyBurn, "USD", lang)}
                  </span>
                </div>
              </div>

              <div className="flex-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    label: "Nafez HQ",
                    amount: armBurn.CORE,
                    pct: Math.round(corePct),
                    dot: "bg-indigo-600",
                    badge: "primary" as const,
                  },
                  {
                    label: "Nafez Studio",
                    amount: armBurn.STUDIO,
                    pct: Math.round(studioPct),
                    dot: "bg-violet-600",
                    badge: "studio" as const,
                  },
                ].map((arm) => (
                  <div
                    key={arm.label}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span className={`h-2 w-2 rounded-full ${arm.dot}`} />
                        {arm.label}
                      </span>
                      <Badge variant={arm.badge}>{arm.pct}%</Badge>
                    </div>
                    <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(arm.amount, "USD", lang)}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {isAr ? "التدفقات والهيكل المالي" : "Cashflow & Cost Structure"}
              </CardTitle>
              <CardDescription>
                {isAr
                  ? "الإيرادات المحصلة مقابل الرواتب وSaaS والمصروفات"
                  : "Collected AR vs Payroll, SaaS & Direct Spend"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/60 px-3 py-2 flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-900 dark:text-emerald-200">
                  {isAr ? "إيرادات فواتير محصلة" : "Collected Revenue"}
                </span>
                <span className="font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  +{formatCurrency(collectedRevenueUsd, "USD", lang)}
                </span>
              </div>
              {[
                {
                  label: isAr ? "رواتب وعقود الفريق" : "Team Payroll & EIRs",
                  value: payrollTotal,
                  color: "bg-indigo-600",
                },
                {
                  label: isAr ? "أدوات واشتراكات SaaS" : "Active SaaS Stack",
                  value: saasTotal,
                  color: "bg-sky-500",
                },
                {
                  label: isAr ? "مصروفات مباشرة معتمدة" : "Direct Expenses",
                  value: approvedExpensesUsd,
                  color: "bg-amber-500",
                },
              ].map((item) => {
                const pct =
                  totalMonthlyBurn > 0
                    ? Math.round((item.value / totalMonthlyBurn) * 100)
                    : 0;
                return (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-600 dark:text-slate-400">
                        {item.label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(item.value, "USD", lang)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Studio Snapshot + Capital Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>
                {isAr ? "نبض Nafez Studio" : "Nafez Studio Snapshot"}
              </CardTitle>
              <Link
                href="/studio"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {isAr ? "فتح الاستوديو" : "Open Studio"}
                <ArrowUpRight className="h-3.5 w-3.5 rtl:-rotate-90" />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {ventures.slice(0, 4).map((v) => (
              <Link
                key={v.id}
                href={`/studio/${v.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3 transition hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-500/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        v.healthStatus === "RED"
                          ? "bg-rose-500"
                          : v.healthStatus === "YELLOW"
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                    />
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {isAr ? v.nameAr : v.name}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {v.sector} •{" "}
                    {v.lead
                      ? isAr
                        ? v.lead.nameAr
                        : v.lead.name
                      : "Unassigned"}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant="studio">
                    {t.ventureStages[v.stage as keyof typeof t.ventureStages]}
                  </Badge>
                  {showVentureEquity ? (
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {v.studioEquityPct}%
                    </span>
                  ) : null}
                </div>
              </Link>
            ))}
            {showVentureEquity && latestKpis.length > 0 ? (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {isAr ? "مؤشرات النمو بعد الإطلاق" : "Latest Spin-Out & Build Traction"}
                </div>
                {latestKpis.slice(0, 3).map((kpi) => (
                  <Link
                    key={kpi.id}
                    href={`/studio/${kpi.venture.id}`}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {isAr ? kpi.venture.nameAr : kpi.venture.name}
                      </span>
                      <span className="mx-1.5 text-slate-400">•</span>
                      <span className="text-slate-500 tabular-nums">
                        MRR {formatCurrency(kpi.mrrUsd, "USD", lang)} •{" "}
                        {kpi.runwayMonths} {t.common.months}
                      </span>
                    </div>
                    <Badge
                      dot
                      variant={
                        kpi.healthStatus === "RED"
                          ? "danger"
                          : kpi.healthStatus === "YELLOW"
                            ? "warning"
                            : "success"
                      }
                    >
                      {t.health[kpi.healthStatus as keyof typeof t.health]}
                    </Badge>
                  </Link>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {showFinancialTotals ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>
                  {isAr
                    ? "الكيانات القانونية وحوكمة باني الشركات"
                    : "Legal Entities & Venture Builder Governance"}
                </CardTitle>
                <Link
                  href="/access"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {isAr ? "التفاصيل" : "View Matrix"}
                  <ArrowUpRight className="h-3.5 w-3.5 rtl:-rotate-90" />
                </Link>
              </div>
              <CardDescription>
                {isAr
                  ? "تعدد الكيانات القانونية (EGP محلي / USD مجمّع) وسياسات التشغيل النشطة"
                  : "Multi-entity LLC & SPV structure (EGP / USD) & active build policies"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {legalEntities.map((ent) => (
                <div
                  key={ent.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {isAr ? ent.nameAr : ent.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {ent.code} • {ent.functionalCurrency} → {ent.reportingCurrency}
                    </div>
                  </div>
                  <Badge variant={ent.entityType === "HQ_OPERATING" ? "primary" : "studio"}>
                    {ent.entityType}
                  </Badge>
                </div>
              ))}
              {featureFlags.map((ff) => (
                <div
                  key={ff.key}
                  className="flex items-center justify-between rounded-xl border border-amber-200/70 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/30 px-3.5 py-2 text-xs"
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                    {isAr ? ff.labelAr : ff.label}
                  </span>
                  <Badge dot variant={ff.enabled ? "success" : "warning"}>
                    {ff.enabled
                      ? isAr
                        ? "مفعّل"
                        : "Active"
                      : isAr
                        ? "مقفل"
                        : "Locked"}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>
                {isAr ? "توزيع مشاريعي الحالية" : "My Active Venture Assignments"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {myAllocations.length === 0 ? (
                <p className="text-sm text-slate-400">{t.common.noData}</p>
              ) : (
                myAllocations.map((a) => (
                  <Link
                    key={a.id}
                    href={`/studio/${a.ventureId}`}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50 px-4 py-3"
                  >
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isAr ? a.venture.nameAr : a.venture.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {a.roleOnVenture}
                      </div>
                    </div>
                    <Badge variant="studio">{a.percentage}%</Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Recent Executive Activity */}
      {showFinancialTotals && recentLogs.length > 0 ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>
                {isAr ? "أحدث الحركات في النظام" : "Latest System Activity"}
              </CardTitle>
              <Link
                href="/vault"
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {isAr ? "سجل التدقيق الكامل" : "Full Audit Log"}
              </Link>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                    {log.action}
                  </span>
                  <span className="text-slate-400">
                    {formatDate(log.createdAt, lang)}
                  </span>
                </div>
                <p className="mt-1 text-slate-700 dark:text-slate-300">
                  {log.summary}
                </p>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {isAr ? log.actor.nameAr : log.actor.name}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
