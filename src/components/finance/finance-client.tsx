"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building2,
  Check,
  Clock,
  CreditCard,
  Edit3,
  FileSpreadsheet,
  Globe2,
  Paperclip,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { KpiGrid, StatCard } from "@/components/ui/stat-card";
import { ActionAlert } from "@/components/ui/action-alert";
import { ExportCsvButton } from "@/components/ui/export-csv-button";
import { FileUploadInput } from "@/components/ui/file-upload-input";
import {
  createCostCenterAction,
  createExpenseAction,
  createInvoiceAction,
  createSubscriptionAction,
  generatePayrollRunAction,
  reviewPayrollRunAction,
  toggleSubscriptionAction,
  updateCostCenterBudgetAction,
  updateExchangeRateAction,
  updateInvoiceStatusAction,
  updatePayrollItemAction,
  upsertTreasuryAccountAction,
} from "@/app/actions/finance";
import {
  ARMS,
  CURRENCIES,
  CURRENT_PERIOD,
  EXPENSE_CATEGORIES,
  EXPENSE_STATUSES,
  TREASURY_ACCOUNT_TYPES,
} from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";
import type { CostCenterUtilization } from "@/lib/finance-calc";

interface CostCenterRow {
  id: string;
  code: string;
  name: string;
  nameAr: string;
  type: string;
  monthlyBudget: number;
  entity?: { code: string; name: string; nameAr: string } | null;
  metrics: CostCenterUtilization;
}

interface ExpenseRow {
  id: string;
  title: string;
  amount: number;
  amountUsd: number;
  currency: string;
  category: string;
  status: string;
  receiptRef: string | null;
  attachmentUrl: string | null;
  rejectionReason: string | null;
  createdAt: Date;
  costCenter: { id: string; code: string; name: string; nameAr: string };
  submitter: { name: string; nameAr: string };
}

interface SubscriptionRow {
  id: string;
  name: string;
  vendor: string;
  arm: string;
  monthlyCost: number;
  currency: string;
  billingCycle: string;
  renewalDate: Date;
  seats: number;
  active: boolean;
}

interface PayrollItemRow {
  id: string;
  arm: string;
  baseSalary: number;
  bonus: number;
  deductions: number;
  netPay: number;
  notes: string | null;
  user: { name: string; nameAr: string; title: string; titleAr: string };
}

interface PayrollRechargeRow {
  id: string;
  periodLabel: string;
  allocationPct: number;
  rechargedUsd: number;
  rechargedEgp: number;
  user: { name: string; nameAr: string };
  venture: { name: string; nameAr: string };
}

interface PayrollRunRow {
  id: string;
  periodLabel: string;
  status: string;
  fxUsdToEgp: number;
  totalBaseUsd: number;
  totalBonusUsd: number;
  totalDeductionsUsd: number;
  totalNetUsd: number;
  totalNetEgp: number;
  items: PayrollItemRow[];
  recharges: PayrollRechargeRow[];
}

interface InvoiceRow {
  id: string;
  invoiceNumber: string;
  clientName: string;
  title: string;
  arm: string;
  amount: number;
  taxPct: number;
  taxType: string;
  etaStatus: string;
  totalAmount: number;
  totalAmountUsd: number;
  currency: string;
  status: string;
  dueDate: Date;
  venture: { id: string; name: string; nameAr: string } | null;
}

interface TreasuryAccountRow {
  id: string;
  name: string;
  nameAr: string;
  accountType: string;
  currency: string;
  balance: number;
  balanceUsd: number;
  institution: string | null;
  active: boolean;
  legalEntity?: { code: string; name: string; nameAr: string } | null;
}

type FinanceTab = "expenses" | "treasury" | "payroll" | "invoices" | "fx_saas";

