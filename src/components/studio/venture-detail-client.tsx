"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  Edit3,
  PieChart,
  Plus,
  Target,
  Trash2,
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
import { ActionAlert } from "@/components/ui/action-alert";
import { KpiGrid, StatCard } from "@/components/ui/stat-card";
import { createExpenseAction } from "@/app/actions/finance";
import {
  createCapTableEntryAction,
  createMilestoneAction,
  deleteAllocationAction,
  deleteCapTableEntryAction,
  deleteMilestoneAction,
  recordSpinOutTransferAction,
  recordVentureKpiAction,
  submitStageGateReviewAction,
  updateMilestoneAction,
  updateVentureDetailsAction,
  updateVentureStageAction,
  upsertAllocationAction,
} from "@/app/actions/studio";
import {
  CAP_HOLDER_TYPES,
  CURRENCIES,
  CURRENT_PERIOD,
  EXPENSE_CATEGORIES,
  GATE_DECISIONS,
  HEALTH_STATUSES,
  MILESTONE_STATUSES,
  VENTURE_STAGES,
} from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";

interface VentureDetailData {
  id: string;
  name: string;
  nameAr: string;
  sector: string;
  stage: string;
  healthStatus: string;
  stageGateScore: number;
  thesis: string;
  allocatedBudget: number;
  buildBudgetCapUsd: number;
  monthlyBudget: number;
  costCenterId: string;
  costCenterCode: string;
  studioEquityPct: number;
  sweatEquityValue: number;
  cumulativeBuildCostUsd: number;
  costPer1PctEquityUsd: number;
  budgetUsedPct: number;
  operatingEntityLabel: string;
  spvEntityLabel: string | null;
  spinOutEffectiveDate: Date | null;
  killOrGoNotes: string | null;
  targetLaunch: string | null;
  leadId: string;
  lead: { id: string; name: string; nameAr: string } | null;
  directSpend: number;
  allocatedTeamCost: number | null;
  allocations: {
    id: string;
    percentage: number;
    roleOnVenture: string;
    user: {
      id: string;
      name: string;
      nameAr: string;
      title: string;
      titleAr: string;
      monthlyCostShare: number | null;
    };
  }[];
  recharges: {
    id: string;
    periodLabel: string;
    allocationPct: number;
    rechargedUsd: number;
    rechargedEgp: number;
    user: { name: string; nameAr: string };
  }[];
  milestones: {
    id: string;
    title: string;
    titleAr: string;
    metricTarget: string;
    status: string;
    progressPct: number;
    dueDate: Date | null;
    owner: { name: string; nameAr: string } | null;
  }[];
  capTableEntries: {
    id: string;
    holderName: string;
    holderType: string;
    shares: number;
    ownershipPct: number;
    roundLabel: string;
  }[];
  expenses: {
    id: string;
    title: string;
    amount: number;
    currency: string;
    status: string;
    submitter: { name: string; nameAr: string };
  }[];
  serviceRequests: {
    id: string;
    title: string;
    category: string;
    status: string;
    priority: string;
    estimatedHours: number;
    assignee: { name: string; nameAr: string } | null;
  }[];
  gateReviews: {
    id: string;
    fromStage: string;
    toStage: string;
    decision: string;
    customerEvidenceScore: number;
    eirReady: boolean;
    notes: string;
    createdAt: Date;
    reviewer: { name: string; nameAr: string };
  }[];
  kpiUpdates: {
    id: string;
    periodLabel: string;
    mrrUsd: number;
    monthlyBurnUsd: number;
    runwayMonths: number;
    activeUsers: number;
    healthStatus: string;
    notes: string | null;
    createdAt: Date;
    reporter: { name: string; nameAr: string };
  }[];
}

const CAP_COLORS: Record<string, string> = {
  FOUNDER: "bg-indigo-600",
  NAFEZ_STUDIO: "bg-violet-600",
  ANGEL: "bg-sky-500",
  ESOP: "bg-amber-400",
};

