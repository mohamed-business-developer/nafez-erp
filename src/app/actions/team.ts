"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireActionSession } from "@/lib/auth";
import {
  canApproveLeaves,
  canApproveSpecificLeave,
  canManageTeam,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { notifyRoles } from "@/lib/notifications";
import { ARMS, EMPLOYMENT_TYPES, ROLES } from "@/lib/constants";

const createMemberSchema = z.object({
  name: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  email: z.string().email(),
  title: z.string().min(2).max(120),
  titleAr: z.string().min(2).max(120),
  role: z.enum(ROLES),
  arm: z.enum(ARMS),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  monthlyCost: z.coerce.number().nonnegative().default(0),
  ventureId: z.string().optional(),
  password: z.string().min(6).default("nafez123"),
});

export async function createTeamMemberAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageTeam(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Finance & Ops can add team members."
    );
  }

  const rawVentureId = String(formData.get("ventureId") ?? "").trim();

  const parsed = createMemberSchema.parse({
    name: formData.get("name"),
    nameAr: formData.get("nameAr"),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    title: formData.get("title"),
    titleAr: formData.get("titleAr"),
    role: formData.get("role"),
    arm: formData.get("arm"),
    employmentType: formData.get("employmentType"),
    monthlyCost: formData.get("monthlyCost") || 0,
    ventureId: rawVentureId || undefined,
    password: formData.get("password") || "nafez123",
  });

  const passwordHash = await bcrypt.hash(parsed.password, 10);

  const member = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: parsed.email,
        passwordHash,
        name: parsed.name,
        nameAr: parsed.nameAr,
        title: parsed.title,
        titleAr: parsed.titleAr,
        role: parsed.role,
        arm: parsed.arm,
        employmentType: parsed.employmentType,
        monthlyCost: parsed.monthlyCost,
        ventureId: parsed.role === "VENTURE_FOUNDER" ? parsed.ventureId ?? null : null,
        onboarded: false,
      },
    });

    const hqEntity = await tx.legalEntity.findFirst({
      where: { entityType: "HQ_OPERATING", active: true },
      select: { id: true },
    });

    if (hqEntity) {
      await tx.employmentAssignment.create({
        data: {
          userId: created.id,
          legalEntityId: hqEntity.id,
          effectiveFrom: new Date(),
          monthlyCostUsd: parsed.monthlyCost,
          monthlyCostEgp: parsed.monthlyCost * 50,
          transferReason: "INITIAL_HIRE",
          notes: "Centrally employed by Nafez HQ (LLC — Egypt)",
        },
      });
    }

    await tx.onboardingTask.createMany({
      data: [
        {
          userId: created.id,
          title: "Sign employment / contractor agreement & NDA",
          titleAr: "توقيع عقد العمل واتفاقية السرية",
          category: "LEGAL",
        },
        {
          userId: created.id,
          title: "Provision Workspace email, Notion & Slack",
          titleAr: "تفعيل البريد المؤسسي وأدوات العمل",
          category: "ACCESS",
        },
        {
          userId: created.id,
          title: "Nafez Venture Builder & Spin-Out Playbook orientation",
          titleAr: "جلسة تعريفية بنموذج عمل Nafez Studio وبناء الشركات",
          category: "ORIENTATION",
        },
      ],
    });

    return created;
  });

  await recordAuditLog({
    actorId: session.id,
    action: "TEAM_MEMBER_ADDED",
    entityType: "User",
    entityId: member.id,
    summary: `Onboarded ${member.name} (${member.role} / ${member.arm})`,
  });

  revalidatePath("/team");
  revalidatePath("/studio");
  revalidatePath("/");
}

const updateMemberSchema = z.object({
  userId: z.string().min(1),
  title: z.string().min(2).max(120),
  titleAr: z.string().min(2).max(120),
  role: z.enum(ROLES),
  arm: z.enum(ARMS),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  monthlyCost: z.coerce.number().nonnegative(),
  active: z.boolean(),
  ventureId: z.string().optional(),
});

export async function updateTeamMemberAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageTeam(session.role)) {
    throw new Error("Forbidden");
  }

  const rawVentureId = String(formData.get("ventureId") ?? "").trim();

  const parsed = updateMemberSchema.parse({
    userId: formData.get("userId"),
    title: formData.get("title"),
    titleAr: formData.get("titleAr"),
    role: formData.get("role"),
    arm: formData.get("arm"),
    employmentType: formData.get("employmentType"),
    monthlyCost: formData.get("monthlyCost"),
    active: formData.get("active") === "on",
    ventureId: rawVentureId || undefined,
  });

  const updated = await prisma.user.update({
    where: { id: parsed.userId },
    data: {
      title: parsed.title,
      titleAr: parsed.titleAr,
      role: parsed.role,
      arm: parsed.arm,
      employmentType: parsed.employmentType,
      monthlyCost: parsed.monthlyCost,
      active: parsed.active,
      ventureId: parsed.role === "VENTURE_FOUNDER" ? parsed.ventureId ?? null : null,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "TEAM_MEMBER_UPDATED",
    entityType: "User",
    entityId: updated.id,
    summary: `Updated ${updated.name} (${updated.role} / ${updated.arm}, $${updated.monthlyCost}/mo)`,
  });

  revalidatePath("/team");
  revalidatePath("/studio");
  revalidatePath("/finance");
  revalidatePath("/");
}

