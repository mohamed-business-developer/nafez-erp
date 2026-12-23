import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { CURRENT_PERIOD } from "@/lib/constants";
import {
  canApproveLeaves,
  canManageTeam,
  canViewCompensation,
  getLeaveScopeWhere,
  sanitizeTeamMember,
} from "@/lib/rbac";
import { TeamClient } from "@/components/team/team-client";

export default async function TeamPage() {
  const [viewer, lang] = await Promise.all([requireSession(), getLang()]);

  const canManage = canManageTeam(viewer.role);
  const canSeeComp = canViewCompensation(viewer.role);
  const canReviewLeaves = canApproveLeaves(viewer.role);

  const userWhere =
    canManage
      ? {}
      : viewer.role === "STUDIO_LEAD"
        ? { arm: { in: ["STUDIO", "SHARED"] } }
        : viewer.role === "VENTURE_FOUNDER"
            ? viewer.ventureId
              ? {
                  OR: [
                    { id: viewer.id },
                    {
                      allocations: {
                        some: {
                          ventureId: viewer.ventureId,
                          periodLabel: CURRENT_PERIOD,
                        },
                      },
                    },
                  ],
                }
              : { id: viewer.id }
            : // TEAM_MEMBER sees same-arm colleagues (without private comp/PTO) + self
              {
                OR: [
                  { id: viewer.id },
                  {
                    active: true,
                    arm:
                      viewer.arm === "CAPITAL"
                        ? { in: ["CAPITAL", "SHARED"] }
                        : { in: ["STUDIO", "SHARED", "CORE"] },
                  },
                ],
              };

  const [users, leaves, onboardingTasks, ventures] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      include: {
        allocations: {
          where: {
            periodLabel: CURRENT_PERIOD,
            ...(viewer.role === "VENTURE_FOUNDER" && viewer.ventureId
              ? { ventureId: viewer.ventureId }
              : viewer.role === "TEAM_MEMBER"
                ? { userId: viewer.id }
                : {}),
          },
          include: {
            venture: { select: { id: true, name: true, nameAr: true } },
          },
        },
        assignments: {
          where: { effectiveTo: null },
          include: {
            legalEntity: { select: { code: true, name: true, nameAr: true } },
          },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
        },
      },
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
    }),
    prisma.leaveRequest.findMany({
      where: getLeaveScopeWhere(viewer),
      include: {
        user: { select: { name: true, nameAr: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.onboardingTask.findMany({
      where: canManage ? undefined : { userId: viewer.id },
      include: {
        user: { select: { id: true, name: true, nameAr: true } },
      },
      orderBy: [{ completed: "asc" }, { createdAt: "desc" }],
    }),
    canManage
      ? prisma.venture.findMany({
          select: { id: true, name: true, nameAr: true },
          orderBy: { name: "asc" },
        })
      : Promise.resolve([]),
  ]);

  const sanitizedMembers = users.map((u) => {
    const base = sanitizeTeamMember(u, viewer);
    const canSeePto = canReviewLeaves || u.id === viewer.id;
    return {
      ...base,
      leaveBalanceDays: canSeePto ? u.leaveBalanceDays : -1,
      payrollEntity: u.assignments[0]?.legalEntity ?? null,
    };
  });

  return (
    <TeamClient
      lang={lang}
      viewerId={viewer.id}
      canManage={canManage}
      canSeeComp={canSeeComp}
      isScopedView={!canManage}
      members={sanitizedMembers}
      leaves={leaves}
      onboardingTasks={onboardingTasks}
      ventures={ventures}
    />
  );
}
