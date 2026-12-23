import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Check,
  KeyRound,
  Lock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { dict } from "@/lib/i18n";
import { ROLES, type UserRole } from "@/lib/constants";
import {
  canApproveExpenses,
  canApproveLeaves,
  canExportReports,
  canManageStudio,
  canManageTeam,
  canSeeCostCenterBudgets,
  canViewAuditLog,
  canViewCompensation,
  canViewFullDirectory,
  canViewInvoices,
  canViewRestrictedDocs,
  getRoleScopeSummary,
} from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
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

interface PermissionCheckRow {
  key: string;
  labelAr: string;
  labelEn: string;
  detailAr: string;
  detailEn: string;
  allowed: boolean;
}

export default async function AccessControlPage() {
  const [viewer, lang] = await Promise.all([requireSession(), getLang()]);
  const isAr = lang === "ar";
  const t = dict[lang];
  const scope = getRoleScopeSummary(viewer.role, lang);
  const showFullMatrix =
    viewer.role === "FOUNDER" || viewer.role === "FINANCE_OPS";

  const [assignedVenture, legalEntities, featureFlags] = await Promise.all([
    viewer.ventureId
      ? prisma.venture.findUnique({
          where: { id: viewer.ventureId },
          select: { id: true, name: true, nameAr: true },
        })
      : Promise.resolve(null),
    prisma.legalEntity.findMany({
      orderBy: [{ entityType: "asc" }, { code: "asc" }],
    }),
    prisma.featureFlag.findMany({
      orderBy: { key: "asc" },
    }),
  ]);

  const myCapabilities: PermissionCheckRow[] = [
    {
      key: "comp",
      labelAr: "الرواتب وتكلفة الموظفين",
      labelEn: "Compensation & Payroll Runs",
      detailAr: canViewCompensation(viewer.role)
        ? "كامل الفريق ومسيرات الرواتب الشهرية"
        : "راتبك وتكاليفك محمية — ممنوع الاطلاع على رواتب الآخرين",
      detailEn: canViewCompensation(viewer.role)
        ? "Full payroll ledger & team costs"
        : "Comp data of colleagues is strictly redacted",
      allowed: canViewCompensation(viewer.role),
    },
    {
      key: "exp_approve",
      labelAr: "اعتماد وصرف المصروفات",
      labelEn: "Approve & Settle Expenses",
      detailAr: canApproveExpenses(viewer.role)
        ? "اعتماد، رفض أو تأكيد الدفع لكل المراكز"
        : viewer.role === "STUDIO_LEAD"
          ? "مراجعة مصروفات Nafez Studio ومشاريعه فقط"
          : "يمكنك تقديم ومتابعة طلبات الصرف الخاصة بك فقط",
      detailEn: canApproveExpenses(viewer.role)
        ? "Full company approval & disbursement"
        : "Scoped to submitting / viewing authorized claims only",
      allowed: canApproveExpenses(viewer.role),
    },
    {
      key: "budgets",
      labelAr: "ميزانيات مراكز التكلفة",
      labelEn: "Cost Center Budgets",
      detailAr: canSeeCostCenterBudgets(viewer.role)
        ? "مشاهدة الميزانيات المصرح بها لنطاقك"
        : "إخفاء الميزانيات الكلية للإدارة والأذرع",
      detailEn: canSeeCostCenterBudgets(viewer.role)
        ? "Visible for your authorized arm or venture"
        : "Hidden — personal expense ledger only",
      allowed: canSeeCostCenterBudgets(viewer.role),
    },
    {
      key: "invoices",
      labelAr: "فواتير الإيرادات (AR)",
      labelEn: "Revenue & Billing Invoices",
      detailAr: canViewInvoices(viewer.role)
        ? viewer.role === "STUDIO_LEAD"
          ? "فواتير Nafez Studio فقط"
          : "جميع فواتير الشركة"
        : "غير مصرح بعرض الفواتير التجارية",
      detailEn: canViewInvoices(viewer.role)
        ? "Visible for authorized arm(s)"
        : "Restricted to Finance & Studio Lead",
      allowed: canViewInvoices(viewer.role),
    },
    {
      key: "studio_manage",
      labelAr: "إدارة مشاريع وتوزيع Nafez Studio",
      labelEn: "Manage Studio Ventures & Squad",
      detailAr: canManageStudio(viewer.role)
        ? "إنشاء مشاريع، تعديل المراحل والميزانيات وتوزيع الساعات"
        : viewer.role === "VENTURE_FOUNDER"
          ? "عرض وتحديث معالم مشروعك فقط"
          : "عرض المشاريع المكلّف بها فقط بدون إطلاع على غيرها",
      detailEn: canManageStudio(viewer.role)
        ? "Full Studio pipeline & squad control"
        : "Read-only / scoped strictly to your assigned build(s)",
      allowed: canManageStudio(viewer.role),
    },
    {
      key: "leaves",
      labelAr: "اعتماد الإجازات ضمن النطاق",
      labelEn: "Approve Scoped Leave Requests",
      detailAr: canApproveLeaves(viewer.role)
        ? canApproveExpenses(viewer.role)
          ? "إجازات جميع أعضاء الشركة"
          : "إجازات أعضاء ذراعك التنظيمي فقط"
        : "تقديم ومتابعة إجازاتك الشخصية فقط",
      detailEn: canApproveLeaves(viewer.role)
        ? canApproveExpenses(viewer.role)
          ? "Company-wide PTO approvals"
          : "Scoped to your own arm's members only"
        : "Own PTO requests & balance only",
      allowed: canApproveLeaves(viewer.role),
    },
    {
      key: "docs_audit",
      labelAr: "الوثائق السرية وسجل التدقيق",
      labelEn: "Restricted Vault & Audit Log",
      detailAr: canViewAuditLog(viewer.role)
        ? "الوثائق السرية + سجل الحركات التنفيذي الكامل"
        : "الوثائق العامة المشتركة وملفاتك المرفوعة فقط",
      detailEn: canViewAuditLog(viewer.role)
        ? "Confidential docs & full system audit trail"
        : "Shared non-restricted docs & your own uploads",
      allowed: canViewRestrictedDocs(viewer.role),
    },
  ];

  const allowedCount = myCapabilities.filter((c) => c.allowed).length;

  const roleLabels: { role: UserRole; label: string }[] = ROLES.map((r) => ({
    role: r,
    label: t.roles[r as keyof typeof t.roles],
  }));

  const matrixRows: {
    moduleAr: string;
    moduleEn: string;
    check: (role: UserRole) => string;
  }[] = [
    {
      moduleAr: "الرواتب والتكاليف",
      moduleEn: "Payroll & Salaries",
      check: (r) => (canViewCompensation(r) ? "Full" : "Hidden"),
    },
    {
      moduleAr: "المصروفات والمراكز",
      moduleEn: "Expenses & Centers",
      check: (r) =>
        canApproveExpenses(r)
          ? "Full + Approve"
          : r === "STUDIO_LEAD"
            ? "Studio / Ventures"
            : r === "VENTURE_FOUNDER"
              ? "Own Venture"
              : "Own Only",
    },
    {
      moduleAr: "فواتير الإيرادات",
      moduleEn: "External Invoices",
      check: (r) =>
        canApproveExpenses(r)
          ? "HQ & Studio (External)"
          : r === "STUDIO_LEAD"
            ? "Studio External Only"
            : "Hidden",
    },
    {
      moduleAr: "Nafez Studio",
      moduleEn: "Nafez Studio Builds",
      check: (r) =>
        canManageStudio(r)
          ? "Full Manage (20–40%)"
          : r === "FINANCE_OPS"
            ? "Read + Cost Audit"
            : r === "VENTURE_FOUNDER"
              ? "Own Venture + OKRs"
              : "Assigned Only (No Budgets)",
    },
    {
      moduleAr: "الفريق والإجازات",
      moduleEn: "People & PTO",
      check: (r) =>
        canManageTeam(r)
          ? "Full HR"
          : canViewFullDirectory(r)
            ? "Studio + Shared Leaves"
            : r === "VENTURE_FOUNDER"
              ? "Venture Squad Only"
              : "Own PTO / Directory",
    },
    {
      moduleAr: "الخزينة والتدقيق",
      moduleEn: "Vault & Audit",
      check: (r) =>
        canViewAuditLog(r)
          ? "Full + Audit Log"
          : r === "VENTURE_FOUNDER"
            ? "Shared + Self"
            : "Arm Non-Restricted",
    },
    {
      moduleAr: "التصدير (CSV)",
      moduleEn: "CSV Exports",
      check: (r) =>
        canExportReports(r)
          ? canApproveExpenses(r)
            ? "Full Export"
            : "Scoped Export"
          : "Blocked",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="RBAC & Data Isolation"
        eyebrowTone="hq"
        title={isAr ? "نطاق صلاحياتك وحوكمة الوصول" : "Role Scope & Access Control"}
        subtitle={
          isAr
            ? "عزل تلقائي للبيانات حسب الدور لضمان عدم اطلاع أي عضو على معلومات خارج نطاق عمله"
            : "Row-level isolation & explicit module governance tailored to every Nafez Venture role"
        }
        actions={
          canManageTeam(viewer.role) ? (
            <Link
              href="/team"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Users className="h-3.5 w-3.5" />
              {isAr ? "إدارة أدوار الفريق" : "Manage Member Roles"}
            </Link>
          ) : null
        }
      />

      <KpiGrid columns={4}>
        <StatCard
          borderless
          label={isAr ? "الدور الوظيفي الحالي" : "Active Role"}
          value={t.roles[viewer.role as keyof typeof t.roles] ?? viewer.role}
          meta={viewer.email}
          icon={<KeyRound className="h-3.5 w-3.5" />}
          tone="indigo"
        />
        <StatCard
          borderless
          label={isAr ? "الذراع التنظيمي" : "Assigned Arm"}
          value={t.arms[viewer.arm as keyof typeof t.arms] ?? viewer.arm}
          meta={scope.badge}
          icon={<ShieldCheck className="h-3.5 w-3.5" />}
          tone="emerald"
        />
        <StatCard
          borderless
          label={isAr ? "ربط الشركة الناشئة" : "Venture Binding"}
          value={
            assignedVenture
              ? isAr
                ? assignedVenture.nameAr
                : assignedVenture.name
              : isAr
                ? "غير مرتبط بمشروع منفرد"
                : "Global / Multi-Arm"
          }
          meta={
            assignedVenture
              ? isAr
                ? "معزول في هذا المشروع"
                : "Strictly isolated to this venture"
              : viewer.role
          }
          tone="violet"
        />
        <StatCard
          borderless
          label={isAr ? "نطاق الصلاحيات النشطة" : "Privilege Scope"}
          value={`${allowedCount} / ${myCapabilities.length}`}
          meta={isAr ? "وحدة صلاحية مفعلة" : "core permissions enabled"}
          tone="amber"
        />
      </KpiGrid>

      {/* Personal Role Scope Matrix */}
      <Card>
        <CardHeader>
          <CardTitle>
            {isAr
              ? "تفصيل ما يمكنك رؤيته وإدارته (نطاق العزل الفعلي)"
              : "Your Effective Access & Isolation Rules"}
          </CardTitle>
          <CardDescription>{scope.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {myCapabilities.map((cap) => (
            <div
              key={cap.key}
              className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {cap.allowed ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  ) : (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <Lock className="h-3 w-3" />
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? cap.labelAr : cap.labelEn}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {isAr ? cap.detailAr : cap.detailEn}
                </p>
              </div>
              <Badge dot variant={cap.allowed ? "success" : "default"}>
                {cap.allowed
                  ? isAr
                    ? "مصرّح"
                    : "Allowed"
                  : isAr
                    ? "معزول"
                    : "Restricted"}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Entities & Confirmed Governance Feature Locks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <CardTitle>
                {isAr
                  ? "الكيانات القانونية المعتمدة (Multi-Entity)"
                  : "Registered Legal Entities (Day-1 Multi-Entity)"}
              </CardTitle>
            </div>
            <CardDescription>
              {isAr
                ? "الكيان المصري التشغيلي (EGP محلي / USD مجمّع) والشركات المنبثقة"
                : "Egyptian HQ entity (EGP statutory ledger / USD consolidated reporting) & Venture SPVs"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {legalEntities.map((ent) => (
              <div
                key={ent.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? ent.nameAr : ent.name}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    <span className="font-mono">{ent.code}</span> •{" "}
                    {ent.jurisdiction} • {ent.functionalCurrency} →{" "}
                    {ent.reportingCurrency}
                    {showFullMatrix && ent.taxRegNo
                      ? ` • RIN: ${ent.taxRegNo}`
                      : ""}
                  </div>
                </div>
                <Badge
                  variant={
                    ent.entityType === "HQ_OPERATING" ? "primary" : "studio"
                  }
                >
                  {ent.entityType}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <CardTitle>
                {isAr
                  ? "سياسات تشغيل Nafez Venture (Venture Builder)"
                  : "Nafez Venture Builder Operational Policies"}
              </CardTitle>
            </div>
            <CardDescription>
              {isAr
                ? "قواعد البناء بنموذج الحصص (20%–40%) وتصدير قيود المحاسب القانوني"
                : "Equity-only build rules (20%–40%), actual payroll recharge & CPA GL / ETA export policy"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {featureFlags.map((ff) => (
              <div
                key={ff.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {isAr ? ff.labelAr : ff.label}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {isAr ? ff.descriptionAr : ff.description}
                  </p>
                </div>
                <Badge dot variant={ff.enabled ? "success" : "warning"}>
                  {ff.enabled
                    ? isAr
                      ? "مفعّل"
                      : "Active"
                    : isAr
                      ? "مقفل / معطل"
                      : "Locked"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Mandatory Legal & Accounting Review Notice (Founders & Finance Ops) */}
      {showFullMatrix ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-slate-100">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            {isAr
              ? "بنود المراجعة القانونية والمحاسبية لعمليات باني الشركات (Venture Builder)"
              : "Legal & Accounting Review Checkpoints (Venture Builder Ops)"}
          </div>
          <ul className="mt-1.5 list-disc space-y-1 ps-5 text-[11px]">
            <li>
              {isAr
                ? "مراجعة المستشار القانوني: هيكلة تعدد الكيانات وفصل شركات Spin-Out (الذ.م.م) ومطابقة انتقال الموظفين بالتأمينات وقانون العمل."
                : "[Needs legal review] Multi-entity SPV ring-fencing, equity-only build agreements (20%–40%), and Egyptian Labor Law / NOSI employer transfer at Spin-Out."}
            </li>
            <li>
              {isAr
                ? "تأكيد المحاسب القانوني (مصر): حسم إصدار الفواتير الضريبية عبر منظومة ETA مباشرةً مقابل الاكتفاء بملف CPA GL Export."
                : "[Confirm with accountant] Direct Egypt ETA e-invoicing token submission vs. external CPA filing via GL export (/api/export/gl)."}
            </li>
          </ul>
        </div>
      ) : null}

      {/* Full Company-Wide RBAC Matrix — ONLY Founders & Finance Ops */}
      {showFullMatrix ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {isAr
                ? "مصفوفة الصلاحيات المؤسسية الكاملة (5 أدوار Venture Builder)"
                : "Company-Wide Venture Builder 5-Role RBAC Matrix"}
            </CardTitle>
            <CardDescription>
              {isAr
                ? "مرئية فقط للمؤسسين والمالية لمراجعة الفصل التام بين الأدوار"
                : "Executive oversight of row-level isolation across all Nafez Venture roles"}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/90 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <th className="px-4 py-2.5 text-start font-bold">
                    {isAr ? "الوحدة / البيانات" : "Module / Domain"}
                  </th>
                  {roleLabels.map((rl) => (
                    <th key={rl.role} className="px-3 py-2.5 text-start font-bold">
                      {rl.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {matrixRows.map((row) => (
                  <tr
                    key={row.moduleEn}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5 font-bold text-slate-900 dark:text-slate-100">
                      {isAr ? row.moduleAr : row.moduleEn}
                    </td>
                    {roleLabels.map((rl) => {
                      const val = row.check(rl.role);
                      const isBlocked = val === "Hidden" || val === "Blocked";
                      const isFull =
                        val.startsWith("Full") || val === "All Arms";
                      return (
                        <td key={rl.role} className="px-3 py-2.5">
                          <Badge
                            variant={
                              isBlocked
                                ? "default"
                                : isFull
                                  ? "success"
                                  : "primary"
                            }
                          >
                            {val}
                          </Badge>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