const createLeaveSchema = z.object({
  type: z.enum(["ANNUAL", "SICK", "UNPAID"]),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  reason: z.string().max(400).optional(),
});

export async function createLeaveRequestAction(formData: FormData) {
  const session = await requireActionSession();

  const parsed = createLeaveSchema.parse({
    type: formData.get("type"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason") || undefined,
  });

  const start = new Date(parsed.startDate);
  const end = new Date(parsed.endDate);
  if (end < start) {
    throw new Error("End date must be on or after start date.");
  }
  const diffMs = end.getTime() - start.getTime();
  const days = Math.max(1, Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1);

  const leave = await prisma.leaveRequest.create({
    data: {
      userId: session.id,
      type: parsed.type,
      startDate: start,
      endDate: end,
      days,
      reason: parsed.reason,
      status: "PENDING",
    },
  });

  const notifyTargets: ("FOUNDER" | "FINANCE_OPS" | "STUDIO_LEAD")[] = [
    "FOUNDER",
    "FINANCE_OPS",
    "STUDIO_LEAD",
  ];

  await Promise.all([
    recordAuditLog({
      actorId: session.id,
      action: "LEAVE_REQUESTED",
      entityType: "LeaveRequest",
      entityId: leave.id,
      summary: `Requested ${days} day(s) ${parsed.type} leave`,
    }),
    notifyRoles(notifyTargets, {
      title: `Leave Request: ${session.name} (${days}d)`,
      titleAr: `طلب إجازة جديد من ${session.nameAr} (${days} أيام)`,
      body: `${parsed.type} leave from ${parsed.startDate} to ${parsed.endDate}.`,
      href: "/approvals",
      category: "APPROVAL",
      excludeUserId: session.id,
    }),
  ]);

  revalidatePath("/team");
  revalidatePath("/approvals");
  revalidatePath("/");
}

export async function reviewLeaveRequestAction(input: {
  leaveId: string;
  status: "APPROVED" | "REJECTED";
}) {
  const session = await requireActionSession();
  if (!canApproveLeaves(session.role)) {
    throw new Error("Forbidden");
  }

  await prisma.$transaction(async (tx) => {
    const leave = await tx.leaveRequest.findUnique({
      where: { id: input.leaveId },
      include: { user: { select: { arm: true, role: true } } },
    });
    if (!leave || leave.status !== "PENDING") {
      throw new Error("Leave request not pending or not found");
    }
    if (!canApproveSpecificLeave(session, leave.user.arm, leave.user.role)) {
      throw new Error(
        "Forbidden: You can only review leave requests for members in your arm."
      );
    }

    await tx.leaveRequest.update({
      where: { id: input.leaveId },
      data: {
        status: input.status,
        reviewedById: session.id,
        reviewedAt: new Date(),
      },
    });

    if (input.status === "APPROVED" && leave.type === "ANNUAL") {
      await tx.user.update({
        where: { id: leave.userId },
        data: {
          leaveBalanceDays: { decrement: leave.days },
        },
      });
    }
  });

  await recordAuditLog({
    actorId: session.id,
    action: `LEAVE_${input.status}`,
    entityType: "LeaveRequest",
    entityId: input.leaveId,
    summary: `Marked leave request ${input.leaveId} as ${input.status}`,
  });

  revalidatePath("/team");
  revalidatePath("/approvals");
  revalidatePath("/");
}

export async function toggleOnboardingTaskAction(taskId: string) {
  const session = await requireActionSession();
  const task = await prisma.onboardingTask.findUnique({ where: { id: taskId } });
  if (!task) throw new Error("Task not found");
  if (!canManageTeam(session.role) && task.userId !== session.id) {
    throw new Error("Forbidden");
  }

  const nextState = !task.completed;
  await prisma.onboardingTask.update({
    where: { id: taskId },
    data: { completed: nextState },
  });

  const remaining = await prisma.onboardingTask.count({
    where: { userId: task.userId, completed: false },
  });
  await prisma.user.update({
    where: { id: task.userId },
    data: { onboarded: remaining === 0 },
  });

  revalidatePath("/team");
}
