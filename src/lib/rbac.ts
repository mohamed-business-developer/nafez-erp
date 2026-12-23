import type { UserRole } from "./constants";

export interface SessionViewer {
  id: string;
  email: string;
  name: string;
  nameAr: string;
  role: string;
  arm: string;
  ventureId: string | null;
}

const isRoleIn = (role: string, allowed: readonly UserRole[]) =>
  allowed.includes(role as UserRole);

/* ── Core Role Predicates ───────────────────────────────────────────────── */

export function canViewCompensation(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canManageTeam(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canViewFullDirectory(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS", "STUDIO_LEAD"]);
}

export function canManageFinanceOps(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canApproveExpenses(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canApproveLeaves(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS", "STUDIO_LEAD"]);
}

export function canManageStudio(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "STUDIO_LEAD"]);
}

export function canViewStudio(role: string): boolean {
  return isRoleIn(role, [
    "FOUNDER",
    "FINANCE_OPS",
    "STUDIO_LEAD",
    "TEAM_MEMBER",
    "VENTURE_FOUNDER",
  ]);
}

export function canViewInvoices(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS", "STUDIO_LEAD"]);
}

export function canViewRestrictedDocs(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canViewAuditLog(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS"]);
}

export function canExportReports(role: string): boolean {
  return isRoleIn(role, ["FOUNDER", "FINANCE_OPS", "STUDIO_LEAD"]);
}

/* ── Row-Level Scope Helpers (Single Source of Truth) ───────────────────── */

export function getExpenseScopeWhere(viewer: SessionViewer) {
  if (canApproveExpenses(viewer.role)) {
    return {};
  }
  if (viewer.role === "STUDIO_LEAD") {
    return {
      OR: [
        { costCenter: { type: { in: ["STUDIO", "VENTURE"] } } },
        { submitterId: viewer.id },
      ],
    };
  }
  if (viewer.role === "VENTURE_FOUNDER") {
    return viewer.ventureId
      ? { costCenter: { venture: { id: viewer.ventureId } } }
      : { submitterId: viewer.id };
  }
  return { submitterId: viewer.id };
}

export function getCostCenterScopeWhere(viewer: SessionViewer) {
  if (canApproveExpenses(viewer.role)) {
    return {};
  }
  if (viewer.role === "STUDIO_LEAD") {
    return { type: { in: ["STUDIO", "VENTURE"] } };
  }
  if (viewer.role === "VENTURE_FOUNDER") {
    return viewer.ventureId
      ? { venture: { id: viewer.ventureId } }
      : { id: "__none__" };
  }
  // TEAM_MEMBER: only allowed to select work cost centers matching Studio / Venture ops
  return { type: { in: ["STUDIO", "VENTURE"] } };
}

export function canSeeCostCenterBudgets(role: string): boolean {
  return isRoleIn(role, [
    "FOUNDER",
    "FINANCE_OPS",
    "STUDIO_LEAD",
    "VENTURE_FOUNDER",
  ]);
}

export function getInvoiceScopeWhere(viewer: SessionViewer) {
  if (canApproveExpenses(viewer.role)) {
    return {};
  }
  if (viewer.role === "STUDIO_LEAD") {
    return { arm: "STUDIO" };
  }
  return { id: "__none__" };
}

export function getAllowedInvoiceArms(role: string): ("CORE" | "STUDIO")[] {
  if (canApproveExpenses(role)) return ["CORE", "STUDIO"];
  if (role === "STUDIO_LEAD") return ["STUDIO"];
  return [];
}

export function getLeaveScopeWhere(viewer: SessionViewer) {
  if (canApproveExpenses(viewer.role)) {
    return {};
  }
  if (viewer.role === "STUDIO_LEAD") {
    return {
      OR: [
        { userId: viewer.id },
        { user: { arm: { in: ["STUDIO", "SHARED"] }, role: { not: "FOUNDER" } } },
      ],
    };
  }
  return { userId: viewer.id };
}

export function canApproveSpecificLeave(
  viewer: SessionViewer,
  targetArm: string,
  targetRole: string
): boolean {
  if (canApproveExpenses(viewer.role)) return true;
  if (targetRole === "FOUNDER") return false;
  if (viewer.role === "STUDIO_LEAD") {
    return targetArm === "STUDIO" || targetArm === "SHARED";
  }
  return false;
}

export function getVentureScopeWhere(
  viewer: SessionViewer,
  allocatedVentureIds: string[] = []
) {
  if (
    canApproveExpenses(viewer.role) ||
    viewer.role === "STUDIO_LEAD"
  ) {
    return {};
  }
  if (viewer.role === "VENTURE_FOUNDER") {
    return viewer.ventureId ? { id: viewer.ventureId } : { id: "__none__" };
  }
  // TEAM_MEMBER: strictly ventures led by them or allocated to them
  return allocatedVentureIds.length > 0
    ? { OR: [{ id: { in: allocatedVentureIds } }, { leadId: viewer.id }] }
    : { leadId: viewer.id };
}

export function canAccessVenture(
  viewer: SessionViewer,
  venture: { id: string; stage: string; leadId: string | null },
  isAllocated: boolean
): boolean {
  if (canApproveExpenses(viewer.role) || viewer.role === "STUDIO_LEAD") {
    return true;
  }
  if (viewer.role === "VENTURE_FOUNDER") {
    return viewer.ventureId === venture.id;
  }
  if (viewer.role === "TEAM_MEMBER") {
    return isAllocated || venture.leadId === viewer.id;
  }
  return false;
}

export function getDocumentScopeWhere(viewer: SessionViewer) {
  if (canApproveExpenses(viewer.role)) {
    return {};
  }
  if (viewer.role === "STUDIO_LEAD") {
    return {
      OR: [
        { restricted: false, arm: { in: ["STUDIO", "SHARED", "CORE"] } },
        { uploadedById: viewer.id },
      ],
    };
  }
  if (viewer.role === "VENTURE_FOUNDER") {
    return {
      OR: [
        { restricted: false, arm: "SHARED" },
        { uploadedById: viewer.id },
      ],
    };
  }
  // TEAM_MEMBER: only shared + studio non-restricted docs + self uploads
  return {
    OR: [
      { restricted: false, arm: { in: ["SHARED", "STUDIO"] } },
      { uploadedById: viewer.id },
    ],
  };
}

export function getAllowedDocumentArms(role: string): ("CORE" | "STUDIO" | "SHARED")[] {
  if (canApproveExpenses(role)) return ["CORE", "STUDIO", "SHARED"];
  if (role === "STUDIO_LEAD") return ["STUDIO", "SHARED"];
  return ["SHARED"];
}

export function sanitizeTeamMember<
  T extends { id: string; monthlyCost: number; leaveBalanceDays?: number }
>(
  member: T,
  viewer: SessionViewer
): Omit<T, "monthlyCost"> & { monthlyCost: number | null } {
  if (canViewCompensation(viewer.role) || viewer.id === member.id) {
    return member;
  }
  return {
    ...member,
    monthlyCost: null,
  };
}

export function getRoleScopeSummary(role: string, lang: "ar" | "en") {
  const isAr = lang === "ar";
  switch (role as UserRole) {
    case "FOUNDER":
      return {
        badge: isAr ? "وصول تنفيذي كامل" : "Full Executive Access",
        description: isAr
          ? "صلاحية كاملة على Nafez HQ وNafez Studio، الرواتب، الميزانيات، تأسيس الشركات المنبثقة وسجل التدقيق."
          : "Unrestricted control across Nafez HQ, Nafez Studio builds, centralized EGP/USD payroll, spin-outs & Audit Log.",
      };
    case "FINANCE_OPS":
      return {
        badge: isAr ? "المالية والعمليات والشؤون البشرية" : "Finance, Payroll & People Scope",
        description: isAr
          ? "إدارة المصروفات، الرواتب المركزية، إعادة التحميل، الفواتير الخارجية، تصدير المحاسب والفريق."
          : "Full EGP/USD Financial Ops, Payroll & Recharges, External Invoicing, CPA GL Export, Team & Approvals.",
      };
    case "STUDIO_LEAD":
      return {
        badge: isAr ? "نطاق Nafez Studio فقط" : "Nafez Studio Scope",
        description: isAr
          ? "إدارة مسار الشركات الناشئة وتوزيع وقت الفريق وميزانيات المشاريع (20%–40% حصص)؛ بدون بيانات الرواتب الخاصة."
          : "Full Venture Studio pipeline, squad time allocation, venture budgets & equity (20–40%); HQ payroll salaries are redacted.",
      };
    case "TEAM_MEMBER":
      return {
        badge: isAr ? "نطاق شخصي مقيد" : "Personal Builder Scope",
        description: isAr
          ? "المشاريع المكلّف بها فقط، طلبات الصرف وإجازاتك الشخصية ومهامك؛ بدون ميزانيات الشركات أو رواتب الآخرين."
          : "Assigned Studio ventures, personal expense claims, PTO & tasks only; venture equity & colleague salaries are restricted.",
      };
    case "VENTURE_FOUNDER":
      return {
        badge: isAr ? "نطاق مشروعك فقط (EIR)" : "Assigned Venture Scope (EIR)",
        description: isAr
          ? "بيانات ومعالم وفريق ومصروفات شركتك الناشئة المعينة فقط؛ معزول تماماً عن باقي المشاريع وإدارة HQ."
          : "Isolated strictly to your assigned venture's milestones, squad, cap table & spend; HQ payroll & other startups hidden.",
      };
    default:
      return {
        badge: isAr ? "صلاحية قياسية" : "Scoped Access",
        description: isAr
          ? "عرض البيانات المصرح بها لدورك فقط."
          : "Restricted to role-authorized records.",
      };
  }
}
