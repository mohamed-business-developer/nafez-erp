"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  UserPlus,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Lock,
  Search,
  Edit3,
  Users,
  Wallet,
  CalendarClock,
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
import {
  createLeaveRequestAction,
  createTeamMemberAction,
  toggleOnboardingTaskAction,
  updateTeamMemberAction,
} from "@/app/actions/team";
import { ARMS, EMPLOYMENT_TYPES, ROLES } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";

interface TeamMemberRow {
  id: string;
  email: string;
  name: string;
  nameAr: string;
  title: string;
  titleAr: string;
  role: string;
  arm: string;
  employmentType: string;
  monthlyCost: number | null;
  leaveBalanceDays: number;
  active: boolean;
  onboarded: boolean;
  ventureId: string | null;
  payrollEntity?: { code: string; name: string; nameAr: string } | null;
  allocations: {
    id: string;
    percentage: number;
    roleOnVenture: string;
    venture: { id: string; name: string; nameAr: string };
  }[];
}

interface LeaveRow {
  id: string;
  type: string;
  startDate: Date;
  endDate: Date;
  days: number;
  status: string;
  user: { name: string; nameAr: string };
}

interface OnboardingTaskRow {
  id: string;
  title: string;
  titleAr: string;
  category: string;
  completed: boolean;
  user: { id: string; name: string; nameAr: string };
}

