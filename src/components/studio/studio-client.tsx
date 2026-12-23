"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRightCircle,
  ArrowUpRight,
  Clock,
  FlaskConical,
  Layers,
  PieChart,
  Plus,
  Rocket,
  Sparkles,
  Users,
  Wrench,
  XCircle,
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
import {
  createServiceRequestAction,
  createThesisAction,
  createVentureAction,
  promoteThesisToVentureAction,
  updateServiceRequestStatusAction,
  updateThesisStatusAction,
  upsertAllocationAction,
} from "@/app/actions/studio";
import { SHARED_SERVICE_CATEGORIES, VENTURE_STAGES } from "@/lib/constants";
import { validateAllocationCapacity } from "@/lib/finance-calc";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";

interface VentureSummary {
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
  studioEquityPct: number;
  cumulativeBuildCostUsd: number;
  costPer1PctEquityUsd: number;
  targetLaunch: string | null;
  lead: { id: string; name: string; nameAr: string } | null;
  monthlyBudget: number;
  directSpend: number;
  allocatedTeamCost: number | null;
  allocationsCount: number;
  milestonesDone: number;
  milestonesTotal: number;
}

interface ThesisItem {
  id: string;
  title: string;
  titleAr: string;
  sector: string;
  problemStatement: string;
  targetSegment: string;
  unfairAdvantage: string | null;
  validationScore: number;
  status: string;
  killReason: string | null;
  author: { name: string; nameAr: string };
  promotedVenture: { id: string; name: string; nameAr: string } | null;
}

interface BenchMetrics {
  totalHeadcount: number;
  totalMonthlyPayrollUsd: number | null;
  averageUtilizationPct: number;
  allocatedMonthlyCostUsd: number;
  idleBenchCostUsd: number | null;
  overAllocatedCount: number;
}

interface RosterMember {
  id: string;
  name: string;
  nameAr: string;
  arm: string;
  employmentType: string;
  title: string;
  titleAr: string;
  totalPct: number;
  allocations: {
    id: string;
    percentage: number;
    roleOnVenture: string;
    ventureId: string;
    ventureName: string;
    ventureNameAr: string;
  }[];
}

interface ServiceTicket {
  id: string;
  category: string;
  title: string;
  priority: string;
  status: string;
  estimatedHours: number;
  slaDueDate: Date | null;
  venture: { id: string; name: string; nameAr: string };
  requester: { name: string; nameAr: string };
  assignee: { name: string; nameAr: string } | null;
}

type FactoryTab = "pipeline" | "ideation" | "squad" | "pods";

const PIPELINE_STAGES = [
  "IDEA",
  "VALIDATION",
  "MVP_BUILD",
  "SPIN_OUT",
  "GRADUATED",
] as const;