export function VentureDetailClient({
  lang,
  canManage,
  canEditMilestones,
  canTransferSpinOut,
  showFinancials,
  showCapTable,
  venture,
  roster,
}: {
  lang: Lang;
  canManage: boolean;
  canEditMilestones: boolean;
  canTransferSpinOut: boolean;
  showFinancials: boolean;
  showCapTable: boolean;
  venture: VentureDetailData;
  roster: { id: string; name: string; nameAr: string }[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [stage, setStage] = useState(venture.stage);
  const [notes, setNotes] = useState(venture.killOrGoNotes ?? "");
  const [editModal, setEditModal] = useState(false);
  const [spinOutModal, setSpinOutModal] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [milestoneModal, setMilestoneModal] = useState(false);
  const [capModal, setCapModal] = useState(false);
  const [gateModal, setGateModal] = useState(false);
  const [kpiModal, setKpiModal] = useState(false);
  const [formError, setFormError] = useState("");

  const isAr = lang === "ar";
  const t = dict[lang];

  const capTotalPct =
    Math.round(
      venture.capTableEntries.reduce((s, c) => s + c.ownershipPct, 0) * 10
    ) / 10;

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
      <div className="flex flex-col gap-4 border-b border-slate-200/80 pb-5 dark:border-slate-800 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
            {isAr ? "العودة إلى Nafez Studio" : "Back to Nafez Studio"}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {isAr ? venture.nameAr : venture.name}
            </h1>
            <Badge variant="studio">
              {t.ventureStages[venture.stage as keyof typeof t.ventureStages]}
            </Badge>
            <Badge
              dot
              variant={
                venture.healthStatus === "RED"
                  ? "danger"
                  : venture.healthStatus === "YELLOW"
                    ? "warning"
                    : "success"
              }
            >
              {t.health[venture.healthStatus as keyof typeof t.health]}
            </Badge>
            <Badge variant="outline">{venture.costCenterCode}</Badge>
            <Badge variant={venture.spvEntityLabel ? "success" : "default"}>
              <Building2 className="h-3 w-3 me-1" />
              {venture.spvEntityLabel
                ? `${venture.spvEntityLabel}${venture.spinOutEffectiveDate ? ` • ${formatDate(venture.spinOutEffectiveDate, lang)}` : ""}`
                : venture.operatingEntityLabel}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {venture.thesis}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            onClick={() => {
              setFormError("");
              setExpenseModal(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {isAr ? "مصروف للمشروع" : "Log Expense"}
          </Button>
          {canEditMilestones ? (
            <Button
              variant="outline"
              onClick={() => {
                setFormError("");
                setKpiModal(true);
              }}
            >
              <Target className="h-4 w-4" />
              {isAr ? "مؤشرات النمو" : "Log KPIs"}
            </Button>
          ) : null}
          {canManage ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setFormError("");
                  setGateModal(true);
                }}
              >
                <Edit3 className="h-4 w-4" />
                {isAr ? "تقييم بوابة المرحلة" : "Gate Review"}
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setFormError("");
                  setEditModal(true);
                }}
              >
                <Edit3 className="h-4 w-4" />
                {isAr ? "تعديل الميزانية والحصة" : "Edit Terms"}
              </Button>
            </>
          ) : null}
          {canTransferSpinOut ? (
            <Button
              variant="accent"
              onClick={() => {
                setFormError("");
                setSpinOutModal(true);
              }}
            >
              <Building2 className="h-4 w-4" />
              {isAr ? "نقل كيان ورواتب الانفصال" : "Spin-Out Payroll Transfer"}
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      {showFinancials ? (
        <KpiGrid columns={4}>
          <StatCard
            borderless
            label={isAr ? "حصة Nafez Studio" : "Studio Equity"}
            value={`${venture.studioEquityPct}%`}
            meta={`Gate ${venture.stageGateScore}/100`}
            tone="violet"
            valueClassName="text-violet-700 dark:text-violet-400"
          />
          <StatCard
            borderless
            label={isAr ? "التكلفة التراكمية للبناء" : "Cumulative Build Cost"}
            value={formatCurrency(venture.cumulativeBuildCostUsd, "USD", lang)}
            meta={`${venture.budgetUsedPct}% ${isAr ? "من السقف" : "of"} ${formatCurrency(venture.buildBudgetCapUsd, "USD", lang)}`}
            tone="slate"
          />
          <StatCard
            borderless
            label={isAr ? "تكلفة الاستوديو لكل 1% حصة" : "Cost per 1% Equity"}
            value={formatCurrency(venture.costPer1PctEquityUsd, "USD", lang)}
            meta={isAr ? "Direct + HQ Recharges" : "Direct Spend + Payroll Recharges"}
            tone="emerald"
            valueClassName="text-emerald-700 dark:text-emerald-400"
          />
          <StatCard
            borderless
            label={isAr ? "تكلفة الفريق الشهرية" : "Monthly Squad Cost"}
            value={
              venture.allocatedTeamCost !== null
                ? formatCurrency(venture.allocatedTeamCost, "USD", lang)
                : t.common.restricted
            }
            meta={`${isAr ? "مصروف مباشر:" : "Direct:"} ${formatCurrency(venture.directSpend, "USD", lang)}`}
            tone="indigo"
            valueClassName="text-indigo-700 dark:text-indigo-400"
          />
        </KpiGrid>
      ) : (
        <KpiGrid columns={3}>
          <StatCard
            borderless
            label={isAr ? "المرحلة الحالية" : "Stage"}
            value={
              t.ventureStages[
                venture.stage as keyof typeof t.ventureStages
              ]
            }
            tone="violet"
            valueClassName="text-violet-700 dark:text-violet-400"
          />
          <StatCard
            borderless
            label={isAr ? "القطاع" : "Sector"}
            value={venture.sector}
            tone="slate"
          />
          <StatCard
            borderless
            label={isAr ? "إنجاز الأهداف (OKRs)" : "OKR Progress"}
            value={`${venture.milestones.filter((m) => m.status === "COMPLETED").length}/${venture.milestones.length}`}
            tone="indigo"
            valueClassName="text-indigo-700 dark:text-indigo-400"
          />
        </KpiGrid>
      )}

      {/* Milestones & Cap Table Row */}
      <div
        className={`grid grid-cols-1 gap-6 ${
          showCapTable ? "lg:grid-cols-2" : ""
        }`}
      >
        {/* Milestones & OKRs */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                <CardTitle>
                  {isAr ? "المعالم والأهداف (OKRs & Milestones)" : "Milestones & OKRs"}
                </CardTitle>
              </div>
              {canEditMilestones ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setMilestoneModal(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "هدف جديد" : "Add OKR"}
                </Button>
              ) : null}
            </div>
            <CardDescription>
              {isAr
                ? "مؤشرات قياس التقدم الكمية قبل قرار الإطلاق أو التمويل"
                : "Quantitative deliverables and target dates before spin-out"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {venture.milestones.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">
                {t.common.noData}
              </p>
            ) : (
              venture.milestones.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {isAr ? m.titleAr : m.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {isAr ? "المستهدف:" : "Target:"}{" "}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {m.metricTarget}
                        </strong>
                        {m.dueDate ? ` • ${formatDate(m.dueDate, lang)}` : ""}
                      </div>
                    </div>
                    <Badge
                      variant={
                        m.status === "COMPLETED"
                          ? "success"
                          : m.status === "AT_RISK"
                            ? "danger"
                            : m.status === "IN_PROGRESS"
                              ? "primary"
                              : "default"
                      }
                    >
                      {
                        t.milestoneStatuses[
                          m.status as keyof typeof t.milestoneStatuses
                        ]
                      }
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={
                          m.status === "COMPLETED"
                            ? "h-full rounded-full bg-emerald-600"
                            : m.status === "AT_RISK"
                              ? "h-full rounded-full bg-rose-500"
                              : "h-full rounded-full bg-violet-600"
                        }
                        style={{ width: `${m.progressPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                      {m.progressPct}%
                    </span>
                  </div>

                  {canEditMilestones ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <Select
                        value={m.status}
                        disabled={isPending}
                        onChange={(e) => {
                          const nextStatus = e.target
                            .value as (typeof MILESTONE_STATUSES)[number];
                          runSafe(() =>
                            updateMilestoneAction({
                              id: m.id,
                              status: nextStatus,
                              progressPct:
                                nextStatus === "COMPLETED"
                                  ? 100
                                  : nextStatus === "NOT_STARTED"
                                    ? 0
                                    : Math.max(25, m.progressPct),
                            })
                          );
                        }}
                        className="h-7 w-36 py-0 text-[11px]"
                      >
                        {MILESTONE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {t.milestoneStatuses[s]}
                          </option>
                        ))}
                      </Select>
                      {canManage ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runSafe(() => deleteMilestoneAction(m.id))
                          }
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Cap Table & Equity Breakdown */}
        {showCapTable ? (
          <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PieChart className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>
                  {isAr ? "هيكل الملكية (Cap Table)" : "Cap Table & Equity"}
                </CardTitle>
              </div>
              {canManage ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setCapModal(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "إضافة مساهم" : "Add Holder"}
                </Button>
              ) : null}
            </div>
            <CardDescription>
              {isAr ? "إجمالي الحصص المسجلة:" : "Total allocated:"}{" "}
              <strong className="text-slate-900 dark:text-slate-100 tabular-nums">
                {capTotalPct}%
              </strong>{" "}
              / 100%
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {venture.capTableEntries.length > 0 ? (
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                {venture.capTableEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className={CAP_COLORS[entry.holderType] ?? "bg-slate-400"}
                    style={{ width: `${entry.ownershipPct}%` }}
                    title={`${entry.holderName}: ${entry.ownershipPct}%`}
                  />
                ))}
              </div>
            ) : null}

            {venture.capTableEntries.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">
                {t.common.noData}
              </p>
            ) : (
              <div className="space-y-2">
                {venture.capTableEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                          CAP_COLORS[entry.holderType] ?? "bg-slate-400"
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {entry.holderName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.holderType} • {entry.roundLabel}
                          {entry.shares > 0
                            ? ` • ${entry.shares.toLocaleString("en-US")} sh`
                            : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="tabular-nums">
                        {entry.ownershipPct}%
                      </Badge>
                      {canManage ? (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runSafe(() => deleteCapTableEntryAction(entry.id))
                          }
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        ) : null}
      </div>

      {/* Stage & Squad */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {isAr
                ? "إدارة المرحلة ومعايير القرار"
                : "Stage Gate & Kill/Go Notes"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>{isAr ? "المرحلة الحالية" : "Stage"}</Label>
              <Select
                value={stage}
                disabled={!canManage}
                onChange={(e) => setStage(e.target.value)}
              >
                {VENTURE_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {t.ventureStages[s]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>
                {isAr ? "ملاحظات التقييم والـ Kill/Go" : "Kill / Go Notes"}
              </Label>
              <Textarea
                value={notes}
                disabled={!canManage}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            {canManage ? (
              <Button
                variant="accent"
                disabled={isPending}
                onClick={() =>
                  runSafe(() =>
                    updateVentureStageAction({
                      ventureId: venture.id,
                      stage: stage as (typeof VENTURE_STAGES)[number],
                      killOrGoNotes: notes,
                    })
                  )
                }
              >
                {t.common.save}
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {isAr ? "فريق المشروع وتوزيع الوقت" : "Assigned Squad & Allocation"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {venture.allocations.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? a.user.nameAr : a.user.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {a.roleOnVenture}
                    {a.user.monthlyCostShare !== null
                      ? ` • ${formatCurrency(a.user.monthlyCostShare, "USD", lang)}/mo`
                      : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="studio">{a.percentage}%</Badge>
                  {canManage ? (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() =>
                        runSafe(() => deleteAllocationAction(a.id))
                      }
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}

            {canManage && roster.length > 0 ? (
              <form
                action={(fd) => runSafe(() => upsertAllocationAction(fd))}
                className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-4"
              >
                <input type="hidden" name="ventureId" value={venture.id} />
                <Select name="userId" className="sm:col-span-2">
                  {roster.map((r) => (
                    <option key={r.id} value={r.id}>
                      {isAr ? r.nameAr : r.name}
                    </option>
                  ))}
                </Select>
                <Input
                  name="percentage"
                  type="number"
                  min={5}
                  max={100}
                  defaultValue={25}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                >
                  {isAr ? "تعيين" : "Assign"}
                </Button>
                <Input
                  name="roleOnVenture"
                  placeholder={isAr ? "الدور في المشروع" : "Role"}
                  defaultValue="Core Builder"
                  className="sm:col-span-4"
                />
              </form>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Expenses & Services */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              {showFinancials
                ? isAr
                  ? "مصروفات المشروع"
                  : "Venture Expenses"
                : isAr
                  ? "مصروفاتي في المشروع"
                  : "My Venture Claims"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {venture.expenses.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              venture.expenses.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 dark:bg-slate-800/40 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {e.title}
                    </div>
                    <div className="text-xs text-slate-400">
                      {isAr ? e.submitter.nameAr : e.submitter.name}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(e.amount, e.currency, lang)}
                    </span>
                    <Badge variant="outline">{e.status}</Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {isAr ? "طلبات الخدمات المشتركة (Pods)" : "Shared Pod Service Requests"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {venture.serviceRequests.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              venture.serviceRequests.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 dark:bg-slate-800/40 px-3.5 py-2.5 text-sm"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {s.title}
                    </div>
                    <div className="text-xs text-slate-400">
                      {s.category} • {s.priority} • {s.estimatedHours}h
                      {s.assignee
                        ? ` • ${isAr ? s.assignee.nameAr : s.assignee.name}`
                        : ""}
                    </div>
                  </div>
                  <Badge variant="outline">{s.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Stage-Gate Committee History & Post-Build Traction KPIs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>
                  {isAr ? "سجل قرارات بوابات المراحل (Stage-Gate)" : "Stage-Gate Decision Log"}
                </CardTitle>
                <CardDescription>
                  {isAr
                    ? `نقاط التحقق الحالية: ${venture.stageGateScore}/100`
                    : `Latest evidence gate score: ${venture.stageGateScore}/100`}
                </CardDescription>
              </div>
              {canManage ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setGateModal(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "قرار بوابة" : "Log Gate Review"}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {venture.gateReviews.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              venture.gateReviews.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {g.fromStage} → {g.toStage}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="font-mono tabular-nums">
                        {g.customerEvidenceScore}/100
                      </Badge>
                      <Badge
                        variant={
                          g.decision === "GO"
                            ? "success"
                            : g.decision === "KILL"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {g.decision}
                      </Badge>
                    </div>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{g.notes}</p>
                  <div className="text-[11px] text-slate-400">
                    {isAr ? g.reviewer.nameAr : g.reviewer.name} • {formatDate(g.createdAt, lang)}
                    {g.eirReady ? " • EIR Ready" : ""}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>
                  {isAr ? "مؤشرات النمو بعد الإطلاق (Traction KPIs)" : "Venture Traction & Health KPIs"}
                </CardTitle>
                <CardDescription>
                  {isAr
                    ? "متابعة شهرية للإيرادات (MRR)، الحرق، والـ Runway لتفادي أي تعثر مبكراً"
                    : "Monthly MRR, burn, active users & early runway warning tracker"}
                </CardDescription>
              </div>
              {canEditMilestones ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setKpiModal(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? "تحديث KPIs" : "Log KPIs"}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {venture.kpiUpdates.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              venture.kpiUpdates.map((k) => (
                <div
                  key={k.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40 px-3.5 py-2.5 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                      {k.periodLabel}
                    </span>
                    <Badge
                      dot
                      variant={
                        k.healthStatus === "RED"
                          ? "danger"
                          : k.healthStatus === "YELLOW"
                            ? "warning"
                            : "success"
                      }
                    >
                      {t.health[k.healthStatus as keyof typeof t.health]}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap gap-3 font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    <span>MRR: {formatCurrency(k.mrrUsd, "USD", lang)}</span>
                    <span>Burn: {formatCurrency(k.monthlyBurnUsd, "USD", lang)}</span>
                    <span>Runway: {k.runwayMonths} {t.common.months}</span>
                    <span>Users: {k.activeUsers}</span>
                  </div>
                  {k.notes ? (
                    <p className="text-slate-500 dark:text-slate-400">{k.notes}</p>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {showFinancials && venture.recharges.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {isAr
                ? "إعادة تحميل تكلفة رواتب Nafez HQ الفعلية (بدون هامش ربح)"
                : "Actual-Cost HQ Payroll Recharges (Equity-Only Basis)"}
            </CardTitle>
            <CardDescription>
              {isAr
                ? "محسوبة بالتكلفة الفعلية بناءً على نسبة التفرغ وتتحول إلى حصة الاستوديو (20%–40%)"
                : "Accumulated at actual Nafez HQ employer cost by time allocation; converts to 20%–40% equity"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {venture.recharges.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? rec.user.nameAr : rec.user.name}
                  </span>
                  <span className="mx-2 text-slate-400">•</span>
                  <span className="font-mono text-slate-500">
                    {rec.periodLabel} ({rec.allocationPct}%)
                  </span>
                </div>
                <div className="flex items-center gap-3 font-bold tabular-nums">
                  <span className="text-slate-800 dark:text-slate-200">
                    {formatCurrency(rec.rechargedEgp, "EGP", lang)}
                  </span>
                  <span className="text-slate-400">
                    ({formatCurrency(rec.rechargedUsd, "USD", lang)})
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Add Milestone Modal */}
      <Modal
        open={milestoneModal}
        onClose={() => setMilestoneModal(false)}
        title={isAr ? "إضافة معلم / هدف جديد" : "Add Venture Milestone"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createMilestoneAction(fd);
              setMilestoneModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "العنوان بالعربية" : "Arabic Title"}</Label>
              <Input name="titleAr" required placeholder="إطلاق النسخة التجريبية" />
            </div>
            <div>
              <Label>{isAr ? "العنوان بالإنجليزية" : "English Title"}</Label>
              <Input name="title" required placeholder="Launch Beta Cohort" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الهدف الكمي" : "Metric Target"}</Label>
              <Input name="metricTarget" required placeholder="25 Active SMEs" />
            </div>
            <div>
              <Label>{isAr ? "تاريخ الاستحقاق" : "Due Date"}</Label>
              <Input name="dueDate" type="date" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMilestoneModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Cap Table Holder Modal */}
      <Modal
        open={capModal}
        onClose={() => setCapModal(false)}
        title={isAr ? "إضافة مساهم إلى Cap Table" : "Add Cap Table Holder"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createCapTableEntryAction(fd);
              setCapModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <div>
            <Label>{isAr ? "اسم المساهم / الجهة" : "Holder Name"}</Label>
            <Input name="holderName" required placeholder="Nafez Studio" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "النوع" : "Holder Type"}</Label>
              <Select name="holderType" defaultValue="NAFEZ_STUDIO">
                {CAP_HOLDER_TYPES.map((ht) => (
                  <option key={ht} value={ht}>
                    {ht}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الجولة" : "Round Label"}</Label>
              <Input name="roundLabel" defaultValue="Pre-Seed" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "النسبة المئوية %" : "Ownership %"}</Label>
              <Input
                name="ownershipPct"
                type="number"
                step="0.1"
                min={0.1}
                max={100}
                required
              />
            </div>
            <div>
              <Label>{isAr ? "عدد الأسهم (اختياري)" : "Shares"}</Label>
              <Input name="shares" type="number" defaultValue={0} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCapModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Venture Financials Modal */}
      <Modal
        open={editModal}
        onClose={() => setEditModal(false)}
        title={isAr ? "تعديل بيانات وميزانية المشروع" : "Edit Venture Terms"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await updateVentureDetailsAction(fd);
              setEditModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "القطاع" : "Sector"}</Label>
              <Input name="sector" defaultValue={venture.sector} required />
            </div>
            <div>
              <Label>{isAr ? "الإطلاق المتوقع" : "Target Launch"}</Label>
              <Input
                name="targetLaunch"
                defaultValue={venture.targetLaunch ?? ""}
                placeholder="Q1 2027"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "الميزانية الكلية" : "Allocated Budget"}</Label>
              <Input
                name="allocatedBudget"
                type="number"
                defaultValue={venture.allocatedBudget}
                required
              />
            </div>
            <div>
              <Label>{isAr ? "السقف الشهري" : "Monthly Budget"}</Label>
              <Input
                name="monthlyBudget"
                type="number"
                defaultValue={venture.monthlyBudget}
                required
              />
            </div>
            <div>
              <Label>
                {isAr ? "حصة الاستوديو % (20–40%)" : "Studio Equity % (20–40%)"}
              </Label>
              <Input
                name="studioEquityPct"
                type="number"
                step="0.5"
                min={20}
                max={40}
                defaultValue={venture.studioEquityPct}
                required
              />
            </div>
          </div>
          {roster.length > 0 ? (
            <div>
              <Label>{isAr ? "قائد المشروع" : "Venture Lead"}</Label>
              <Select name="leadId" defaultValue={venture.leadId}>
                {roster.map((r) => (
                  <option key={r.id} value={r.id}>
                    {isAr ? r.nameAr : r.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Venture Expense Modal */}
      <Modal
        open={expenseModal}
        onClose={() => setExpenseModal(false)}
        title={
          isAr
            ? `طلب صرف لمشروع ${venture.nameAr}`
            : `Submit Expense for ${venture.name}`
        }
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createExpenseAction(fd);
              setExpenseModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="costCenterId" value={venture.costCenterId} />
          <div>
            <Label>{isAr ? "عنوان المصروف" : "Title"}</Label>
            <Input name="title" required placeholder="Cloud Hosting / Marketing" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "المبلغ" : "Amount"}</Label>
              <Input name="amount" type="number" step="0.01" required />
            </div>
            <div>
              <Label>{isAr ? "العملة" : "Currency"}</Label>
              <Select name="currency" defaultValue="USD">
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الفئة" : "Category"}</Label>
              <Select name="category" defaultValue="INFRA">
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>{isAr ? "مرجع الفاتورة" : "Receipt Ref"}</Label>
            <Input name="receiptRef" placeholder="INV-2026-001" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setExpenseModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Spin-Out SPV & Payroll Entity Cutover Modal */}
      <Modal
        open={spinOutModal}
        onClose={() => setSpinOutModal(false)}
        title={
          isAr
            ? `تسجيل انفصال ونقل رواتب: ${venture.nameAr}`
            : `Spin-Out SPV & Payroll Cutover — ${venture.name}`
        }
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await recordSpinOutTransferAction(fd);
              setSpinOutModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <ActionAlert
            type="info"
            message={
              isAr
                ? "تسجّل هذه الخطوة كيان الشركة المنبثقة (LegalEntity) وتنقل مسير رواتب الأفراد المختارين من Nafez HQ LLC إلى كيان الشركة الجديدة ابتداءً من تاريخ السريان."
                : "Provisions the startup's LegalEntity (SPV) and transfers selected team payroll off Nafez HQ LLC onto the startup's entity on the recorded effective date."
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "اسم الكيان (EN)" : "SPV Legal Name (EN)"}</Label>
              <Input
                name="spvName"
                defaultValue={`${venture.name} LLC`}
                required
              />
            </div>
            <div>
              <Label>{isAr ? "اسم الكيان (AR)" : "SPV Legal Name (AR)"}</Label>
              <Input
                name="spvNameAr"
                defaultValue={`شركة ${venture.nameAr} (ذ.م.م)`}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>
                {isAr ? "رقم التسجيل الضريبي (اختياري)" : "Tax Reg No (Optional)"}
              </Label>
              <Input name="taxRegNo" placeholder="e.g. 912-405-118" />
            </div>
            <div>
              <Label>
                {isAr ? "تاريخ سريان النقل" : "Cutover Effective Date"}
              </Label>
              <Input
                name="effectiveDate"
                type="date"
                defaultValue="2027-01-01"
                required
              />
            </div>
          </div>
          <div>
            <Label>
              {isAr
                ? "نقل رواتب الأعضاء المخصصين للمشروع"
                : "Transfer Assigned Staff Payroll to Spin-Out Entity"}
            </Label>
            <div className="mt-1.5 space-y-1.5 rounded-xl border border-slate-200 p-2.5 dark:border-slate-800">
              {venture.allocations.length === 0 ? (
                <p className="text-xs text-slate-400">{t.common.noData}</p>
              ) : (
                venture.allocations.map((a) => (
                  <label
                    key={a.user.id}
                    className="flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        name="userIds"
                        value={a.user.id}
                        defaultChecked={a.percentage >= 80}
                        className="h-3.5 w-3.5 rounded accent-indigo-600"
                      />
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {isAr ? a.user.nameAr : a.user.name}
                      </span>
                    </span>
                    <span className="text-slate-500">
                      {a.roleOnVenture} ({a.percentage}%)
                    </span>
                  </label>
                ))
              )}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSpinOutModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {isAr ? "تأكيد النقل والانفصال" : "Confirm Cutover Transfer"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stage-Gate Review Modal (GO / ITERATE / KILL) */}
      <Modal
        open={gateModal}
        onClose={() => setGateModal(false)}
        title={
          isAr
            ? `قرار بوابة المرحلة (Stage-Gate): ${venture.nameAr}`
            : `Stage-Gate Committee Review — ${venture.name}`
        }
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await submitStageGateReviewAction(fd);
              setGateModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "القرار المعتمد" : "Gate Decision"}</Label>
              <Select name="decision" defaultValue="GO">
                {GATE_DECISIONS.map((d) => (
                  <option key={d} value={d}>
                    {t.gateDecisions[d]}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "المرحلة المستهدفة (عند GO)" : "Target Stage (if GO)"}</Label>
              <Select name="toStage" defaultValue={venture.stage}>
                {VENTURE_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {t.ventureStages[s]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 items-end">
            <div>
              <Label>{isAr ? "درجة أدلة السوق (0–100)" : "Evidence Score (0–100)"}</Label>
              <Input
                name="customerEvidenceScore"
                type="number"
                min={0}
                max={100}
                defaultValue={venture.stageGateScore}
                required
              />
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                name="eirReady"
                className="h-4 w-4 accent-indigo-600"
              />
              <span>{isAr ? "رائد الأعمال (EIR) جاهز" : "EIR / Founder Signed"}</span>
            </label>
          </div>
          <div>
            <Label>{isAr ? "ملاحظات اللجنة والأدلة" : "Committee Evidence & Notes"}</Label>
            <Textarea
              name="notes"
              required
              placeholder={
                isAr
                  ? "عدد المقابلات، خطابات النية (LOIs)، وجاهزية التنفيذ"
                  : "Discovery interviews count, LOIs, tech feasibility..."
              }
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setGateModal(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {isAr ? "تسجيل قرار البوابة" : "Record Gate Decision"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Log Startup Traction / KPI Update Modal */}
      <Modal
        open={kpiModal}
        onClose={() => setKpiModal(false)}
        title={
          isAr
            ? `تقرير أداء ونمو الشركة: ${venture.nameAr}`
            : `Log Monthly Traction KPIs — ${venture.name}`
        }
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await recordVentureKpiAction(fd);
              setKpiModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <input type="hidden" name="ventureId" value={venture.id} />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الفترة (YYYY-MM)" : "Period (YYYY-MM)"}</Label>
              <Input name="periodLabel" defaultValue={CURRENT_PERIOD} required />
            </div>
            <div>
              <Label>{isAr ? "حالة الصحة" : "Health Status"}</Label>
              <Select name="healthStatus" defaultValue={venture.healthStatus}>
                {HEALTH_STATUSES.map((h) => (
                  <option key={h} value={h}>
                    {t.health[h]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الإيراد الشهري المتكرر (MRR $)" : "MRR (USD)"}</Label>
              <Input name="mrrUsd" type="number" step="0.01" min={0} defaultValue={0} required />
            </div>
            <div>
              <Label>{isAr ? "الحرق الشهري ($)" : "Monthly Burn (USD)"}</Label>
              <Input name="monthlyBurnUsd" type="number" step="0.01" min={0} defaultValue={0} required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الـ Runway (بالشهور)" : "Runway (Months)"}</Label>
              <Input name="runwayMonths" type="number" step="0.5" min={0} defaultValue={12} required />
            </div>
            <div>
              <Label>{isAr ? "المستخدمون النشطون" : "Active Users / Clients"}</Label>
              <Input name="activeUsers" type="number" min={0} defaultValue={0} required />
            </div>
          </div>
          <div>
            <Label>{isAr ? "ملخص الإنجاز والتحديات" : "Traction & Risk Notes"}</Label>
            <Textarea name="notes" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setKpiModal(false)}>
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