export function TeamClient({
  lang,
  viewerId,
  canManage,
  canSeeComp,
  isScopedView,
  members,
  leaves,
  onboardingTasks,
  ventures,
}: {
  lang: Lang;
  viewerId: string;
  canManage: boolean;
  canSeeComp: boolean;
  isScopedView: boolean;
  members: TeamMemberRow[];
  leaves: LeaveRow[];
  onboardingTasks: OnboardingTaskRow[];
  ventures: { id: string; name: string; nameAr: string }[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [armFilter, setArmFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TeamMemberRow | null>(null);
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [formError, setFormError] = useState("");

  const isAr = lang === "ar";
  const t = dict[lang];

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (armFilter !== "ALL" && m.arm !== armFilter) return false;
      if (q) {
        const hay =
          `${m.name} ${m.nameAr} ${m.title} ${m.titleAr} ${m.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [members, armFilter, search]);

  const activeMembers = members.filter((m) => m.active);
  const totalPayroll = canSeeComp
    ? activeMembers.reduce((sum, m) => sum + (m.monthlyCost ?? 0), 0)
    : null;
  const openTasksCount = onboardingTasks.filter((tk) => !tk.completed).length;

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
        eyebrow="Nafez Venture People"
        eyebrowTone="hq"
        title={isAr ? "الفريق والعمليات البشرية" : "Team Directory & HR Operations"}
        subtitle={
          isAr
            ? "إدارة المؤسسين وفريق Nafez Studio وتوزيع ساعاتهم على المشاريع والإجازات"
            : "Founders, Nafez Studio builders, venture allocation & leave operations"
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setFormError("");
                setLeaveModalOpen(true);
              }}
            >
              <CalendarPlus className="h-4 w-4" />
              {isAr ? "طلب إجازة" : "Request Leave"}
            </Button>
            {canManage ? (
              <Button
                variant="accent"
                onClick={() => {
                  setFormError("");
                  setMemberModalOpen(true);
                }}
              >
                <UserPlus className="h-4 w-4" />
                {isAr ? "إضافة عضو" : "Add Member"}
              </Button>
            ) : null}
          </>
        }
      />

      {/* Team KPI Strip */}
      <KpiGrid columns={3}>
        <StatCard
          borderless
          label={isAr ? "الأعضاء النشطين" : "Active Headcount"}
          value={activeMembers.length}
          meta={`${members.length} ${isAr ? "إجمالي السجل" : "total records"}`}
          icon={<Users className="h-3.5 w-3.5" />}
          tone="indigo"
        />
        {canSeeComp && totalPayroll !== null ? (
          <StatCard
            borderless
            label={isAr ? "التكلفة الشهرية للفريق" : "Monthly Team Payroll"}
            value={formatCurrency(totalPayroll, "USD", lang)}
            meta={isAr ? "مقيد للمؤسسين والمالية" : "Founders & Finance only"}
            icon={<Wallet className="h-3.5 w-3.5" />}
            tone="emerald"
          />
        ) : (
          <StatCard
            borderless
            label={isAr ? "توزيعات الاستوديو النشطة" : "Studio Builders"}
            value={
              members.filter((m) => m.arm === "STUDIO" || m.arm === "SHARED")
                .length
            }
            icon={<Users className="h-3.5 w-3.5" />}
            tone="violet"
          />
        )}
        <StatCard
          borderless
          label={isAr ? "مهام التهيئة المفتوحة" : "Open Onboarding Tasks"}
          value={openTasksCount}
          meta={`${leaves.filter((l) => l.status === "PENDING").length} ${isAr ? "إجازات معلقة" : "pending leaves"}`}
          icon={<CalendarClock className="h-3.5 w-3.5" />}
          tone="amber"
        />
      </KpiGrid>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {["ALL", ...ARMS].map((arm) => (
            <button
              key={arm}
              type="button"
              onClick={() => setArmFilter(arm)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-none cursor-pointer ${
                armFilter === arm
                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {arm === "ALL"
                ? t.common.all
                : t.arms[arm as keyof typeof t.arms]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="ps-8 h-9 text-xs"
          />
        </div>
      </div>

      {/* Desktop Team Table */}
      <Card className="hidden lg:block">
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="px-5 py-2.5 text-start font-bold">
                  {isAr ? "الاسم والمسمى" : "Member"}
                </th>
                <th className="px-4 py-2.5 text-start font-bold">
                  {isAr ? "الذراع / الصلاحية" : "Arm / Role"}
                </th>
                <th className="px-4 py-2.5 text-start font-bold">
                  {isAr ? "توزيع Nafez Studio" : "Studio Allocation"}
                </th>
                <th className="px-4 py-2.5 text-start font-bold">
                  {isAr ? "رصيد الإجازات" : "PTO Balance"}
                </th>
                <th className="px-4 py-2.5 text-end font-bold">
                  {isAr ? "التكلفة الشهرية" : "Monthly Cost"}
                </th>
                {canManage ? (
                  <th className="px-5 py-2.5 text-end font-bold">
                    {t.common.edit}
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredMembers.map((m) => {
                const totalAlloc = m.allocations.reduce(
                  (s, a) => s + a.percentage,
                  0
                );
                return (
                  <tr
                    key={m.id}
                    className={`hover:bg-slate-50/50 dark:hover:bg-slate-800/40 ${!m.active ? "opacity-55" : ""}`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {isAr ? m.nameAr : m.name}
                        </span>
                        {!m.active ? (
                          <Badge variant="danger">
                            {isAr ? "معطل" : "Inactive"}
                          </Badge>
                        ) : null}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {isAr ? m.titleAr : m.title}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {m.email}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 space-y-1">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge
                          variant={
                            m.arm === "STUDIO"
                              ? "studio"
                              : m.arm === "CAPITAL"
                                ? "capital"
                                : "primary"
                          }
                        >
                          {t.arms[m.arm as keyof typeof t.arms]}
                        </Badge>
                        <Badge variant="outline">
                          {t.roles[m.role as keyof typeof t.roles]}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {
                          t.employmentTypes[
                            m.employmentType as keyof typeof t.employmentTypes
                          ]
                        }
                        {m.payrollEntity
                          ? ` • ${m.payrollEntity.code}`
                          : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {m.allocations.length === 0 ? (
                        <span className="text-xs text-slate-400">—</span>
                      ) : (
                        <div className="space-y-1.5">
                          <div
                            className={`text-xs font-bold tabular-nums ${
                              totalAlloc > 100
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-700 dark:text-slate-300"
                            }`}
                          >
                            {totalAlloc}% {isAr ? "مشغول" : "allocated"}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {m.allocations.map((a) => (
                              <Badge key={a.id} variant="default">
                                {isAr ? a.venture.nameAr : a.venture.name}:{" "}
                                {a.percentage}%
                              </Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {m.leaveBalanceDays >= 0 ? (
                        `${m.leaveBalanceDays} ${isAr ? "يوم" : "days"}`
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400 font-normal">
                          <Lock className="h-3 w-3" />
                          {t.common.restricted}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      {m.monthlyCost !== null ? (
                        <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(m.monthlyCost, "USD", lang)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <Lock className="h-3 w-3" />
                          {t.common.restricted}
                        </span>
                      )}
                    </td>
                    {canManage ? (
                      <td className="px-5 py-3.5 text-end">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setFormError("");
                            setEditTarget(m);
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50/90 text-xs font-bold text-slate-800 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                <td colSpan={4} className="px-5 py-2.5">
                  {isAr ? "إجمالي القائمة المعروضة" : "Directory Total"} (
                  {filteredMembers.length})
                </td>
                <td className="px-4 py-2.5 text-end tabular-nums">
                  {canSeeComp
                    ? formatCurrency(
                        filteredMembers.reduce(
                          (s, m) => s + (m.monthlyCost ?? 0),
                          0
                        ),
                        "USD",
                        lang
                      )
                    : t.common.restricted}
                </td>
                {canManage ? <td /> : null}
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      {/* Mobile / Tablet Team Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:hidden">
        {filteredMembers.map((m) => {
          const totalAlloc = m.allocations.reduce(
            (s, a) => s + a.percentage,
            0
          );
          return (
            <Card key={m.id} className={!m.active ? "opacity-60" : ""}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      {isAr ? m.nameAr : m.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {isAr ? m.titleAr : m.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {m.email}
                    </div>
                  </div>
                  {canManage ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setFormError("");
                        setEditTarget(m);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge
                    variant={
                      m.arm === "STUDIO"
                        ? "studio"
                        : m.arm === "CAPITAL"
                          ? "capital"
                          : "primary"
                    }
                  >
                    {t.arms[m.arm as keyof typeof t.arms]}
                  </Badge>
                  <Badge variant="outline">
                    {t.roles[m.role as keyof typeof t.roles]}
                  </Badge>
                  {m.payrollEntity ? (
                    <Badge variant="default" className="font-mono">
                      {m.payrollEntity.code}
                    </Badge>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isAr ? "الإشغال:" : "Alloc:"}{" "}
                    <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                      {totalAlloc}%
                    </strong>{" "}
                    • PTO:{" "}
                    <strong className="tabular-nums">
                      {m.leaveBalanceDays >= 0 ? `${m.leaveBalanceDays}d` : "—"}
                    </strong>
                    {isScopedView ? "" : ""}
                  </span>
                  {m.monthlyCost !== null ? (
                    <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatCurrency(m.monthlyCost, "USD", lang)}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Lock className="h-3 w-3" />
                      {t.common.restricted}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Leave History */}
        <Card>
          <CardHeader>
            <CardTitle>{isAr ? "سجل الإجازات" : "Leave Requests"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {leaves.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              leaves.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {isAr ? l.user.nameAr : l.user.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(l.startDate, lang)} →{" "}
                      {formatDate(l.endDate, lang)} ({l.days}{" "}
                      {isAr ? "أيام" : "d"})
                    </div>
                  </div>
                  <Badge
                    variant={
                      l.status === "APPROVED"
                        ? "success"
                        : l.status === "REJECTED"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {l.status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Onboarding Checklists */}
        <Card>
          <CardHeader>
            <CardTitle>
              {isAr ? "قائمة الانضمام (Onboarding)" : "Onboarding Checklists"}
            </CardTitle>
            <CardDescription>
              {isAr
                ? "خطوات التهيئة القانونية والتقنية للأعضاء الجدد ورواد الأعمال"
                : "Legal, workspace & orientation tasks for new hires and EIRs"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {onboardingTasks.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noData}</p>
            ) : (
              onboardingTasks.map((task) => {
                const canToggle = canManage || task.user.id === viewerId;
                return (
                  <button
                    key={task.id}
                    type="button"
                    disabled={!canToggle || isPending}
                    onClick={() =>
                      runSafe(() => toggleOnboardingTaskAction(task.id))
                    }
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-start transition hover:bg-slate-100/70 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:bg-slate-800 cursor-pointer disabled:cursor-default"
                  >
                    <div className="flex items-center gap-2.5">
                      {task.completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div>
                        <div
                          className={`text-xs font-semibold ${
                            task.completed
                              ? "text-slate-400 line-through"
                              : "text-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {isAr ? task.titleAr : task.title}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {isAr ? task.user.nameAr : task.user.name} •{" "}
                          {task.category}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Member Modal */}
      <Modal
        open={memberModalOpen}
        onClose={() => setMemberModalOpen(false)}
        title={isAr ? "إضافة عضو جديد للفريق" : "Add Team Member"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createTeamMemberAction(fd);
              setMemberModalOpen(false);
            })
          }
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الاسم بالعربية" : "Arabic Name"}</Label>
              <Input name="nameAr" required placeholder="أحمد سمير" />
            </div>
            <div>
              <Label>{isAr ? "الاسم بالإنجليزية" : "English Name"}</Label>
              <Input name="name" required placeholder="Ahmed Samir" />
            </div>
          </div>
          <div>
            <Label>{isAr ? "البريد الإلكتروني" : "Company Email"}</Label>
            <Input
              name="email"
              type="email"
              required
              placeholder="ahmed@nafez.vc"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "المسمى بالعربية" : "Arabic Title"}</Label>
              <Input name="titleAr" required placeholder="محلل استثمار" />
            </div>
            <div>
              <Label>{isAr ? "المسمى بالإنجليزية" : "English Title"}</Label>
              <Input name="title" required placeholder="Investment Associate" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label>{isAr ? "الدور" : "Role"}</Label>
              <Select name="role" defaultValue="TEAM_MEMBER">
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </Select>
            </div>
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
              <Label>{isAr ? "نوع التعاقد" : "Type"}</Label>
              <Select name="employmentType" defaultValue="FULL_TIME">
                {EMPLOYMENT_TYPES.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>
                {isAr ? "التكلفة الشهرية (USD)" : "Monthly Cost (USD)"}
              </Label>
              <Input name="monthlyCost" type="number" defaultValue={2500} />
            </div>
            <div>
              <Label>
                {isAr ? "المشروع المرتبط (للـ EIR)" : "Venture (for EIR)"}
              </Label>
              <Select name="ventureId" defaultValue="">
                <option value="">—</option>
                {ventures.map((v) => (
                  <option key={v.id} value={v.id}>
                    {isAr ? v.nameAr : v.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMemberModalOpen(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.create}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={
          editTarget
            ? `${isAr ? "تعديل بيانات:" : "Edit Member:"} ${isAr ? editTarget.nameAr : editTarget.name}`
            : ""
        }
      >
        {editTarget ? (
          <form
            action={(fd) =>
              runSafe(async () => {
                await updateTeamMemberAction(fd);
                setEditTarget(null);
              })
            }
            className="space-y-3.5"
          >
            {formError ? (
              <ActionAlert type="error" message={formError} />
            ) : null}
            <input type="hidden" name="userId" value={editTarget.id} />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{isAr ? "المسمى بالعربية" : "Arabic Title"}</Label>
                <Input name="titleAr" defaultValue={editTarget.titleAr} required />
              </div>
              <div>
                <Label>{isAr ? "المسمى بالإنجليزية" : "English Title"}</Label>
                <Input name="title" defaultValue={editTarget.title} required />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label>{isAr ? "الدور" : "Role"}</Label>
                <Select name="role" defaultValue={editTarget.role}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>{isAr ? "الذراع" : "Arm"}</Label>
                <Select name="arm" defaultValue={editTarget.arm}>
                  {ARMS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>{isAr ? "التعاقد" : "Type"}</Label>
                <Select
                  name="employmentType"
                  defaultValue={editTarget.employmentType}
                >
                  {EMPLOYMENT_TYPES.map((e) => (
                    <option key={e} value={e}>
                      {e}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>
                  {isAr ? "التكلفة الشهرية (USD)" : "Monthly Cost (USD)"}
                </Label>
                <Input
                  name="monthlyCost"
                  type="number"
                  defaultValue={editTarget.monthlyCost ?? 0}
                  required
                />
              </div>
              <div>
                <Label>
                  {isAr ? "المشروع المرتبط (EIR)" : "Assigned Venture"}
                </Label>
                <Select
                  name="ventureId"
                  defaultValue={editTarget.ventureId ?? ""}
                >
                  <option value="">—</option>
                  {ventures.map((v) => (
                    <option key={v.id} value={v.id}>
                      {isAr ? v.nameAr : v.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                name="active"
                defaultChecked={editTarget.active}
                className="rounded"
              />
              {isAr ? "الحساب نشط" : "Account Active"}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditTarget(null)}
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

      {/* Request Leave Modal */}
      <Modal
        open={leaveModalOpen}
        onClose={() => setLeaveModalOpen(false)}
        title={isAr ? "تقديم طلب إجازة" : "Request Leave"}
      >
        <form
          action={(fd) =>
            runSafe(async () => {
              await createLeaveRequestAction(fd);
              setLeaveModalOpen(false);
            })
          }
          className="space-y-4"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div>
            <Label>{isAr ? "نوع الإجازة" : "Leave Type"}</Label>
            <Select name="type" defaultValue="ANNUAL">
              <option value="ANNUAL">{isAr ? "سنوية" : "Annual"}</option>
              <option value="SICK">{isAr ? "مرضية" : "Sick"}</option>
              <option value="UNPAID">{isAr ? "بدون أجر" : "Unpaid"}</option>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "من تاريخ" : "Start Date"}</Label>
              <Input name="startDate" type="date" required />
            </div>
            <div>
              <Label>{isAr ? "إلى تاريخ" : "End Date"}</Label>
              <Input name="endDate" type="date" required />
            </div>
          </div>
          <div>
            <Label>{isAr ? "السبب (اختياري)" : "Reason"}</Label>
            <Textarea name="reason" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveModalOpen(false)}
            >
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