export function FinanceClient({
  lang,
  viewerRole,
  isPrivileged,
  canSeeBudgets,
  canIssueInvoice,
  allowedInvoiceArms,
  intercompanyInvoicing,
  canExport,
  fxRates,
  costCenters,
  selectableCostCenters,
  expenses,
  subscriptions,
  payrollRuns,
  invoices,
  ventures,
  treasuryAccounts,
  treasurySummary,
}: {
  lang: Lang;
  viewerRole: string;
  isPrivileged: boolean;
  canSeeBudgets: boolean;
  canIssueInvoice: boolean;
  allowedInvoiceArms: ("CORE" | "STUDIO")[];
  intercompanyInvoicing: boolean;
  canExport: boolean;
  fxRates: Record<string, number>;
  costCenters: CostCenterRow[];
  selectableCostCenters: {
    id: string;
    code: string;
    name: string;
    nameAr: string;
  }[];
  expenses: ExpenseRow[];
  subscriptions: SubscriptionRow[];
  payrollRuns: PayrollRunRow[];
  invoices: InvoiceRow[];
  ventures: { id: string; name: string; nameAr: string }[];
  treasuryAccounts: TreasuryAccountRow[];
  treasurySummary: {
    totalCashUsd: number;
    totalCashEgp: number;
    runwayMonths: number | null;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<FinanceTab>("expenses");
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [ccModalOpen, setCcModalOpen] = useState(false);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [treasuryModalOpen, setTreasuryModalOpen] = useState(false);
  const [editTreasuryTarget, setEditTreasuryTarget] =
    useState<TreasuryAccountRow | null>(null);
  const [editBudgetTarget, setEditBudgetTarget] =
    useState<CostCenterRow | null>(null);
  const [editPayrollItem, setEditPayrollItem] =
    useState<PayrollItemRow | null>(null);
  const [budgetInput, setBudgetInput] = useState<string>("");
  const [payrollPeriod, setPayrollPeriod] = useState<string>(CURRENT_PERIOD);
  const [attachmentUrl, setAttachmentUrl] = useState<string>("");
  const [formError, setFormError] = useState<string>("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [ccFilter, setCcFilter] = useState("ALL");

  const isAr = lang === "ar";
  const t = dict[lang];

  const activeSaasMonthly = subscriptions
    .filter((s) => s.active)
    .reduce((acc, s) => acc + s.monthlyCost, 0);

  const committedUsdTotal = expenses
    .filter((e) => e.status === "APPROVED" || e.status === "PAID")
    .reduce((s, e) => s + e.amountUsd, 0);
  const pendingUsdTotal = expenses
    .filter((e) => e.status === "PENDING")
    .reduce((s, e) => s + e.amountUsd, 0);
  const paidRevenueUsd = invoices
    .filter((i) => i.status === "PAID")
    .reduce((s, i) => s + i.totalAmountUsd, 0);
  const openReceivablesUsd = invoices
    .filter((i) => i.status === "SENT" || i.status === "OVERDUE")
    .reduce((s, i) => s + i.totalAmountUsd, 0);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
      if (ccFilter !== "ALL" && e.costCenter.id !== ccFilter) return false;
      if (q) {
        const hay =
          `${e.title} ${e.costCenter.code} ${e.submitter.name} ${e.submitter.nameAr} ${e.receiptRef ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, search, statusFilter, ccFilter]);

  const statusBadgeVariant = (status: string) => {
    if (status === "PAID") return "success";
    if (status === "APPROVED" || status === "SENT") return "primary";
    if (status === "REJECTED" || status === "OVERDUE") return "danger";
    return "warning";
  };

  function runSafe(fn: () => Promise<void>) {
    setFormError("");
    startTransition(async () => {
      try {
        await fn();
        router.refresh();
      } catch (err) {
        setFormError(err instanceof Error ? err.message : "Operation failed");
      }
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nafez Venture Finance"
        eyebrowTone="hq"
        title={
          isAr
            ? "المالية والرواتب والفوترة والعملات"
            : "Finance, Payroll, Billing & FX"
        }
        subtitle={
          isAr
            ? "تحويل تلقائي للعملات إلى الدولار (USD)، إدارة مراكز التكلفة، مسيرات الرواتب، وفواتير الإيرادات"
            : "Multi-currency normalization to USD, cost centers, monthly payroll runs & client invoicing"
        }
        actions={
          <>
            {isPrivileged ? (
              <ExportCsvButton
                href="/api/export/gl"
                label={isAr ? "تصدير قيود المحاسب (GL)" : "Export CPA GL (EGP/USD)"}
              />
            ) : null}
            {canExport ? (
              <ExportCsvButton
                href="/api/export/expenses"
                label={t.common.exportCsv}
              />
            ) : null}
            {canIssueInvoice ? (
              <Button
                variant="outline"
                onClick={() => {
                  setFormError("");
                  setInvoiceModalOpen(true);
                }}
              >
                <FileSpreadsheet className="h-4 w-4" />
                {isAr ? "إصدار فاتورة" : "New Invoice"}
              </Button>
            ) : null}
            <Button
              variant="accent"
              onClick={() => {
                setFormError("");
                setAttachmentUrl("");
                setExpenseModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {isAr ? "طلب صرف جديد" : "New Expense"}
            </Button>
          </>
        }
      />

      {/* Financial Summary KPI Strip (Normalized to USD) */}
      <KpiGrid
        columns={
          isPrivileged && canIssueInvoice
            ? 4
            : canIssueInvoice || isPrivileged
              ? 3
              : 2
        }
      >
        <StatCard
          borderless
          label={
            viewerRole === "TEAM_MEMBER"
              ? isAr
                ? "مصروفاتي المعتمدة (USD)"
                : "My Approved Claims (USD)"
              : isAr
                ? "المصروفات المعتمدة (مقومة بالـ USD)"
                : "Committed Direct Spend (USD)"
          }
          value={formatCurrency(committedUsdTotal, "USD", lang)}
          meta={`${expenses.filter((e) => e.status === "APPROVED" || e.status === "PAID").length} ${isAr ? "معاملة" : "items"}`}
          icon={<Wallet className="h-3.5 w-3.5" />}
          tone="indigo"
        />
        <StatCard
          borderless
          label={
            viewerRole === "TEAM_MEMBER"
              ? isAr
                ? "طلباتي المعلقة (USD)"
                : "My Pending Claims (USD)"
              : isAr
                ? "طلبات بانتظار الاعتماد (USD)"
                : "Pending Exposure (USD)"
          }
          value={formatCurrency(pendingUsdTotal, "USD", lang)}
          meta={`${expenses.filter((e) => e.status === "PENDING").length} ${isAr ? "قيد المراجعة" : "awaiting review"}`}
          icon={<Clock className="h-3.5 w-3.5" />}
          tone="amber"
        />
        {canIssueInvoice ? (
          <StatCard
            borderless
            label={isAr ? "الإيرادات المحصلة (USD)" : "Collected Revenue (USD)"}
            value={formatCurrency(paidRevenueUsd, "USD", lang)}
            meta={`${isAr ? "مستحقات قيد التحصيل:" : "Receivables:"} ${formatCurrency(openReceivablesUsd, "USD", lang)}`}
            icon={<Banknote className="h-3.5 w-3.5" />}
            tone="emerald"
            valueClassName="text-emerald-700 dark:text-emerald-400"
          />
        ) : null}
        {isPrivileged ? (
          <StatCard
            borderless
            label={isAr ? "اشتراكات SaaS النشطة" : "Active SaaS / mo"}
            value={formatCurrency(activeSaasMonthly, "USD", lang)}
            meta={`${subscriptions.filter((s) => s.active).length} ${isAr ? "أدوات نشطة" : "active tools"}`}
            icon={<CreditCard className="h-3.5 w-3.5" />}
            tone="slate"
          />
        ) : null}
      </KpiGrid>

      {/* Enterprise Underline Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {[
          {
            id: "expenses" as const,
            label: isAr ? "مراكز التكلفة والمصروفات" : "Cost Centers & Spend",
            count: expenses.length,
            visible: true,
          },
          {
            id: "treasury" as const,
            label: isAr ? "الخزينة والسيولة (Runway)" : "Treasury & Liquidity",
            count: treasuryAccounts.length,
            visible: isPrivileged,
          },
          {
            id: "payroll" as const,
            label: isAr ? "مسيرات الرواتب الشهرية" : "Monthly Payroll Runs",
            count: payrollRuns.length,
            visible: isPrivileged,
          },
          {
            id: "invoices" as const,
            label: isAr ? "الإيرادات والفواتير" : "Revenue & Invoicing",
            count: invoices.length,
            visible: canIssueInvoice,
          },
          {
            id: "fx_saas" as const,
            label: isAr ? "أسعار الصرف والاشتراكات" : "FX Rates & SaaS",
            count: subscriptions.length,
            visible: isPrivileged,
          },
        ]
          .filter((tb) => tb.visible)
          .map((tb) => {
            const isSelected = activeTab === tb.id;
            return (
              <button
                key={tb.id}
                type="button"
                onClick={() => setActiveTab(tb.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-bold transition-none cursor-pointer ${
                  isSelected
                    ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <span>{tb.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isSelected
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {tb.count}
                </span>
              </button>
            );
          })}
      </div>

      {/* TAB: HQ TREASURY & CASH RUNWAY */}
      {activeTab === "treasury" && isPrivileged ? (
        <div className="space-y-6">
          <KpiGrid columns={3}>
            <StatCard
              borderless
              label={isAr ? "إجمالي السيولة المتاحة (USD)" : "Total Treasury Cash (USD)"}
              value={formatCurrency(treasurySummary.totalCashUsd, "USD", lang)}
              meta={formatCurrency(treasurySummary.totalCashEgp, "EGP", lang)}
              icon={<Banknote className="h-3.5 w-3.5" />}
              tone="emerald"
              valueClassName="text-emerald-700 dark:text-emerald-400"
            />
            <StatCard
              borderless
              label={isAr ? "عمر السيولة التشغيلي (Runway)" : "HQ Operating Runway"}
              value={
                treasurySummary.runwayMonths !== null
                  ? `${treasurySummary.runwayMonths} ${t.common.months}`
                  : "—"
              }
              meta={
                isAr
                  ? "محسوب مقابل صافي حرق الرواتب والمصاريف"
                  : "Based on payroll + SaaS + direct burn net of revenue"
              }
              icon={<Clock className="h-3.5 w-3.5" />}
              tone="indigo"
            />
            <StatCard
              borderless
              label={isAr ? "الحسابات النقدية والبنكية" : "Active Cash Accounts"}
              value={treasuryAccounts.filter((a) => a.active).length}
              meta="Nafez HQ LLC (EGP / USD)"
              icon={<Building2 className="h-3.5 w-3.5" />}
              tone="slate"
            />
          </KpiGrid>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>
                    {isAr
                      ? "الحسابات البنكية وخزينة Nafez HQ"
                      : "Nafez HQ Bank & Treasury Accounts"}
                  </CardTitle>
                  <CardDescription>
                    {isAr
                      ? "أرصدة التشغيل الفعلية بالجنيه والدولار لتتبع سيولة بناء الشركات"
                      : "Operating EGP & reserve USD liquidity driving Venture Studio runway"}
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => {
                    setFormError("");
                    setEditTreasuryTarget(null);
                    setTreasuryModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "إضافة حساب خزينة" : "Add Account"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {treasuryAccounts.map((acc) => (
                <div
                  key={acc.id}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-slate-400">
                        {t.treasuryTypes[acc.accountType as keyof typeof t.treasuryTypes] ?? acc.accountType}
                        {acc.legalEntity ? ` • ${acc.legalEntity.code}` : ""}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {isAr ? acc.nameAr : acc.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFormError("");
                        setEditTreasuryTarget(acc);
                      }}
                      title={isAr ? "تحديث الرصيد" : "Update balance"}
                      className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="text-lg font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatCurrency(acc.balance, acc.currency, lang)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{acc.institution ?? "Nafez HQ"}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      ≈ {formatCurrency(acc.balanceUsd, "USD", lang)}
                    </span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* TAB 1: COST CENTERS & EXPENSE LEDGER */}
      {activeTab === "expenses" ? (
        <div className="space-y-6">
          {canSeeBudgets && costCenters.length > 0 ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  {isAr
                    ? "مراكز التكلفة المصرح بها (مقومة بالدولار USD)"
                    : "Authorized Cost Centers (USD Normalized)"}
                </h2>
                {isPrivileged ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFormError("");
                      setCcModalOpen(true);
                    }}
                  >
                    <Building2 className="h-3.5 w-3.5" />
                    {isAr ? "مركز تكلفة" : "New Cost Center"}
                  </Button>
                ) : null}
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {costCenters.map((cc) => {
                  const pct = Math.min(100, cc.metrics.utilizationPct);
                  return (
                    <Card key={cc.id}>
                      <CardContent className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono font-semibold text-slate-400">
                              {cc.code}
                              {cc.entity ? ` • ${cc.entity.code}` : ""}
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {isAr ? cc.nameAr : cc.name}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge
                              variant={cc.type === "VENTURE" ? "studio" : "primary"}
                            >
                              {cc.type}
                            </Badge>
                            {isPrivileged ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormError("");
                                  setEditBudgetTarget(cc);
                                  setBudgetInput(String(cc.monthlyBudget));
                                }}
                                title={isAr ? "تعديل الميزانية" : "Edit budget"}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                          </div>
                        </div>

                        <div
                          className={`grid gap-2 text-xs ${
                            isPrivileged ? "grid-cols-3" : "grid-cols-2"
                          }`}
                        >
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2 min-w-0">
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {isAr ? "مباشر" : "Direct"}
                            </div>
                            <div
                              dir="ltr"
                              className="font-bold text-slate-900 dark:text-slate-100 tabular-nums text-xs whitespace-nowrap"
                            >
                              {formatCurrency(
                                cc.metrics.directSpend,
                                "USD",
                                lang
                              )}
                            </div>
                          </div>
                          {isPrivileged ? (
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2 min-w-0">
                              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {isAr ? "تكلفة الفريق" : "Squad"}
                              </div>
                              <div
                                dir="ltr"
                                className="font-bold text-slate-900 dark:text-slate-100 tabular-nums text-xs whitespace-nowrap"
                              >
                                {formatCurrency(
                                  cc.metrics.allocatedTeamCost,
                                  "USD",
                                  lang
                                )}
                              </div>
                            </div>
                          ) : null}
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2 min-w-0">
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {isAr ? "الميزانية" : "Budget"}
                            </div>
                            <div
                              dir="ltr"
                              className="font-bold text-slate-900 dark:text-slate-100 tabular-nums text-xs whitespace-nowrap"
                            >
                              {formatCurrency(cc.monthlyBudget, "USD", lang)}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="text-slate-500 dark:text-slate-400">
                              {cc.metrics.pendingSpend > 0
                                ? `${isAr ? "معلق:" : "Pending:"} ${formatCurrency(cc.metrics.pendingSpend, "USD", lang)}`
                                : isAr
                                  ? "نسبة الاستهلاك"
                                  : "Utilization"}
                            </span>
                            <span
                              className={
                                cc.metrics.isOverBudget
                                  ? "font-bold text-rose-600 dark:text-rose-400 tabular-nums"
                                  : "font-semibold text-slate-700 dark:text-slate-300 tabular-nums"
                              }
                            >
                              {cc.metrics.utilizationPct}%
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                            <div
                              className={
                                cc.metrics.isOverBudget
                                  ? "h-full rounded-full bg-rose-500"
                                  : pct > 75
                                    ? "h-full rounded-full bg-amber-500"
                                    : "h-full rounded-full bg-indigo-600"
                              }
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle>
                    {viewerRole === "TEAM_MEMBER"
                      ? isAr
                        ? "طلبات الصرف الخاصة بي"
                        : "My Expense Claims"
                      : isAr
                        ? "سجل المصروفات وطلبات الصرف"
                        : "Expense Ledger"}
                  </CardTitle>
                  <CardDescription>
                    {viewerRole === "TEAM_MEMBER"
                      ? isAr
                        ? "تعرض طلباتك الشخصية فقط مع المبلغ وما يعادله بالدولار ومرفق الفاتورة"
                        : "Showing your personal expense claims, USD equivalents & uploaded receipts"
                      : isAr
                        ? "عرض المبلغ بالعملة الأصلية وما يعادله بالدولار مع مرفق الفاتورة"
                        : "Native currency amounts + USD normalized value & uploaded receipts"}
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-52 sm:flex-initial">
                    <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t.common.search}
                      className="ps-8 h-9 text-xs"
                    />
                  </div>
                  <Select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-9 w-36 py-1 text-xs"
                  >
                    <option value="ALL">
                      {t.common.all} ({isAr ? "الحالات" : "Status"})
                    </option>
                    {EXPENSE_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t.expenseStatuses[s]}
                      </option>
                    ))}
                  </Select>
                  {isPrivileged ? (
                    <Select
                      value={ccFilter}
                      onChange={(e) => setCcFilter(e.target.value)}
                      className="h-9 w-40 py-1 text-xs"
                    >
                      <option value="ALL">
                        {t.common.all} ({isAr ? "المراكز" : "Centers"})
                      </option>
                      {costCenters.map((cc) => (
                        <option key={cc.id} value={cc.id}>
                          {cc.code}
                        </option>
                      ))}
                    </Select>
                  ) : null}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {filteredExpenses.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  {t.common.noData}
                </p>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                          <th className="px-3 py-2.5 text-start font-bold">
                            {isAr ? "البند" : "Title"}
                          </th>
                          <th className="px-3 py-2.5 text-start font-bold">
                            {isAr ? "مركز التكلفة" : "Cost Center"}
                          </th>
                          <th className="px-3 py-2.5 text-start font-bold">
                            {isAr ? "مقدم الطلب" : "Submitter"}
                          </th>
                          <th className="px-3 py-2.5 text-end font-bold">
                            {isAr ? "المبلغ" : "Amount"}
                          </th>
                          <th className="px-3 py-2.5 text-start font-bold">
                            {isAr ? "المرفق" : "Receipt"}
                          </th>
                          <th className="px-3 py-2.5 text-start font-bold">
                            {isAr ? "الحالة" : "Status"}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredExpenses.map((exp) => (
                          <tr
                            key={exp.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-3 py-2.5">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {exp.title}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatDate(exp.createdAt, lang)} •{" "}
                                {exp.category}
                              </div>
                              {exp.rejectionReason ? (
                                <div className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                                  {exp.rejectionReason}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-3 py-2.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                              {exp.costCenter.code}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                              {isAr ? exp.submitter.nameAr : exp.submitter.name}
                            </td>
                            <td className="px-3 py-2.5 text-end tabular-nums">
                              <div className="font-bold text-slate-900 dark:text-slate-100">
                                {formatCurrency(exp.amount, exp.currency, lang)}
                              </div>
                              {exp.currency !== "USD" ? (
                                <div className="text-[11px] text-slate-400">
                                  ≈ {formatCurrency(exp.amountUsd, "USD", lang)}
                                </div>
                              ) : null}
                            </td>
                            <td className="px-3 py-2.5 text-xs">
                              {exp.attachmentUrl ? (
                                <a
                                  href={exp.attachmentUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {isAr ? "ملف" : "File"}
                                </a>
                              ) : exp.receiptRef ? (
                                <span className="font-mono text-slate-400">
                                  #{exp.receiptRef}
                                </span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge
                                dot
                                variant={statusBadgeVariant(exp.status)}
                              >
                                {
                                  t.expenseStatuses[
                                    exp.status as keyof typeof t.expenseStatuses
                                  ]
                                }
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                          <td colSpan={3} className="px-3 py-2.5">
                            {isAr ? "الإجمالي المصفى" : "Filtered Ledger Total"}{" "}
                            <span className="text-slate-400 font-normal tabular-nums">
                              ({filteredExpenses.length}{" "}
                              {isAr ? "بنود" : "entries"})
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-end tabular-nums">
                            {formatCurrency(
                              filteredExpenses.reduce(
                                (s, e) => s + e.amountUsd,
                                0
                              ),
                              "USD",
                              lang
                            )}
                          </td>
                          <td colSpan={2} className="px-3 py-2.5 text-slate-400">
                            USD Eqv.
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  <div className="space-y-3 md:hidden">
                    {filteredExpenses.map((exp) => (
                      <div
                        key={exp.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/50 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {exp.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {exp.costCenter.code} •{" "}
                              {isAr ? exp.submitter.nameAr : exp.submitter.name}
                            </div>
                          </div>
                          <div className="text-end shrink-0">
                            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatCurrency(exp.amount, exp.currency, lang)}
                            </div>
                            {exp.currency !== "USD" ? (
                              <div className="text-[10px] text-slate-400 tabular-nums">
                                ≈ {formatCurrency(exp.amountUsd, "USD", lang)}
                              </div>
                            ) : null}
                            <Badge
                              variant={statusBadgeVariant(exp.status)}
                              className="mt-1"
                            >
                              {
                                t.expenseStatuses[
                                  exp.status as keyof typeof t.expenseStatuses
                                ]
                              }
                            </Badge>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* TAB 2: MONTHLY PAYROLL RUNS */}
      {activeTab === "payroll" && isPrivileged ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>
                    {isAr
                      ? "تشغيل مسيرات الرواتب الشهرية"
                      : "Monthly Payroll Generator"}
                  </CardTitle>
                  <CardDescription>
                    {isAr
                      ? "توليد كشف رواتب تلقائي من دليل الفريق مع تعديل المكافآت والخصومات"
                      : "Generate monthly payroll runs from active team costs with bonuses & deductions"}
                  </CardDescription>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runSafe(() => generatePayrollRunAction(payrollPeriod));
                  }}
                  className="flex items-center gap-2"
                >
                  <Input
                    value={payrollPeriod}
                    onChange={(e) => setPayrollPeriod(e.target.value)}
                    placeholder="2026-12"
                    className="h-9 w-28 text-xs font-mono"
                    required
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="accent"
                    disabled={isPending}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? "توليد مسير" : "Generate Run"}
                  </Button>
                </form>
              </div>
              {formError ? (
                <div className="mt-2">
                  <ActionAlert type="error" message={formError} />
                </div>
              ) : null}
            </CardHeader>
          </Card>

          {payrollRuns.map((run) => (
            <Card key={run.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <CardTitle className="font-mono">{run.periodLabel}</CardTitle>
                    <Badge
                      variant={
                        run.status === "PAID"
                          ? "success"
                          : run.status === "APPROVED"
                            ? "primary"
                            : "warning"
                      }
                    >
                      {
                        t.payrollStatuses[
                          run.status as keyof typeof t.payrollStatuses
                        ]
                      }
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      {isAr ? "الصافي:" : "Net:"}{" "}
                      <strong className="text-sm text-slate-900 dark:text-slate-100">
                        {formatCurrency(run.totalNetUsd, "USD", lang)}
                      </strong>{" "}
                      <span className="text-slate-500">
                        (
                        {formatCurrency(
                          run.totalNetEgp > 0
                            ? run.totalNetEgp
                            : run.totalNetUsd * run.fxUsdToEgp,
                          "EGP",
                          lang
                        )}
                        )
                      </span>{" "}
                      •{" "}
                      {isAr ? "أساسي:" : "Base:"}{" "}
                      {formatCurrency(run.totalBaseUsd, "USD", lang)}
                    </div>
                    {run.status === "DRAFT" ? (
                      <Button
                        size="sm"
                        variant="success"
                        disabled={isPending}
                        onClick={() =>
                          runSafe(() =>
                            reviewPayrollRunAction({
                              runId: run.id,
                              status: "APPROVED",
                            })
                          )
                        }
                      >
                        <Check className="h-3.5 w-3.5" />
                        {isAr ? "اعتماد المسير" : "Approve Run"}
                      </Button>
                    ) : run.status === "APPROVED" ? (
                      <Button
                        size="sm"
                        variant="accent"
                        disabled={isPending}
                        onClick={() =>
                          runSafe(() =>
                            reviewPayrollRunAction({
                              runId: run.id,
                              status: "PAID",
                            })
                          )
                        }
                      >
                        <CreditCard className="h-3.5 w-3.5" />
                        {t.common.markPaid}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-3 py-2 text-start font-bold">
                        {isAr ? "العضو" : "Employee"}
                      </th>
                      <th className="px-3 py-2 text-start font-bold">
                        {isAr ? "الذراع" : "Arm"}
                      </th>
                      <th className="px-3 py-2 text-end font-bold">
                        {isAr ? "الأساسي" : "Base"}
                      </th>
                      <th className="px-3 py-2 text-end font-bold">
                        {isAr ? "مكافأة" : "Bonus"}
                      </th>
                      <th className="px-3 py-2 text-end font-bold">
                        {isAr ? "خصومات" : "Deductions"}
                      </th>
                      <th className="px-3 py-2 text-end font-bold">
                        {isAr ? "الصافي" : "Net Pay"}
                      </th>
                      {run.status === "DRAFT" ? (
                        <th className="px-3 py-2 text-end font-bold">
                          {t.common.edit}
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {run.items.map((item) => (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {isAr ? item.user.nameAr : item.user.name}
                          </div>
                          {item.notes ? (
                            <div className="text-[11px] text-slate-400">
                              {item.notes}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="outline">{item.arm}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-end tabular-nums">
                          {formatCurrency(item.baseSalary, "USD", lang)}
                        </td>
                        <td className="px-3 py-2.5 text-end text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{formatCurrency(item.bonus, "USD", lang)}
                        </td>
                        <td className="px-3 py-2.5 text-end text-rose-600 dark:text-rose-400 tabular-nums">
                          -{formatCurrency(item.deductions, "USD", lang)}
                        </td>
                        <td className="px-3 py-2.5 text-end font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(item.netPay, "USD", lang)}
                        </td>
                        {run.status === "DRAFT" ? (
                          <td className="px-3 py-2.5 text-end">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setEditPayrollItem(item)}
                            >
                              <Edit3 className="h-3 w-3" />
                            </Button>
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                      <td colSpan={2} className="px-3 py-2.5">
                        {isAr ? "إجمالي المسير" : "Run Total"} ({run.items.length})
                      </td>
                      <td className="px-3 py-2.5 text-end tabular-nums">
                        {formatCurrency(run.totalBaseUsd, "USD", lang)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-emerald-700 dark:text-emerald-400 tabular-nums">
                        +{formatCurrency(run.totalBonusUsd, "USD", lang)}
                      </td>
                      <td className="px-3 py-2.5 text-end text-rose-600 dark:text-rose-400 tabular-nums">
                        -{formatCurrency(run.totalDeductionsUsd, "USD", lang)}
                      </td>
                      <td className="px-3 py-2.5 text-end tabular-nums">
                        {formatCurrency(run.totalNetUsd, "USD", lang)}
                      </td>
                      {run.status === "DRAFT" ? <td /> : null}
                    </tr>
                  </tfoot>
                </table>

                {run.recharges.length > 0 ? (
                  <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <span>
                        {isAr
                          ? "إعادة تحميل التكلفة الفعلية على مشاريع Nafez Studio (بدون هامش ربح)"
                          : "Actual-Cost Venture Payroll Recharges (Zero Markup)"}
                      </span>
                      <span className="tabular-nums text-indigo-700 dark:text-indigo-400">
                        {formatCurrency(
                          run.recharges.reduce((s, r) => s + r.rechargedEgp, 0),
                          "EGP",
                          lang
                        )}{" "}
                        (
                        {formatCurrency(
                          run.recharges.reduce((s, r) => s + r.rechargedUsd, 0),
                          "USD",
                          lang
                        )}
                        )
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {run.recharges.map((rec) => (
                        <div
                          key={rec.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs dark:border-slate-700/70 dark:bg-slate-900"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {isAr ? rec.venture.nameAr : rec.venture.name}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {isAr ? rec.user.nameAr : rec.user.name} (
                              {rec.allocationPct}%)
                            </div>
                          </div>
                          <div className="text-end font-bold tabular-nums shrink-0">
                            <div>{formatCurrency(rec.rechargedEgp, "EGP", lang)}</div>
                            <div className="text-[10px] text-slate-400">
                              {formatCurrency(rec.rechargedUsd, "USD", lang)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {/* TAB 3: REVENUE & INVOICING */}
      {activeTab === "invoices" && canIssueInvoice ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>
                  {isAr
                    ? "فواتير الإيرادات ورسوم الإدارة (AR)"
                    : "Revenue & Management Fee Invoices"}
                </CardTitle>
              </div>
              <Button
                size="sm"
                variant="success"
                onClick={() => {
                  setFormError("");
                  setInvoiceModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? "فاتورة جديدة" : "Issue Invoice"}
              </Button>
            </div>
            <CardDescription>
              {intercompanyInvoicing
                ? isAr
                  ? "فواتير خدمات Nafez Studio والفوترة البينية"
                  : "Studio service retainers & intercompany invoices"
                : isAr
                  ? "الفواتير التجارية الخارجية مع ضريبة القيمة المضافة في مصر (ETA / تصدير GL للمحاسب)"
                  : "External commercial invoices with Egypt VAT tracking & CPA GL / ETA export readiness"}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-3 py-2.5 text-start font-bold">#</th>
                  <th className="px-3 py-2.5 text-start font-bold">
                    {isAr ? "العميل / البند" : "Client & Description"}
                  </th>
                  <th className="px-3 py-2.5 text-start font-bold">
                    {isAr ? "الذراع" : "Arm"}
                  </th>
                  <th className="px-3 py-2.5 text-start font-bold">
                    {isAr ? "الضريبة / ETA" : "Tax / ETA"}
                  </th>
                  <th className="px-3 py-2.5 text-end font-bold">
                    {isAr ? "الإجمالي (شامل الضريبة)" : "Total (incl. Tax)"}
                  </th>
                  <th className="px-3 py-2.5 text-start font-bold">
                    {isAr ? "الاستحقاق" : "Due Date"}
                  </th>
                  <th className="px-3 py-2.5 text-start font-bold">
                    {isAr ? "الحالة" : "Status"}
                  </th>
                  {isPrivileged ? (
                    <th className="px-3 py-2.5 text-end font-bold">
                      {isAr ? "إجراء" : "Action"}
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3 py-2.5 font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {inv.clientName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {inv.title}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge
                        variant={
                          inv.arm === "STUDIO"
                            ? "studio"
                            : inv.arm === "CAPITAL"
                              ? "capital"
                              : "primary"
                        }
                      >
                        {t.arms[inv.arm as keyof typeof t.arms]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      <div className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                        {inv.taxType}
                      </div>
                      <div className="text-slate-400">{inv.etaStatus}</div>
                    </td>
                    <td className="px-3 py-2.5 text-end tabular-nums">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(inv.totalAmount, inv.currency, lang)}
                      </div>
                      {inv.currency !== "USD" ? (
                        <div className="text-[11px] text-slate-400">
                          ≈ {formatCurrency(inv.totalAmountUsd, "USD", lang)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(inv.dueDate, lang)}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge dot variant={statusBadgeVariant(inv.status)}>
                        {
                          t.invoiceStatuses[
                            inv.status as keyof typeof t.invoiceStatuses
                          ]
                        }
                      </Badge>
                    </td>
                    {isPrivileged ? (
                      <td className="px-3 py-2.5 text-end">
                        {inv.status !== "PAID" ? (
                          <Button
                            size="sm"
                            variant="success"
                            disabled={isPending}
                            onClick={() =>
                              runSafe(() =>
                                updateInvoiceStatusAction({
                                  invoiceId: inv.id,
                                  status: "PAID",
                                })
                              )
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                            {isAr ? "تأكيد التحصيل" : "Mark Paid"}
                          </Button>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                  <td colSpan={4} className="px-3 py-2.5">
                    {isAr ? "إجمالي الفواتير (USD)" : "Total Billed (USD Eqv.)"}{" "}
                    ({invoices.length})
                  </td>
                  <td className="px-3 py-2.5 text-end text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {formatCurrency(
                      invoices.reduce((s, i) => s + i.totalAmountUsd, 0),
                      "USD",
                      lang
                    )}
                  </td>
                  <td colSpan={isPrivileged ? 3 : 2} />
                </tr>
              </tfoot>
            </table>
          </CardContent>
        </Card>
      ) : null}

      {/* TAB 4: FX RATES & SAAS */}
      {activeTab === "fx_saas" && isPrivileged ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Globe2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <CardTitle>
                  {isAr
                    ? "أسعار صرف العملات مقابل الدولار (USD Base)"
                    : "Multi-Currency FX Rates (to USD)"}
                </CardTitle>
              </div>
              <CardDescription>
                {isAr
                  ? "تُستخدم هذه الأسعار لتوحيد كل المصروفات والفواتير إلى الدولار تلقائياً"
                  : "Used to normalize EGP, SAR, AED & EUR expenses and invoices into USD"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {CURRENCIES.filter((c) => c !== "USD").map((cur) => (
                <form
                  key={cur}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    runSafe(() =>
                      updateExchangeRateAction({
                        currency: cur,
                        rateToUsd: Number(fd.get("rateToUsd")),
                      })
                    );
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                    <span>1 {cur} = USD</span>
                    <span className="font-mono text-indigo-700 dark:text-indigo-400">
                      ≈ {(1 / (fxRates[cur] || 1)).toFixed(2)} {cur}/$
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      name="rateToUsd"
                      type="number"
                      step="0.0001"
                      defaultValue={fxRates[cur] ?? 1}
                      className="h-8 text-xs font-mono"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                    >
                      {t.common.save}
                    </Button>
                  </div>
                </form>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>
                    {isAr
                      ? "الاشتراكات والأدوات المتكررة (SaaS)"
                      : "Recurring SaaS & Subscriptions"}
                  </CardTitle>
                  <CardDescription>
                    {isAr
                      ? "إجمالي الاشتراكات النشطة شهرياً:"
                      : "Active monthly run-rate:"}{" "}
                    <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(activeSaasMonthly, "USD", lang)}
                    </strong>
                  </CardDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setSubModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "إضافة اشتراك" : "Add SaaS"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="px-3 py-2 text-start font-bold">
                      {isAr ? "الأداة" : "Tool"}
                    </th>
                    <th className="px-3 py-2 text-start font-bold">
                      {isAr ? "الذراع" : "Arm"}
                    </th>
                    <th className="px-3 py-2 text-end font-bold">
                      {isAr ? "المقاعد" : "Seats"}
                    </th>
                    <th className="px-3 py-2 text-end font-bold">
                      {isAr ? "التكلفة/شهر" : "Monthly"}
                    </th>
                    <th className="px-3 py-2 text-start font-bold">
                      {isAr ? "التجديد" : "Renewal"}
                    </th>
                    <th className="px-3 py-2 text-end font-bold">
                      {isAr ? "الحالة" : "Active"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {subscriptions.map((sub) => (
                    <tr
                      key={sub.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {sub.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {sub.vendor}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline">
                          {t.arms[sub.arm as keyof typeof t.arms]}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-end text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                        {sub.seats}
                      </td>
                      <td className="px-3 py-2.5 text-end font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(sub.monthlyCost, sub.currency, lang)}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(sub.renewalDate, lang)}
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        <Button
                          size="sm"
                          variant={sub.active ? "outline" : "ghost"}
                          disabled={isPending}
                          onClick={() =>
                            runSafe(() => toggleSubscriptionAction(sub.id))
                          }
                        >
                          <RefreshCw className="h-3 w-3" />
                          {sub.active
                            ? isAr
                              ? "نشط"
                              : "Active"
                            : isAr
                              ? "متوقف"
                              : "Paused"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* New Expense Modal (with Real File Upload!) */}
      <Modal
        open={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={isAr ? "تقديم طلب صرف جديد" : "Submit Expense Request"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createExpenseAction(fd);
              setExpenseModalOpen(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div>
            <Label htmlFor="exp-title">
              {isAr ? "عنوان المصروف" : "Expense Title"}
            </Label>
            <Input
              id="exp-title"
              name="title"
              required
              placeholder={
                isAr ? "مثال: اشتراك خوادم AWS" : "e.g. AWS Staging Servers"
              }
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="exp-amount">{isAr ? "المبلغ" : "Amount"}</Label>
              <Input
                id="exp-amount"
                name="amount"
                type="number"
                step="0.01"
                required
                placeholder="500"
              />
            </div>
            <div>
              <Label htmlFor="exp-currency">
                {isAr ? "العملة" : "Currency"}
              </Label>
              <Select id="exp-currency" name="currency" defaultValue="USD">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="exp-category">
                {isAr ? "الفئة" : "Category"}
              </Label>
              <Select id="exp-category" name="category" defaultValue="SOFTWARE">
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="exp-cc">
                {isAr ? "مركز التكلفة" : "Cost Center"}
              </Label>
              <Select id="exp-cc" name="costCenterId" required>
                {selectableCostCenters.map((cc) => (
                  <option key={cc.id} value={cc.id}>
                    {cc.code} — {isAr ? cc.nameAr : cc.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <FileUploadInput
            label={isAr ? "إرفاق صورة أو PDF للفاتورة" : "Upload Invoice / Receipt"}
            onUploaded={({ url }) => setAttachmentUrl(url)}
          />
          <input type="hidden" name="attachmentUrl" value={attachmentUrl} />

          <div>
            <Label htmlFor="exp-receipt">
              {isAr ? "رقم مرجع الفاتورة (اختياري)" : "Invoice Ref (Optional)"}
            </Label>
            <Input
              id="exp-receipt"
              name="receiptRef"
              placeholder="INV-2026-099"
            />
          </div>
          <div>
            <Label htmlFor="exp-desc">
              {isAr ? "تفاصيل إضافية" : "Description"}
            </Label>
            <Textarea id="exp-desc" name="description" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExpenseModalOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Revenue Invoice Modal */}
      <Modal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        title={isAr ? "إصدار فاتورة إيراد جديدة" : "Issue Revenue Invoice"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createInvoiceAction(fd);
              setInvoiceModalOpen(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div>
            <Label>{isAr ? "اسم العميل / الجهة" : "Client Name"}</Label>
            <Input name="clientName" required placeholder="Mizan Supply Inc." />
          </div>
          <div>
            <Label>{isAr ? "بيان الفاتورة" : "Invoice Title"}</Label>
            <Input
              name="title"
              required
              placeholder="Studio Shared Engineering Retainer"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الذراع" : "Arm"}</Label>
              <Select name="arm" defaultValue={allowedInvoiceArms[0] ?? "STUDIO"}>
                {allowedInvoiceArms.map((armKey) => (
                  <option key={armKey} value={armKey}>
                    {armKey === "CORE" ? "Nafez HQ" : "Nafez Studio"}
                  </option>
                ))}
              </Select>
            </div>
            {intercompanyInvoicing ? (
              <div>
                <Label>{isAr ? "مشروع مرتبط (اختياري)" : "Venture (Optional)"}</Label>
                <Select name="ventureId" defaultValue="">
                  <option value="">—</option>
                  {ventures.map((v) => (
                    <option key={v.id} value={v.id}>
                      {isAr ? v.nameAr : v.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div>
                <Label>{isAr ? "المعاملة الضريبية (مصر)" : "Tax Profile (Egypt)"}</Label>
                <Select name="taxType" defaultValue="EG_VAT_14">
                  <option value="EG_VAT_14">EG_VAT_14 (14% VAT)</option>
                  <option value="EG_VAT_0">EG_VAT_0 (0% Zero-Rated)</option>
                  <option value="EG_EXEMPT">EG_EXEMPT (Exempt)</option>
                </Select>
              </div>
            )}
          </div>
          {!intercompanyInvoicing ? (
            <ActionAlert
              type="info"
              message={
                isAr
                  ? "سياسة المرحلة 1 (حصص فقط): الفواتير البينية للشركات الناشئة معطلة؛ الفاتورة للعملاء الخارجيين فقط وتُصدر قيودها ضمن CPA GL Export."
                  : "Phase 1 Equity-Only Mode: Intercompany startup billing is disabled. External billing only; GL entries export cleanly for CPA & ETA review."
              }
            />
          ) : null}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "المبلغ" : "Subtotal"}</Label>
              <Input name="amount" type="number" step="0.01" required />
            </div>
            <div>
              <Label>{isAr ? "الضريبة %" : "Tax / VAT %"}</Label>
              <Input name="taxPct" type="number" step="0.5" defaultValue={14} />
            </div>
            <div>
              <Label>{isAr ? "العملة" : "Currency"}</Label>
              <Select name="currency" defaultValue="EGP">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>{isAr ? "تاريخ الاستحقاق" : "Due Date"}</Label>
            <Input
              name="dueDate"
              type="date"
              required
              defaultValue="2027-01-15"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setInvoiceModalOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="success" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Payroll Item Modal */}
      <Modal
        open={Boolean(editPayrollItem)}
        onClose={() => setEditPayrollItem(null)}
        title={
          editPayrollItem
            ? `${isAr ? "تعديل راتب:" : "Adjust Payroll:"} ${isAr ? editPayrollItem.user.nameAr : editPayrollItem.user.name}`
            : ""
        }
      >
        {editPayrollItem ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              runSafe(async () => {
                await updatePayrollItemAction({
                  itemId: editPayrollItem.id,
                  bonus: Number(fd.get("bonus") || 0),
                  deductions: Number(fd.get("deductions") || 0),
                  notes: String(fd.get("notes") || ""),
                });
                setEditPayrollItem(null);
              });
            }}
            className="space-y-3.5"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{isAr ? "المكافآت (USD)" : "Bonus (USD)"}</Label>
                <Input
                  name="bonus"
                  type="number"
                  step="0.01"
                  defaultValue={editPayrollItem.bonus}
                />
              </div>
              <div>
                <Label>{isAr ? "الخصومات (USD)" : "Deductions (USD)"}</Label>
                <Input
                  name="deductions"
                  type="number"
                  step="0.01"
                  defaultValue={editPayrollItem.deductions}
                />
              </div>
            </div>
            <div>
              <Label>{isAr ? "ملاحظات" : "Notes"}</Label>
              <Input name="notes" defaultValue={editPayrollItem.notes ?? ""} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditPayrollItem(null)}
              >
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="accent" disabled={isPending}>
                {t.common.save}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* New Subscription Modal */}
      <Modal
        open={subModalOpen}
        onClose={() => setSubModalOpen(false)}
        title={isAr ? "إضافة اشتراك متكرر" : "Add Recurring SaaS Subscription"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createSubscriptionAction(fd);
              setSubModalOpen(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الاسم" : "Tool Name"}</Label>
              <Input name="name" required placeholder="Vercel Pro" />
            </div>
            <div>
              <Label>{isAr ? "المزود" : "Vendor"}</Label>
              <Input name="vendor" required placeholder="Vercel" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "الذراع" : "Arm"}</Label>
              <Select name="arm" defaultValue="STUDIO">
                {ARMS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "التكلفة/شهر" : "Monthly USD"}</Label>
              <Input
                name="monthlyCost"
                type="number"
                required
                placeholder="120"
              />
            </div>
            <div>
              <Label>{isAr ? "المقاعد" : "Seats"}</Label>
              <Input name="seats" type="number" defaultValue={5} />
            </div>
          </div>
          <div>
            <Label>{isAr ? "تاريخ التجديد" : "Renewal Date"}</Label>
            <Input
              name="renewalDate"
              type="date"
              required
              defaultValue="2027-01-15"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSubModalOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Cost Center Modal */}
      <Modal
        open={ccModalOpen}
        onClose={() => setCcModalOpen(false)}
        title={isAr ? "إضافة مركز تكلفة جديد" : "Create Cost Center"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createCostCenterAction(fd);
              setCcModalOpen(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الكود" : "Code"}</Label>
              <Input name="code" required placeholder="STD-EVENTS" />
            </div>
            <div>
              <Label>{isAr ? "النوع" : "Arm Type"}</Label>
              <Select name="type" defaultValue="STUDIO">
                <option value="HQ">HQ</option>
                <option value="STUDIO">STUDIO</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الاسم بالعربية" : "Arabic Name"}</Label>
              <Input name="nameAr" required />
            </div>
            <div>
              <Label>{isAr ? "الاسم بالإنجليزية" : "English Name"}</Label>
              <Input name="name" required />
            </div>
          </div>
          <div>
            <Label>
              {isAr ? "الميزانية الشهرية (USD)" : "Monthly Budget (USD)"}
            </Label>
            <Input
              name="monthlyBudget"
              type="number"
              defaultValue={5000}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCcModalOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Cost Center Budget Modal */}
      <Modal
        open={Boolean(editBudgetTarget)}
        onClose={() => setEditBudgetTarget(null)}
        title={
          editBudgetTarget
            ? `${isAr ? "تعديل ميزانية:" : "Update Budget:"} ${editBudgetTarget.code}`
            : ""
        }
      >
        {editBudgetTarget ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSafe(async () => {
                await updateCostCenterBudgetAction({
                  costCenterId: editBudgetTarget.id,
                  monthlyBudget: Number(budgetInput),
                });
                setEditBudgetTarget(null);
              });
            }}
            className="space-y-4"
          >
            {formError ? <ActionAlert type="error" message={formError} /> : null}
            <div>
              <Label>
                {isAr
                  ? "الميزانية الشهرية الجديدة (USD)"
                  : "New Monthly Budget (USD)"}
              </Label>
              <Input
                type="number"
                min={0}
                required
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditBudgetTarget(null)}
              >
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="accent" disabled={isPending}>
                {t.common.save}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Add / Update Treasury Account Modal */}
      <Modal
        open={treasuryModalOpen || Boolean(editTreasuryTarget)}
        onClose={() => {
          setTreasuryModalOpen(false);
          setEditTreasuryTarget(null);
        }}
        title={
          editTreasuryTarget
            ? `${isAr ? "تحديث رصيد الخزينة:" : "Update Treasury Balance:"} ${editTreasuryTarget.name}`
            : isAr
              ? "إضافة حساب خزينة جديد (EGP / USD)"
              : "Add Treasury Cash Account"
        }
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await upsertTreasuryAccountAction(fd);
              setTreasuryModalOpen(false);
              setEditTreasuryTarget(null);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          {editTreasuryTarget ? (
            <input type="hidden" name="id" value={editTreasuryTarget.id} />
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الاسم بالعربية" : "Arabic Name"}</Label>
              <Input
                name="nameAr"
                required
                defaultValue={editTreasuryTarget?.nameAr ?? ""}
                placeholder="حساب التشغيل بالجنيه"
              />
            </div>
            <div>
              <Label>{isAr ? "الاسم بالإنجليزية" : "English Name"}</Label>
              <Input
                name="name"
                required
                defaultValue={editTreasuryTarget?.name ?? ""}
                placeholder="Nafez HQ EGP Account"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "نوع الحساب" : "Account Type"}</Label>
              <Select
                name="accountType"
                defaultValue={editTreasuryTarget?.accountType ?? "BANK_EGP"}
              >
                {TREASURY_ACCOUNT_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {t.treasuryTypes[tp]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "العملة" : "Currency"}</Label>
              <Select
                name="currency"
                defaultValue={editTreasuryTarget?.currency ?? "EGP"}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الرصيد الحالي" : "Current Balance"}</Label>
              <Input
                name="balance"
                type="number"
                step="0.01"
                min={0}
                defaultValue={editTreasuryTarget?.balance ?? 0}
                required
              />
            </div>
          </div>
          <div>
            <Label>{isAr ? "البنك / الجهة (اختياري)" : "Institution / Bank"}</Label>
            <Input
              name="institution"
              defaultValue={editTreasuryTarget?.institution ?? ""}
              placeholder="CIB Egypt / Mercury"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTreasuryModalOpen(false);
                setEditTreasuryTarget(null);
              }}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