export function StudioClient({
  lang,
  canManage,
  showFinancials,
  canExport,
  ventures,
  theses,
  benchMetrics,
  roster,
  serviceRequests,
}: {
  lang: Lang;
  canManage: boolean;
  showFinancials: boolean;
  canExport: boolean;
  ventures: VentureSummary[];
  theses: ThesisItem[];
  benchMetrics: BenchMetrics;
  roster: RosterMember[];
  serviceRequests: ServiceTicket[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<FactoryTab>("pipeline");
  const [ventureModal, setVentureModal] = useState(false);
  const [thesisModal, setThesisModal] = useState(false);
  const [promoteTarget, setPromoteTarget] = useState<ThesisItem | null>(null);
  const [allocModal, setAllocModal] = useState(false);
  const [serviceModal, setServiceModal] = useState(false);
  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [formError, setFormError] = useState("");

  // Live capacity indicator inside allocation modal
  const [selectedUserId, setSelectedUserId] = useState<string>(
    roster[0]?.id ?? ""
  );
  const [selectedVentureId, setSelectedVentureId] = useState<string>(
    ventures[0]?.id ?? ""
  );
  const [allocPct, setAllocPct] = useState<number>(25);

  const isAr = lang === "ar";
  const t = dict[lang];

  const activeVentures = ventures.filter((v) => v.stage !== "ARCHIVED");
  const totalStudioBudget = activeVentures.reduce(
    (s, v) => s + v.allocatedBudget,
    0
  );
  const avgEquity =
    activeVentures.length > 0
      ? Math.round(
          (activeVentures.reduce((s, v) => s + v.studioEquityPct, 0) /
            activeVentures.length) *
            10
        ) / 10
      : 0;
  const avgCostPer1Pct =
    activeVentures.length > 0
      ? Math.round(
          activeVentures.reduce((s, v) => s + v.costPer1PctEquityUsd, 0) /
            activeVentures.length
        )
      : 0;
  const openTickets = serviceRequests.filter((r) => r.status !== "DONE").length;
  const activeThesesCount = theses.filter(
    (th) => th.status === "DRAFT" || th.status === "TESTING"
  ).length;

  const allocPreview = useMemo(() => {
    const member = roster.find((r) => r.id === selectedUserId);
    if (!member) return { nextTotalPct: allocPct, isOverAllocated: false };
    const otherPct = member.allocations
      .filter((a) => a.ventureId !== selectedVentureId)
      .reduce((s, a) => s + a.percentage, 0);
    return validateAllocationCapacity(otherPct, allocPct);
  }, [roster, selectedUserId, selectedVentureId, allocPct]);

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
        eyebrow="Nafez Studio Factory"
        eyebrowTone="studio"
        title={
          isAr
            ? "Nafez Studio — مصنع بناء وتأسيس الشركات"
            : "Nafez Studio — Venture Factory"
        }
        subtitle={
          isAr
            ? "قمع الفرضيات وبوابات المراحل، تكلفة التأسيس لكل 1% حصة (20%–40%)، طاقة الفريق، ومنصات الخدمات المشتركة"
            : "Ideation funnel, stage-gates (20%–40% equity), build cost economics, squad bench & shared pods"
        }
        actions={
          <>
            {activeTab === "pipeline" ? (
              <div className="flex rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("kanban")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    viewMode === "kanban"
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Kanban
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    viewMode === "list"
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {isAr ? "جدول" : "Table"}
                </button>
              </div>
            ) : null}

            {canExport ? (
              <ExportCsvButton href="/api/export/ventures" label="CSV" />
            ) : null}

            <Button
              variant="outline"
              onClick={() => {
                setFormError("");
                setServiceModal(true);
              }}
            >
              <Wrench className="h-4 w-4" />
              {isAr ? "تذكرة Pod" : "Pod Ticket"}
            </Button>

            {canManage ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setThesisModal(true);
                  }}
                >
                  <FlaskConical className="h-4 w-4" />
                  {isAr ? "فرضية جديدة" : "New Thesis"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setFormError("");
                    setAllocModal(true);
                  }}
                >
                  <Users className="h-4 w-4" />
                  {isAr ? "توزيع عضو" : "Assign Squad"}
                </Button>
                <Button
                  variant="accent"
                  onClick={() => {
                    setFormError("");
                    setVentureModal(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  {isAr ? "مشروع جديد" : "New Venture"}
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {/* Studio Factory KPI Strip */}
      <KpiGrid columns={4}>
        <StatCard
          borderless
          label={isAr ? "الشركات في المسار" : "Active Studio Builds"}
          value={activeVentures.length}
          meta={`${activeVentures.filter((v) => v.stage === "MVP_BUILD" || v.stage === "SPIN_OUT").length} ${isAr ? "قيد البناء/الإطلاق" : "MVP / Spin-out"} • ${activeThesesCount} ${isAr ? "فرضيات" : "theses"}`}
          icon={<Rocket className="h-3.5 w-3.5" />}
          tone="violet"
        />
        {showFinancials ? (
          <>
            <StatCard
              borderless
              label={isAr ? "تكلفة 1% حصة (متوسط)" : "Avg Cost / 1% Equity"}
              value={formatCurrency(avgCostPer1Pct, "USD", lang)}
              meta={`${isAr ? "متوسط الحصة:" : "Avg Equity:"} ${avgEquity}%`}
              icon={<PieChart className="h-3.5 w-3.5" />}
              tone="emerald"
            />
            <StatCard
              borderless
              label={isAr ? "إجمالي إشغال الفريق" : "Squad Utilization"}
              value={`${benchMetrics.averageUtilizationPct}%`}
              meta={
                benchMetrics.idleBenchCostUsd !== null
                  ? `${isAr ? "طاقة غير موزعة:" : "Bench:"} ${formatCurrency(benchMetrics.idleBenchCostUsd, "USD", lang)}/mo`
                  : `${benchMetrics.totalHeadcount} ${isAr ? "أعضاء" : "builders"}`
              }
              icon={<Users className="h-3.5 w-3.5" />}
              tone={benchMetrics.overAllocatedCount > 0 ? "amber" : "indigo"}
            />
          </>
        ) : (
          <>
            <StatCard
              borderless
              label={isAr ? "إنجاز الأهداف (OKRs)" : "OKRs Completed"}
              value={`${ventures.reduce((s, v) => s + v.milestonesDone, 0)}/${ventures.reduce((s, v) => s + v.milestonesTotal, 0)}`}
              icon={<Layers className="h-3.5 w-3.5" />}
              tone="indigo"
            />
            <StatCard
              borderless
              label={isAr ? "مشاريعي وتكليفاتي" : "Active Assignments"}
              value={roster.reduce((s, r) => s + r.allocations.length, 0)}
              icon={<Rocket className="h-3.5 w-3.5" />}
              tone="emerald"
            />
          </>
        )}
        <StatCard
          borderless
          label={isAr ? "تذاكر Shared Pods المفتوحة" : "Open Shared Pod SLA"}
          value={openTickets}
          meta={`${serviceRequests.reduce((s, r) => s + (r.status !== "DONE" ? r.estimatedHours : 0), 0)}h ${isAr ? "مقدرة" : "est. backlog"}`}
          icon={<Wrench className="h-3.5 w-3.5" />}
          tone="amber"
        />
      </KpiGrid>

      {/* Venture Factory Underline Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {[
          {
            id: "pipeline" as const,
            label: isAr ? "خط البناء والتأسيس" : "Build Pipeline",
            count: ventures.length,
            visible: true,
          },
          {
            id: "ideation" as const,
            label: isAr ? "قمع الأفكار والفرضيات" : "Ideation Funnel",
            count: theses.length,
            visible: canManage || showFinancials,
          },
          {
            id: "squad" as const,
            label: isAr ? "طاقة الفريق والـ Bench" : "Squad & Bench",
            count: roster.length,
            visible: true,
          },
          {
            id: "pods" as const,
            label: isAr ? "الخدمات المشتركة (Pods)" : "Shared Pods & SLA",
            count: serviceRequests.length,
            visible: true,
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
                    ? "border-violet-600 text-violet-700 dark:border-violet-400 dark:text-violet-400"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <span>{tb.label}</span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                    isSelected
                      ? "bg-violet-50 text-violet-700 dark:bg-violet-950/80 dark:text-violet-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}
                >
                  {tb.count}
                </span>
              </button>
            );
          })}
      </div>

      {/* TAB 1: BUILD PIPELINE */}
      {activeTab === "pipeline" ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400">
                <span>
                  {isAr
                    ? "توزيع الشركات عبر مراحل البناء"
                    : "Stage-Gate Funnel Distribution"}
                </span>
                <span className="tabular-nums">
                  {activeVentures.length} {isAr ? "شركات نشطة" : "active builds"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {PIPELINE_STAGES.map((stage) => {
                  const count = ventures.filter((v) => v.stage === stage).length;
                  return (
                    <div
                      key={stage}
                      className="rounded-xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60 px-3 py-2 flex items-center justify-between"
                    >
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
                        {t.ventureStages[stage]}
                      </span>
                      <span className="text-sm font-extrabold text-violet-700 dark:text-violet-400 tabular-nums">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {viewMode === "kanban" ? (
            <div className="flex gap-4 overflow-x-auto pb-2">
              {PIPELINE_STAGES.map((stage) => {
                const stageItems = ventures.filter((v) => v.stage === stage);
                return (
                  <div
                    key={stage}
                    className="min-w-[290px] flex-1 rounded-2xl border border-slate-200/80 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/70 p-3"
                  >
                    <div className="mb-3 flex items-center justify-between px-1">
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {t.ventureStages[stage]}
                      </span>
                      <Badge variant="outline">{stageItems.length}</Badge>
                    </div>

                    <div className="space-y-3">
                      {stageItems.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 text-center text-xs text-slate-400">
                          {t.common.noData}
                        </div>
                      ) : (
                        stageItems.map((v) => {
                          const cap = v.buildBudgetCapUsd || v.allocatedBudget;
                          const burnPct =
                            cap > 0
                              ? Math.min(
                                  100,
                                  Math.round((v.cumulativeBuildCostUsd / cap) * 100)
                                )
                              : 0;
                          return (
                            <div
                              key={v.id}
                              className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70 p-3.5 shadow-2xs space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  href={`/studio/${v.id}`}
                                  className="group inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                                >
                                  <span
                                    className={`h-2 w-2 rounded-full shrink-0 ${
                                      v.healthStatus === "RED"
                                        ? "bg-rose-500"
                                        : v.healthStatus === "YELLOW"
                                          ? "bg-amber-500"
                                          : "bg-emerald-500"
                                    }`}
                                  />
                                  <span>{isAr ? v.nameAr : v.name}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
                                </Link>
                                {showFinancials ? (
                                  <Badge variant="studio">{v.studioEquityPct}%</Badge>
                                ) : null}
                              </div>

                              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                <span>{v.sector}</span>
                                <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                                  Gate {v.stageGateScore}/100
                                </span>
                              </div>

                              <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                                {v.thesis}
                              </p>

                              {showFinancials ? (
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                                    <span>
                                      {isAr ? "التكلفة التراكمية:" : "Cum. Build:"}{" "}
                                      <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                                        {formatCurrency(v.cumulativeBuildCostUsd, "USD", lang)}
                                      </strong>
                                    </span>
                                    <span className="tabular-nums">
                                      {formatCurrency(cap, "USD", lang)}
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                    <div
                                      className={
                                        burnPct > 85
                                          ? "h-full rounded-full bg-rose-500"
                                          : "h-full rounded-full bg-violet-600"
                                      }
                                      style={{ width: `${burnPct}%` }}
                                    />
                                  </div>
                                  <div className="text-[10px] text-slate-400 tabular-nums">
                                    {isAr ? "تكلفة 1% ملكية:" : "Cost / 1% Eq:"}{" "}
                                    {formatCurrency(v.costPer1PctEquityUsd, "USD", lang)}
                                  </div>
                                </div>
                              ) : null}

                              <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                                <span>
                                  {v.lead
                                    ? isAr
                                      ? v.lead.nameAr
                                      : v.lead.name
                                    : "—"}
                                </span>
                                <span className="tabular-nums">
                                  {v.allocationsCount} {isAr ? "أعضاء" : "squad"}
                                  {v.milestonesTotal > 0
                                    ? ` • ${v.milestonesDone}/${v.milestonesTotal} OKRs`
                                    : ""}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                      <th className="px-5 py-2.5 text-start font-bold">
                        {isAr ? "الشركة الناشئة" : "Venture"}
                      </th>
                      <th className="px-4 py-2.5 text-start font-bold">
                        {isAr ? "المرحلة والصحة" : "Stage & Health"}
                      </th>
                      <th className="px-4 py-2.5 text-start font-bold">
                        {isAr ? "المسؤول" : "Lead / EIR"}
                      </th>
                      {showFinancials ? (
                        <>
                          <th className="px-4 py-2.5 text-end font-bold">
                            {isAr ? "الحصة" : "Equity"}
                          </th>
                          <th className="px-4 py-2.5 text-end font-bold">
                            {isAr ? "التكلفة التراكمية" : "Cum. Build Cost"}
                          </th>
                          <th className="px-4 py-2.5 text-end font-bold">
                            {isAr ? "تكلفة 1% حصة" : "Cost / 1%"}
                          </th>
                          <th className="px-5 py-2.5 text-end font-bold">
                            {isAr ? "سقف الميزانية" : "Build Cap"}
                          </th>
                        </>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {ventures.map((v) => (
                      <tr
                        key={v.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/studio/${v.id}`}
                            className="font-bold text-indigo-700 dark:text-indigo-400 hover:underline"
                          >
                            {isAr ? v.nameAr : v.name}
                          </Link>
                          <div className="text-xs text-slate-400">{v.sector}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Badge dot variant="studio">
                              {
                                t.ventureStages[
                                  v.stage as keyof typeof t.ventureStages
                                ]
                              }
                            </Badge>
                            <Badge
                              variant={
                                v.healthStatus === "RED"
                                  ? "danger"
                                  : v.healthStatus === "YELLOW"
                                    ? "warning"
                                    : "success"
                              }
                            >
                              {v.healthStatus}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                          {v.lead ? (isAr ? v.lead.nameAr : v.lead.name) : "—"}
                        </td>
                        {showFinancials ? (
                          <>
                            <td className="px-4 py-3 text-end font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                              {v.studioEquityPct}%
                            </td>
                            <td className="px-4 py-3 text-end text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                              {formatCurrency(v.cumulativeBuildCostUsd, "USD", lang)}
                            </td>
                            <td className="px-4 py-3 text-end text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                              {formatCurrency(v.costPer1PctEquityUsd, "USD", lang)}
                            </td>
                            <td className="px-5 py-3 text-end font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                              {formatCurrency(v.allocatedBudget, "USD", lang)}
                            </td>
                          </>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                      <td colSpan={3} className="px-5 py-2.5">
                        {isAr ? "الإجمالي" : "Studio Factory Total"} ({ventures.length})
                      </td>
                      {showFinancials ? (
                        <>
                          <td className="px-4 py-2.5 text-end tabular-nums">
                            {avgEquity}% avg
                          </td>
                          <td className="px-4 py-2.5 text-end tabular-nums">
                            {formatCurrency(
                              ventures.reduce((s, v) => s + v.cumulativeBuildCostUsd, 0),
                              "USD",
                              lang
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-end tabular-nums">
                            {formatCurrency(avgCostPer1Pct, "USD", lang)} avg
                          </td>
                          <td className="px-5 py-2.5 text-end tabular-nums">
                            {formatCurrency(totalStudioBudget, "USD", lang)}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  </tfoot>
                </table>
              </CardContent>
            </Card>
          )}
        </div>
      ) : null}

      {/* TAB 2: IDEATION FUNNEL */}
      {activeTab === "ideation" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                {isAr
                  ? "قمع الأطروحات والفرص (قبل حجز أي ميزانية أو مركز تكلفة)"
                  : "Pre-Build Ideation Funnel (Zero Cost Center Overhead Until Validated)"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? "يتم اختبار الفرضية وتقييمها ثم ترقيتها إلى مشروع استوديو فعلي أو إيقافها بانضباط"
                  : "Score market pain & unfair advantage, test hypotheses, then promote to Build Factory or Kill"}
              </p>
            </div>
            {canManage ? (
              <Button
                size="sm"
                variant="accent"
                onClick={() => {
                  setFormError("");
                  setThesisModal(true);
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isAr ? "إضافة فرضية سوقية" : "Add Market Thesis"}
              </Button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {theses.length === 0 ? (
              <Card className="lg:col-span-2">
                <CardContent className="py-10 text-center text-sm text-slate-400">
                  {t.common.noData}
                </CardContent>
              </Card>
            ) : (
              theses.map((th) => (
                <Card key={th.id}>
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                          {th.sector}
                        </div>
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                          {isAr ? th.titleAr : th.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant="outline" className="tabular-nums font-mono">
                          {th.validationScore}/100
                        </Badge>
                        <Badge
                          variant={
                            th.status === "PROMOTED"
                              ? "success"
                              : th.status === "TESTING"
                                ? "primary"
                                : th.status === "KILLED"
                                  ? "danger"
                                  : "default"
                          }
                        >
                          {
                            t.thesisStatuses[
                              th.status as keyof typeof t.thesisStatuses
                            ]
                          }
                        </Badge>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {th.problemStatement}
                    </p>

                    <div className="rounded-xl border border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/40 px-3 py-2 text-[11px] space-y-1">
                      <div>
                        <strong className="text-slate-700 dark:text-slate-200">
                          {isAr ? "الشريحة المستهدفة:" : "Target Segment:"}
                        </strong>{" "}
                        <span className="text-slate-500 dark:text-slate-400">
                          {th.targetSegment}
                        </span>
                      </div>
                      {th.unfairAdvantage ? (
                        <div>
                          <strong className="text-slate-700 dark:text-slate-200">
                            {isAr ? "الميزة التنافسية:" : "Unfair Advantage:"}
                          </strong>{" "}
                          <span className="text-slate-500 dark:text-slate-400">
                            {th.unfairAdvantage}
                          </span>
                        </div>
                      ) : null}
                      {th.killReason ? (
                        <div className="text-rose-600 dark:text-rose-400">
                          <strong>{isAr ? "سبب الإيقاف:" : "Kill Reason:"}</strong>{" "}
                          {th.killReason}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-400">
                        {isAr ? "بواسطة:" : "Author:"}{" "}
                        {isAr ? th.author.nameAr : th.author.name}
                      </span>

                      {th.promotedVenture ? (
                        <Link
                          href={`/studio/${th.promotedVenture.id}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                        >
                          {isAr
                            ? `تمت الترقية: ${th.promotedVenture.nameAr}`
                            : `Promoted: ${th.promotedVenture.name}`}
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      ) : canManage && th.status !== "KILLED" ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {th.status === "DRAFT" ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() =>
                                runSafe(() =>
                                  updateThesisStatusAction({
                                    id: th.id,
                                    status: "TESTING",
                                  })
                                )
                              }
                            >
                              {isAr ? "بدء الاختبار" : "Start Testing"}
                            </Button>
                          ) : null}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() =>
                              runSafe(() =>
                                updateThesisStatusAction({
                                  id: th.id,
                                  status: "KILLED",
                                  killReason:
                                    "Declined at Ideation Gate after validation review.",
                                })
                              )
                            }
                          >
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                            Kill
                          </Button>
                          <Button
                            size="sm"
                            variant="accent"
                            disabled={isPending}
                            onClick={() => {
                              setFormError("");
                              setPromoteTarget(th);
                            }}
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5" />
                            {isAr ? "ترقية لبناء شركة" : "Promote to Venture"}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: SQUAD & BENCH CAPACITY */}
      {activeTab === "squad" ? (
        <div className="space-y-4">
          {showFinancials ? (
            <KpiGrid columns={4}>
              <StatCard
                borderless
                label={isAr ? "متوسط إشغال البناة" : "Avg Utilization"}
                value={`${benchMetrics.averageUtilizationPct}%`}
                tone="violet"
              />
              <StatCard
                borderless
                label={isAr ? "التكلفة الموزعة" : "Allocated Payroll"}
                value={formatCurrency(benchMetrics.allocatedMonthlyCostUsd, "USD", lang)}
                tone="emerald"
              />
              <StatCard
                borderless
                label={isAr ? "تكلفة الطاقة غير المخصصة (Bench)" : "Idle Bench Cost"}
                value={
                  benchMetrics.idleBenchCostUsd !== null
                    ? formatCurrency(benchMetrics.idleBenchCostUsd, "USD", lang)
                    : t.common.restricted
                }
                tone="amber"
              />
              <StatCard
                borderless
                label={isAr ? "حالات تجاوز 100%" : "Over-Allocated (>100%)"}
                value={benchMetrics.overAllocatedCount}
                tone={benchMetrics.overAllocatedCount > 0 ? "rose" : "slate"}
              />
            </KpiGrid>
          ) : null}

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                  <CardTitle>
                    {roster.length <= 1 && !canManage
                      ? isAr
                        ? "مهامي وتكليفي الحالي"
                        : "My Venture Assignments"
                      : isAr
                        ? "مصفوفة توزيع الفريق والطاقة الفائضة (Bench)"
                        : "Squad Time Allocation & Bench Matrix"}
                  </CardTitle>
                </div>
                {canManage ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFormError("");
                      setAllocModal(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? "توزيع جديد" : "Assign Member"}
                  </Button>
                ) : null}
              </div>
              <CardDescription>
                {isAr
                  ? "مراقبة تفرغ البناة والـ EIRs لضمان عدم تجاوز 100% واستثمار الطاقة الخاملة"
                  : "Track utilization across Studio builds, spot idle bench capacity & prevent >100% burnout"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {roster.map((member) => {
                const benchPct = Math.max(0, 100 - member.totalPct);
                return (
                  <div
                    key={member.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {isAr ? member.nameAr : member.name}
                          </span>
                          {member.employmentType === "EIR" ? (
                            <Badge variant="studio">EIR</Badge>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {isAr ? member.titleAr : member.title} • {member.arm}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {benchPct > 0 ? (
                          <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                            {benchPct}% bench
                          </span>
                        ) : null}
                        <Badge
                          variant={
                            member.totalPct > 100
                              ? "danger"
                              : member.totalPct >= 80
                                ? "success"
                                : "warning"
                          }
                        >
                          {member.totalPct}%
                        </Badge>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={
                          member.totalPct > 100
                            ? "h-full rounded-full bg-rose-500"
                            : "h-full rounded-full bg-violet-600"
                        }
                        style={{ width: `${Math.min(100, member.totalPct)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {member.allocations.length === 0 ? (
                        <span className="text-[11px] text-slate-400">
                          {isAr ? "متاح بالكامل للتخصيص (100% Bench)" : "100% Available on Bench"}
                        </span>
                      ) : (
                        member.allocations.map((a) => (
                          <Link
                            key={a.id}
                            href={`/studio/${a.ventureId}`}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500"
                          >
                            {isAr ? a.ventureNameAr : a.ventureName}:{" "}
                            <strong className="tabular-nums">{a.percentage}%</strong>
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* TAB 4: SHARED SERVICE PODS & SLA */}
      {activeTab === "pods" ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <CardTitle>
                    {isAr
                      ? "منصات الخدمات المشتركة والتزامات SLA"
                      : "Shared Services Pods & SLA Queue"}
                  </CardTitle>
                </div>
                <CardDescription>
                  {isAr
                    ? "الدعم القانوني، الهوية البصرية، البنية التقنية، والمالية مع ساعات العمل وتاريخ الاستحقاق"
                    : "Legal, branding, infra, finance & growth pod tickets with owner, est. hours & SLA deadline"}
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setFormError("");
                  setServiceModal(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                {isAr ? "تذكرة جديدة" : "New Ticket"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {serviceRequests.length === 0 ? (
              <p className="text-sm text-slate-400 md:col-span-2">{t.common.noData}</p>
            ) : (
              serviceRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {req.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isAr ? req.venture.nameAr : req.venture.name} •{" "}
                        {req.category} • {req.priority}
                      </div>
                    </div>
                    <Badge
                      variant={
                        req.status === "DONE"
                          ? "success"
                          : req.status === "IN_PROGRESS"
                            ? "primary"
                            : "warning"
                      }
                    >
                      {req.status}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      {isAr ? "المسؤول:" : "Pod Owner:"}{" "}
                      <strong className="text-slate-700 dark:text-slate-300">
                        {req.assignee
                          ? isAr
                            ? req.assignee.nameAr
                            : req.assignee.name
                          : isAr
                            ? "قيد التعيين"
                            : "Unassigned"}
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {req.estimatedHours}h
                      {req.slaDueDate
                        ? ` • SLA ${formatDate(req.slaDueDate, lang)}`
                        : ""}
                    </span>
                  </div>

                  {canManage && req.status !== "DONE" ? (
                    <div className="flex justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {req.status === "OPEN" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() =>
                            runSafe(() =>
                              updateServiceRequestStatusAction({
                                id: req.id,
                                status: "IN_PROGRESS",
                              })
                            )
                          }
                        >
                          {isAr ? "بدء التنفيذ" : "Start"}
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="success"
                        disabled={isPending}
                        onClick={() =>
                          runSafe(() =>
                            updateServiceRequestStatusAction({
                              id: req.id,
                              status: "DONE",
                            })
                          )
                        }
                      >
                        {isAr ? "إغلاق الطلب" : "Mark Done"}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Create Thesis Modal */}
      <Modal
        open={thesisModal}
        onClose={() => setThesisModal(false)}
        title={isAr ? "إضافة فرضية جديدة لقمع الأفكار" : "Add Market Thesis to Ideation Funnel"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createThesisAction(fd);
              setThesisModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "العنوان (AR)" : "Arabic Title"}</Label>
              <Input name="titleAr" required placeholder="أتمتة إدارة المشتريات" />
            </div>
            <div>
              <Label>{isAr ? "العنوان (EN)" : "English Title"}</Label>
              <Input name="title" required placeholder="B2B Fleet Fuel Reconciliation" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "القطاع" : "Sector"}</Label>
              <Input name="sector" required placeholder="Logistics / FinTech" />
            </div>
            <div>
              <Label>{isAr ? "درجة التحقق (0–100)" : "Validation Score (0–100)"}</Label>
              <Input name="validationScore" type="number" min={0} max={100} defaultValue={65} />
            </div>
          </div>
          <div>
            <Label>{isAr ? "المشكلة والفرضية" : "Problem Statement & Thesis"}</Label>
            <Textarea name="problemStatement" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الشريحة المستهدفة" : "Target Customer Segment"}</Label>
              <Input name="targetSegment" required />
            </div>
            <div>
              <Label>{isAr ? "الميزة التنافسية" : "Unfair Advantage"}</Label>
              <Input name="unfairAdvantage" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setThesisModal(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Promote Thesis -> Venture Modal */}
      <Modal
        open={Boolean(promoteTarget)}
        onClose={() => setPromoteTarget(null)}
        title={
          promoteTarget
            ? `${isAr ? "ترقية الفرضية لبناء شركة:" : "Promote Thesis to Build:"} ${isAr ? promoteTarget.titleAr : promoteTarget.title}`
            : ""
        }
      >
        {promoteTarget ? (
          <form
            action={(fd) =>
              runSafe(async () => {
                await promoteThesisToVentureAction(fd);
                setPromoteTarget(null);
                setActiveTab("pipeline");
              })
            }
            className="space-y-3.5"
          >
            {formError ? <ActionAlert type="error" message={formError} /> : null}
            <input type="hidden" name="thesisId" value={promoteTarget.id} />
            <ActionAlert
              type="info"
              message={
                isAr
                  ? "سيتم تلقائياً إنشاء المشروع + مركز التكلفة + تسجيل حصة Nafez Studio + قرار بوابة المرحلة الأولى."
                  : "Atomically creates the Venture, dedicates a Cost Center, mints Nafez Studio Equity (20%–40%), and logs Stage-Gate GO."
              }
            />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>{isAr ? "ميزانية البناء ($)" : "Build Cap ($)"}</Label>
                <Input name="allocatedBudget" type="number" defaultValue={25000} required />
              </div>
              <div>
                <Label>{isAr ? "السقف الشهري ($)" : "Monthly Cap ($)"}</Label>
                <Input name="monthlyBudget" type="number" defaultValue={6500} required />
              </div>
              <div>
                <Label>{isAr ? "حصة الاستوديو % (20–40)" : "Studio Equity %"}</Label>
                <Input
                  name="studioEquityPct"
                  type="number"
                  min={20}
                  max={40}
                  step={0.5}
                  defaultValue={30}
                  required
                />
              </div>
            </div>
            <div>
              <Label>{isAr ? "تعيين رائد المشروع / EIR" : "Assign Venture Lead / EIR"}</Label>
              <Select name="leadId">
                {roster.map((r) => (
                  <option key={r.id} value={r.id}>
                    {isAr ? r.nameAr : r.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setPromoteTarget(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="accent" disabled={isPending}>
                {isAr ? "تأكيد الترقية للبناء" : "Confirm Promotion"}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      {/* Create Venture Modal */}
      <Modal
        open={ventureModal}
        onClose={() => setVentureModal(false)}
        title={isAr ? "إطلاق مشروع جديد في Nafez Studio" : "Create Studio Venture"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createVentureAction(fd);
              setVentureModal(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الاسم بالعربية" : "Arabic Name"}</Label>
              <Input name="nameAr" required placeholder="سند للمدفوعات" />
            </div>
            <div>
              <Label>{isAr ? "الاسم بالإنجليزية" : "English Name"}</Label>
              <Input name="name" required placeholder="Sanad Pay" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "القطاع" : "Sector"}</Label>
              <Input name="sector" required placeholder="FinTech / SaaS" />
            </div>
            <div>
              <Label>{isAr ? "المرحلة" : "Initial Stage"}</Label>
              <Select name="stage" defaultValue="IDEA">
                {VENTURE_STAGES.filter((s) => s !== "ARCHIVED").map((s) => (
                  <option key={s} value={s}>
                    {t.ventureStages[s]}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div>
            <Label>{isAr ? "الفرضية ونموذج العمل" : "Venture Thesis"}</Label>
            <Textarea name="thesis" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "سقف الميزانية" : "Build Cap ($)"}</Label>
              <Input name="allocatedBudget" type="number" defaultValue={25000} />
            </div>
            <div>
              <Label>{isAr ? "السقف الشهري" : "Monthly Cap"}</Label>
              <Input name="monthlyBudget" type="number" defaultValue={6000} />
            </div>
            <div>
              <Label>
                {isAr ? "حصة الاستوديو % (20–40%)" : "Studio Equity % (20–40%)"}
              </Label>
              <Input
                name="studioEquityPct"
                type="number"
                min={20}
                max={40}
                step={0.5}
                defaultValue={30}
                required
              />
            </div>
          </div>
          <div>
            <Label>{isAr ? "قائد المشروع / EIR" : "Venture Lead"}</Label>
            <Select name="leadId">
              {roster.map((r) => (
                <option key={r.id} value={r.id}>
                  {isAr ? r.nameAr : r.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setVentureModal(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Assign Allocation Modal with Live Capacity Warning */}
      <Modal
        open={allocModal}
        onClose={() => setAllocModal(false)}
        title={isAr ? "توزيع عضو فريق على مشروع" : "Allocate Team Member"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await upsertAllocationAction(fd);
              setAllocModal(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div>
            <Label>{isAr ? "المشروع" : "Venture"}</Label>
            <Select
              name="ventureId"
              value={selectedVentureId}
              onChange={(e) => setSelectedVentureId(e.target.value)}
              required
            >
              {ventures.map((v) => (
                <option key={v.id} value={v.id}>
                  {isAr ? v.nameAr : v.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label>{isAr ? "عضو الفريق" : "Team Member"}</Label>
            <Select
              name="userId"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              required
            >
              {roster.map((r) => (
                <option key={r.id} value={r.id}>
                  {isAr ? r.nameAr : r.name} ({r.totalPct}%)
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "النسبة المئوية %" : "Allocation %"}</Label>
              <Input
                name="percentage"
                type="number"
                min={5}
                max={100}
                value={allocPct}
                onChange={(e) => setAllocPct(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div>
              <Label>{isAr ? "الدور في المشروع" : "Role on Venture"}</Label>
              <Input
                name="roleOnVenture"
                required
                placeholder="Product Engineering"
              />
            </div>
          </div>

          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              allocPreview.isOverAllocated
                ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-300"
                : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300"
            }`}
          >
            {allocPreview.isOverAllocated ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            ) : null}
            <span>
              {isAr
                ? `إجمالي إشغال العضو بعد الحفظ: ${allocPreview.nextTotalPct}%`
                : `Projected total member allocation: ${allocPreview.nextTotalPct}%`}
              {allocPreview.isOverAllocated
                ? isAr
                  ? " (تجاوز 100%!)"
                  : " (Over-allocated >100%!)"
                : ""}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAllocModal(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Shared Service Pod Modal */}
      <Modal
        open={serviceModal}
        onClose={() => setServiceModal(false)}
        title={isAr ? "طلب خدمة من منصات Nafez Studio" : "Request Shared Pod Service"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createServiceRequestAction(fd);
              setServiceModal(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div>
            <Label>{isAr ? "الشركة الناشئة" : "Venture"}</Label>
            <Select name="ventureId" required>
              {ventures.map((v) => (
                <option key={v.id} value={v.id}>
                  {isAr ? v.nameAr : v.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "نوع الخدمة (Pod)" : "Pod Category"}</Label>
              <Select name="category" defaultValue="LEGAL">
                {SHARED_SERVICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الأولوية" : "Priority"}</Label>
              <Select name="priority" defaultValue="MEDIUM">
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "المسؤول (اختياري)" : "Assignee"}</Label>
              <Select name="assigneeId" defaultValue="">
                <option value="">—</option>
                {roster.map((r) => (
                  <option key={r.id} value={r.id}>
                    {isAr ? r.nameAr : r.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الساعات المقدرة" : "Est. Hours"}</Label>
              <Input name="estimatedHours" type="number" defaultValue={6} min={1} max={200} />
            </div>
            <div>
              <Label>{isAr ? "تاريخ SLA" : "SLA Due Date"}</Label>
              <Input name="slaDueDate" type="date" defaultValue="2027-01-10" />
            </div>
          </div>
          <div>
            <Label>{isAr ? "عنوان الطلب" : "Request Title"}</Label>
            <Input
              name="title"
              required
              placeholder={
                isAr ? "إعداد عقد المساهمين" : "Draft Shareholders Agreement"
              }
            />
          </div>
          <div>
            <Label>{isAr ? "التفاصيل" : "Details"}</Label>
            <Textarea name="description" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setServiceModal(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
