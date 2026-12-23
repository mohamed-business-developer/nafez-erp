"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  X,
  CreditCard,
  CalendarClock,
  Receipt,
  CheckSquare,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { KpiGrid, StatCard } from "@/components/ui/stat-card";
import { reviewExpenseAction } from "@/app/actions/finance";
import { reviewLeaveRequestAction } from "@/app/actions/team";
import { formatCurrency, formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";

interface ExpenseItem {
  id: string;
  title: string;
  description: string | null;
  amount: number;
  amountEgp?: number | null;
  currency: string;
  category: string;
  status: string;
  receiptRef: string | null;
  createdAt: Date;
  submitter: { name: string; nameAr: string; title: string };
  costCenter: { code: string; name: string; nameAr: string; type: string };
}

interface RecentExpense {
  id: string;
  title: string;
  amount: number;
  amountEgp?: number | null;
  currency: string;
  status: string;
  rejectionReason: string | null;
  submitter: { name: string; nameAr: string };
  costCenter: { code: string; name: string; nameAr: string };
  approvedBy: { name: string; nameAr: string } | null;
}

interface LeaveItem {
  id: string;
  type: string;
  startDate: Date;
  endDate: Date;
  days: number;
  reason: string | null;
  user: { name: string; nameAr: string; arm: string; leaveBalanceDays: number };
}

export function ApprovalsClient({
  lang,
  canExpenses,
  canLeaves,
  pendingExpenses,
  recentExpenses,
  pendingLeaves,
}: {
  lang: Lang;
  canExpenses: boolean;
  canLeaves: boolean;
  pendingExpenses: ExpenseItem[];
  recentExpenses: RecentExpense[];
  pendingLeaves: LeaveItem[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rejectTarget, setRejectTarget] = useState<ExpenseItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const isAr = lang === "ar";
  const t = dict[lang];

  const awaitingApprovalCount = pendingExpenses.filter(
    (e) => e.status === "PENDING"
  ).length;
  const awaitingPayoutCount = pendingExpenses.filter(
    (e) => e.status === "APPROVED"
  ).length;

  function handleExpenseDecision(
    expenseId: string,
    status: "APPROVED" | "REJECTED" | "PAID",
    rejectionReason?: string
  ) {
    startTransition(async () => {
      await reviewExpenseAction({ expenseId, status, rejectionReason });
      setRejectTarget(null);
      setRejectReason("");
      router.refresh();
    });
  }

  function handleLeaveDecision(
    leaveId: string,
    status: "APPROVED" | "REJECTED"
  ) {
    startTransition(async () => {
      await reviewLeaveRequestAction({ leaveId, status });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nafez HQ Governance"
        eyebrowTone="hq"
        title={isAr ? "مركز الموافقات المركزي" : "Unified Approvals Inbox"}
        subtitle={
          isAr
            ? "مراجعة واعتماد طلبات الصرف والإجازات وتأكيد التحويلات عبر Nafez Venture"
            : "Review, approve, reject with audit reason, or settle payouts across all arms"
        }
      />

      <KpiGrid columns={3}>
        <StatCard
          borderless
          label={isAr ? "مصروفات بانتظار القرار" : "Expenses Awaiting Approval"}
          value={awaitingApprovalCount}
          icon={<Receipt className="h-3.5 w-3.5" />}
          tone="amber"
        />
        <StatCard
          borderless
          label={isAr ? "معتمدة بانتظار الصرف" : "Approved Awaiting Payout"}
          value={awaitingPayoutCount}
          icon={<CreditCard className="h-3.5 w-3.5" />}
          tone="indigo"
        />
        <StatCard
          borderless
          label={isAr ? "إجازات بانتظار الاعتماد" : "Pending Leave Requests"}
          value={pendingLeaves.length}
          icon={<CheckSquare className="h-3.5 w-3.5" />}
          tone="emerald"
        />
      </KpiGrid>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Expense Approvals */}
        {canExpenses ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <CardTitle>
                    {isAr ? "طلبات الصرف والمستحقات" : "Expense & Payment Queue"}
                  </CardTitle>
                </div>
                <Badge variant="warning">{pendingExpenses.length}</Badge>
              </div>
              <CardDescription>
                {isAr
                  ? "طلبات بانتظار الاعتماد أو تأكيد التحويل المالي"
                  : "Requests awaiting approval or disbursement"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingExpenses.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  {t.common.noData}
                </p>
              ) : (
                pendingExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {exp.title}
                          </span>
                          <Badge
                            variant={
                              exp.status === "APPROVED" ? "primary" : "warning"
                            }
                          >
                            {
                              t.expenseStatuses[
                                exp.status as keyof typeof t.expenseStatuses
                              ]
                            }
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {isAr ? exp.submitter.nameAr : exp.submitter.name} •{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {exp.costCenter.code}
                          </span>{" "}
                          ({isAr ? exp.costCenter.nameAr : exp.costCenter.name})
                        </p>
                        {exp.description ? (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                            {exp.description}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-end shrink-0">
                        <div className="text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                          {formatCurrency(exp.amount, exp.currency, lang)}
                        </div>
                        {exp.amountEgp && exp.currency !== "EGP" ? (
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            ≈ {formatCurrency(exp.amountEgp, "EGP", lang)}
                          </div>
                        ) : null}
                        <div className="text-[11px] text-slate-400">
                          {exp.category}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-700/70">
                      <span className="text-[11px] text-slate-400 font-mono">
                        {exp.receiptRef
                          ? `#${exp.receiptRef}`
                          : formatDate(exp.createdAt, lang)}
                      </span>
                      <div className="flex items-center gap-2">
                        {exp.status === "PENDING" ? (
                          <>
                            <Button
                              size="sm"
                              variant="success"
                              disabled={isPending}
                              onClick={() =>
                                handleExpenseDecision(exp.id, "APPROVED")
                              }
                            >
                              <Check className="h-3.5 w-3.5" />
                              {t.common.approve}
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={isPending}
                              onClick={() => {
                                setRejectReason("");
                                setRejectTarget(exp);
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                              {t.common.reject}
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="accent"
                            disabled={isPending}
                            onClick={() => handleExpenseDecision(exp.id, "PAID")}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            {t.common.markPaid}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}

        {/* Leave Approvals */}
        {canLeaves ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <CardTitle>
                    {isAr ? "طلبات الإجازات المعلقة" : "Pending Leave Requests"}
                  </CardTitle>
                </div>
                <Badge variant="primary">{pendingLeaves.length}</Badge>
              </div>
              <CardDescription>
                {isAr
                  ? "اعتماد الإجازات السنوية والمرضية مع تحديث الرصيد تلقائياً"
                  : "Approve team PTO and auto-deduct annual balances"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {pendingLeaves.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  {t.common.noData}
                </p>
              ) : (
                pendingLeaves.map((leave) => (
                  <div
                    key={leave.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/50 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isAr ? leave.user.nameAr : leave.user.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatDate(leave.startDate, lang)} →{" "}
                          {formatDate(leave.endDate, lang)} •{" "}
                          <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                            {leave.days} {isAr ? "أيام" : "days"}
                          </span>
                        </div>
                        {leave.reason ? (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                            {leave.reason}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-end shrink-0">
                        <Badge variant="outline">{leave.type}</Badge>
                        <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          {isAr ? "الرصيد:" : "Bal:"}{" "}
                          {leave.user.leaveBalanceDays}d
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-700/70">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={isPending}
                        onClick={() => handleLeaveDecision(leave.id, "APPROVED")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        {t.common.approve}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isPending}
                        onClick={() => handleLeaveDecision(leave.id, "REJECTED")}
                      >
                        <X className="h-3.5 w-3.5" />
                        {t.common.reject}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* Recently Closed Expense Decisions */}
      {canExpenses && recentExpenses.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {isAr
                ? "أحدث القرارات المالية المنفذة"
                : "Recent Settled Decisions"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                    <th className="px-3 py-2.5 text-start font-bold">
                      {isAr ? "البند" : "Item"}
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
                      {isAr ? "الحالة" : "Status"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentExpenses.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {row.title}
                        </div>
                        {row.rejectionReason ? (
                          <div className="text-[11px] text-rose-600 dark:text-rose-400">
                            {row.rejectionReason}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400 font-mono">
                        {row.costCenter.code}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600 dark:text-slate-400">
                        {isAr ? row.submitter.nameAr : row.submitter.name}
                      </td>
                      <td className="px-3 py-2.5 text-end font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatCurrency(row.amount, row.currency, lang)}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge
                          dot
                          variant={row.status === "PAID" ? "success" : "danger"}
                        >
                          {
                            t.expenseStatuses[
                              row.status as keyof typeof t.expenseStatuses
                            ]
                          }
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2.5 md:hidden">
              {recentExpenses.map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 dark:bg-slate-800/40 p-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {row.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {row.costCenter.code} •{" "}
                      {isAr ? row.submitter.nameAr : row.submitter.name}
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="text-sm font-bold tabular-nums">
                      {formatCurrency(row.amount, row.currency, lang)}
                    </div>
                    <Badge
                      variant={row.status === "PAID" ? "success" : "danger"}
                      className="mt-1"
                    >
                      {
                        t.expenseStatuses[
                          row.status as keyof typeof t.expenseStatuses
                        ]
                      }
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Rejection Reason Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={
          rejectTarget
            ? `${isAr ? "رفض طلب الصرف:" : "Reject Expense:"} ${rejectTarget.title}`
            : ""
        }
      >
        {rejectTarget ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleExpenseDecision(rejectTarget.id, "REJECTED", rejectReason);
            }}
            className="space-y-4"
          >
            <div>
              <Label>
                {isAr ? "سبب الرفض (يُحفظ في سجل التدقيق)" : "Rejection Reason"}
              </Label>
              <Textarea
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder={
                  isAr
                    ? "مثال: خارج الميزانية المعتمدة لهذا الربع"
                    : "e.g. Missing invoice or out of Q4 budget scope"
                }
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRejectTarget(null)}
              >
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="danger" disabled={isPending}>
                {t.common.reject}
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}
