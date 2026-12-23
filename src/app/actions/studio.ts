"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireActionSession } from "@/lib/auth";
import {
  canAccessVenture,
  canApproveExpenses,
  canManageStudio,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { notifyRoles } from "@/lib/notifications";
import {
  validateCapTableSum,
  validateStudioEquityRange,
} from "@/lib/finance-calc";
import {
  CAP_HOLDER_TYPES,
  CURRENT_PERIOD,
  MILESTONE_STATUSES,
  SHARED_SERVICE_CATEGORIES,
  VENTURE_STAGES,
} from "@/lib/constants";

const createVentureSchema = z.object({
  name: z.string().min(2).max(120),
  nameAr: z.string().min(2).max(120),
  sector: z.string().min(2).max(120),
  stage: z.enum(VENTURE_STAGES).default("IDEA"),
  thesis: z.string().min(4).max(600),
  allocatedBudget: z.coerce.number().nonnegative().default(15000),
  monthlyBudget: z.coerce.number().nonnegative().default(5000),
  studioEquityPct: z.coerce.number().min(0).max(100).default(30),
  targetLaunch: z.string().max(40).optional(),
  leadId: z.string().optional(),
});

export async function createVentureAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Studio Lead can create ventures."
    );
  }

  const parsed = createVentureSchema.parse({
    name: formData.get("name"),
    nameAr: formData.get("nameAr"),
    sector: formData.get("sector"),
    stage: formData.get("stage") || "IDEA",
    thesis: formData.get("thesis"),
    allocatedBudget: formData.get("allocatedBudget") || 15000,
    monthlyBudget: formData.get("monthlyBudget") || 5000,
    studioEquityPct: formData.get("studioEquityPct") || 30,
    targetLaunch: formData.get("targetLaunch") || undefined,
    leadId: formData.get("leadId") || undefined,
  });

  const equityCheck = validateStudioEquityRange(parsed.studioEquityPct);
  if (!equityCheck.valid) {
    throw new Error(
      `Studio equity must stay within ${equityCheck.min}%–${equityCheck.max}% under Phase 1 equity-only build economics (received ${equityCheck.pct}%).`
    );
  }

  const hqEntity = await prisma.legalEntity.findFirst({
    where: { entityType: "HQ_OPERATING", active: true },
    select: { id: true },
  });

  const slugBase = parsed.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  const slug = `${slugBase || "venture"}-${suffix}`;
  const code = `VNT-${(slugBase || "NEW").toUpperCase().slice(0, 8)}-${suffix.toUpperCase()}`;

  const venture = await prisma.$transaction(async (tx) => {
    const cc = await tx.costCenter.create({
      data: {
        code,
        name: `Venture: ${parsed.name}`,
        nameAr: `مشروع: ${parsed.nameAr}`,
        type: "VENTURE",
        monthlyBudget: parsed.monthlyBudget,
        entityId: hqEntity?.id ?? null,
      },
    });

    const created = await tx.venture.create({
      data: {
        name: parsed.name,
        nameAr: parsed.nameAr,
        slug,
        sector: parsed.sector,
        stage: parsed.stage,
        thesis: parsed.thesis,
        allocatedBudget: parsed.allocatedBudget,
        buildBudgetCapUsd: parsed.allocatedBudget,
        studioEquityPct: parsed.studioEquityPct,
        billingModel: "EQUITY_ONLY",
        operatingEntityId: hqEntity?.id ?? null,
        targetLaunch: parsed.targetLaunch,
        leadId: parsed.leadId || session.id,
        costCenterId: cc.id,
      },
    });

    if (parsed.studioEquityPct > 0) {
      await tx.capTableEntry.create({
        data: {
          ventureId: created.id,
          holderName: "Nafez Venture (Studio)",
          holderType: "NAFEZ_STUDIO",
          shares: Math.round(parsed.studioEquityPct * 100000),
          ownershipPct: parsed.studioEquityPct,
          roundLabel: "Studio Formation",
        },
      });
    }

    return created;
  });

  await recordAuditLog({
    actorId: session.id,
    action: "VENTURE_CREATED",
    entityType: "Venture",
    entityId: venture.id,
    summary: `Created Studio venture "${venture.name}" (${venture.stage})`,
  });

  revalidatePath("/studio");
  revalidatePath("/finance");
  revalidatePath("/");
}

const updateVentureDetailsSchema = z.object({
  ventureId: z.string().min(1),
  sector: z.string().min(2).max(120),
  allocatedBudget: z.coerce.number().nonnegative(),
  monthlyBudget: z.coerce.number().nonnegative(),
  studioEquityPct: z.coerce.number().min(0).max(100),
  targetLaunch: z.string().max(40).optional(),
  leadId: z.string().optional(),
});

export async function updateVentureDetailsAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const parsed = updateVentureDetailsSchema.parse({
    ventureId: formData.get("ventureId"),
    sector: formData.get("sector"),
    allocatedBudget: formData.get("allocatedBudget"),
    monthlyBudget: formData.get("monthlyBudget"),
    studioEquityPct: formData.get("studioEquityPct"),
    targetLaunch: formData.get("targetLaunch") || undefined,
    leadId: formData.get("leadId") || undefined,
  });

  const equityCheck = validateStudioEquityRange(parsed.studioEquityPct);
  if (!equityCheck.valid) {
    throw new Error(
      `Studio equity must stay within ${equityCheck.min}%–${equityCheck.max}% under Phase 1 equity-only policy.`
    );
  }

  const existing = await prisma.venture.findUnique({
    where: { id: parsed.ventureId },
  });
  if (!existing) throw new Error("Venture not found");

  await prisma.$transaction([
    prisma.venture.update({
      where: { id: parsed.ventureId },
      data: {
        sector: parsed.sector,
        allocatedBudget: parsed.allocatedBudget,
        buildBudgetCapUsd: parsed.allocatedBudget,
        studioEquityPct: parsed.studioEquityPct,
        targetLaunch: parsed.targetLaunch ?? null,
        leadId: parsed.leadId || existing.leadId,
      },
    }),
    prisma.costCenter.update({
      where: { id: existing.costCenterId },
      data: { monthlyBudget: parsed.monthlyBudget },
    }),
  ]);

  await recordAuditLog({
    actorId: session.id,
    action: "VENTURE_UPDATED",
    entityType: "Venture",
    entityId: parsed.ventureId,
    summary: `Updated "${existing.name}" financials (Budget: $${parsed.allocatedBudget}, Equity: ${parsed.studioEquityPct}%)`,
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${parsed.ventureId}`);
  revalidatePath("/finance");
  revalidatePath("/");
}

export async function updateVentureStageAction(input: {
  ventureId: string;
  stage: (typeof VENTURE_STAGES)[number];
  killOrGoNotes?: string;
}) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const updated = await prisma.venture.update({
    where: { id: input.ventureId },
    data: {
      stage: input.stage,
      ...(input.killOrGoNotes !== undefined
        ? { killOrGoNotes: input.killOrGoNotes }
        : {}),
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "VENTURE_STAGE_UPDATED",
    entityType: "Venture",
    entityId: updated.id,
    summary: `Updated venture "${updated.name}" stage to ${input.stage}`,
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${input.ventureId}`);
  revalidatePath("/");
}

const createMilestoneSchema = z.object({
  ventureId: z.string().min(1),
  title: z.string().min(2).max(160),
  titleAr: z.string().min(2).max(160),
  metricTarget: z.string().min(1).max(120),
  dueDate: z.string().optional(),
  ownerId: z.string().optional(),
});

export async function createMilestoneAction(formData: FormData) {
  const session = await requireActionSession();
  const ventureId = String(formData.get("ventureId") ?? "");

  if (
    !canManageStudio(session.role) &&
    !(session.role === "VENTURE_FOUNDER" && session.ventureId === ventureId)
  ) {
    throw new Error("Forbidden");
  }

  const rawDue = String(formData.get("dueDate") ?? "").trim();
  const rawOwner = String(formData.get("ownerId") ?? "").trim();
  const parsed = createMilestoneSchema.parse({
    ventureId,
    title: formData.get("title"),
    titleAr: formData.get("titleAr"),
    metricTarget: formData.get("metricTarget"),
    dueDate: rawDue || undefined,
    ownerId: rawOwner || undefined,
  });

  await prisma.ventureMilestone.create({
    data: {
      ventureId: parsed.ventureId,
      title: parsed.title,
      titleAr: parsed.titleAr,
      metricTarget: parsed.metricTarget,
      dueDate: parsed.dueDate ? new Date(parsed.dueDate) : null,
      ownerId: parsed.ownerId ?? session.id,
      status: "IN_PROGRESS",
      progressPct: 10,
    },
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${parsed.ventureId}`);
}

export async function updateMilestoneAction(input: {
  id: string;
  status: (typeof MILESTONE_STATUSES)[number];
  progressPct: number;
}) {
  const session = await requireActionSession();
  const m = await prisma.ventureMilestone.findUnique({ where: { id: input.id } });
  if (!m) throw new Error("Milestone not found");

  if (
    !canManageStudio(session.role) &&
    !(session.role === "VENTURE_FOUNDER" && session.ventureId === m.ventureId)
  ) {
    throw new Error("Forbidden");
  }

  const pct =
    input.status === "COMPLETED"
      ? 100
      : Math.max(0, Math.min(100, Math.round(input.progressPct)));

  await prisma.ventureMilestone.update({
    where: { id: input.id },
    data: { status: input.status, progressPct: pct },
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${m.ventureId}`);
}

export async function deleteMilestoneAction(id: string) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) throw new Error("Forbidden");
  const deleted = await prisma.ventureMilestone.delete({ where: { id } });
  revalidatePath("/studio");
  revalidatePath(`/studio/${deleted.ventureId}`);
}

const capEntrySchema = z.object({
  ventureId: z.string().min(1),
  holderName: z.string().min(2).max(140),
  holderType: z.enum(CAP_HOLDER_TYPES),
  shares: z.coerce.number().int().nonnegative().default(0),
  ownershipPct: z.coerce.number().positive().max(100),
  roundLabel: z.string().min(1).max(80).default("Incorporation"),
});

export async function createCapTableEntryAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const parsed = capEntrySchema.parse({
    ventureId: formData.get("ventureId"),
    holderName: formData.get("holderName"),
    holderType: formData.get("holderType"),
    shares: formData.get("shares") || 0,
    ownershipPct: formData.get("ownershipPct"),
    roundLabel: formData.get("roundLabel") || "Incorporation",
  });

  const existingEntries = await prisma.capTableEntry.findMany({
    where: { ventureId: parsed.ventureId },
  });
  const currentSum = existingEntries.reduce((s, e) => s + e.ownershipPct, 0);
  const check = validateCapTableSum(currentSum, parsed.ownershipPct);
  if (check.isOver100) {
    throw new Error(
      `Cap table ownership would reach ${check.nextTotalPct}% (cannot exceed 100%).`
    );
  }

  await prisma.capTableEntry.create({ data: parsed });

  await recordAuditLog({
    actorId: session.id,
    action: "CAP_TABLE_UPDATED",
    entityType: "Venture",
    entityId: parsed.ventureId,
    summary: `Added Cap Table holder "${parsed.holderName}" (${parsed.ownershipPct}%)`,
  });

  revalidatePath(`/studio/${parsed.ventureId}`);
}

export async function deleteCapTableEntryAction(id: string) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }
  const deleted = await prisma.capTableEntry.delete({ where: { id } });
  revalidatePath(`/studio/${deleted.ventureId}`);
}

const allocationSchema = z.object({
  userId: z.string().min(1),
  ventureId: z.string().min(1),
  percentage: z.coerce.number().int().min(5).max(100),
  roleOnVenture: z.string().min(2).max(100),
});

export async function upsertAllocationAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const parsed = allocationSchema.parse({
    userId: formData.get("userId"),
    ventureId: formData.get("ventureId"),
    percentage: formData.get("percentage"),
    roleOnVenture: formData.get("roleOnVenture"),
  });

  const [member, venture] = await Promise.all([
    prisma.user.findUnique({
      where: { id: parsed.userId },
      select: { name: true },
    }),
    prisma.venture.findUnique({
      where: { id: parsed.ventureId },
      select: { name: true },
    }),
  ]);

  await prisma.allocation.upsert({
    where: {
      userId_ventureId_periodLabel: {
        userId: parsed.userId,
        ventureId: parsed.ventureId,
        periodLabel: CURRENT_PERIOD,
      },
    },
    update: {
      percentage: parsed.percentage,
      roleOnVenture: parsed.roleOnVenture,
    },
    create: {
      userId: parsed.userId,
      ventureId: parsed.ventureId,
      periodLabel: CURRENT_PERIOD,
      percentage: parsed.percentage,
      roleOnVenture: parsed.roleOnVenture,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "ALLOCATION_UPDATED",
    entityType: "Venture",
    entityId: parsed.ventureId,
    summary: `Allocated ${member?.name ?? parsed.userId} ${parsed.percentage}% to "${venture?.name ?? parsed.ventureId}" (${parsed.roleOnVenture})`,
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${parsed.ventureId}`);
  revalidatePath("/team");
  revalidatePath("/finance");
  revalidatePath("/");
}

export async function deleteAllocationAction(allocationId: string) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }
  const existing = await prisma.allocation.delete({
    where: { id: allocationId },
  });
  revalidatePath("/studio");
  revalidatePath(`/studio/${existing.ventureId}`);
  revalidatePath("/team");
  revalidatePath("/finance");
}

const serviceReqSchema = z.object({
  ventureId: z.string().min(1),
  category: z.enum(SHARED_SERVICE_CATEGORIES),
  title: z.string().min(2).max(160),
  description: z.string().max(500).optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
  assigneeId: z.string().optional(),
  estimatedHours: z.coerce.number().positive().max(200).default(4),
  slaDueDate: z.string().optional(),
});

export async function createServiceRequestAction(formData: FormData) {
  const session = await requireActionSession();
  const rawAssignee = String(formData.get("assigneeId") ?? "").trim();
  const rawSla = String(formData.get("slaDueDate") ?? "").trim();
  const parsed = serviceReqSchema.parse({
    ventureId: formData.get("ventureId"),
    category: formData.get("category"),
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    priority: formData.get("priority") || "MEDIUM",
    assigneeId: rawAssignee || undefined,
    estimatedHours: formData.get("estimatedHours") || 4,
    slaDueDate: rawSla || undefined,
  });

  const venture = await prisma.venture.findUnique({
    where: { id: parsed.ventureId },
    select: { id: true, stage: true, leadId: true },
  });
  if (!venture) throw new Error("Venture not found");

  const allocation = await prisma.allocation.findFirst({
    where: { userId: session.id, ventureId: venture.id },
    select: { id: true },
  });
  if (!canAccessVenture(session, venture, Boolean(allocation))) {
    throw new Error("Forbidden: Venture outside your scope.");
  }

  const req = await prisma.sharedServiceRequest.create({
    data: {
      ventureId: parsed.ventureId,
      category: parsed.category,
      title: parsed.title,
      description: parsed.description,
      priority: parsed.priority,
      assigneeId: parsed.assigneeId ?? null,
      estimatedHours: parsed.estimatedHours,
      slaDueDate: parsed.slaDueDate ? new Date(parsed.slaDueDate) : null,
      requesterId: session.id,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "SHARED_SERVICE_REQUESTED",
    entityType: "SharedServiceRequest",
    entityId: req.id,
    summary: `Requested ${parsed.category} pod service: "${parsed.title}" (${parsed.estimatedHours}h Est.)`,
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${parsed.ventureId}`);
}

export async function updateServiceRequestStatusAction(input: {
  id: string;
  status: "OPEN" | "IN_PROGRESS" | "DONE";
}) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role) && session.role !== "FINANCE_OPS") {
    throw new Error("Forbidden");
  }
  const updated = await prisma.sharedServiceRequest.update({
    where: { id: input.id },
    data: { status: input.status },
  });
  revalidatePath("/studio");
  revalidatePath(`/studio/${updated.ventureId}`);
}

/* ── Ideation Funnel & Stage-Gate Engine ────────────────────────────────── */

const createThesisSchema = z.object({
  title: z.string().min(3).max(160),
  titleAr: z.string().min(3).max(160),
  sector: z.string().min(2).max(120),
  problemStatement: z.string().min(8).max(800),
  targetSegment: z.string().min(2).max(200),
  unfairAdvantage: z.string().max(400).optional(),
  validationScore: z.coerce.number().int().min(0).max(100).default(60),
});

export async function createThesisAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden: Only Founders or Studio Lead can add ideation theses.");
  }

  const parsed = createThesisSchema.parse({
    title: formData.get("title"),
    titleAr: formData.get("titleAr"),
    sector: formData.get("sector"),
    problemStatement: formData.get("problemStatement"),
    targetSegment: formData.get("targetSegment"),
    unfairAdvantage: String(formData.get("unfairAdvantage") ?? "").trim() || undefined,
    validationScore: formData.get("validationScore") || 60,
  });

  const thesis = await prisma.ideationThesis.create({
    data: {
      ...parsed,
      status: parsed.validationScore >= 70 ? "TESTING" : "DRAFT",
      authorId: session.id,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "THESIS_CREATED",
    entityType: "IdeationThesis",
    entityId: thesis.id,
    summary: `Added ideation thesis "${thesis.title}" (Score: ${thesis.validationScore}/100)`,
  });

  revalidatePath("/studio");
}

export async function updateThesisStatusAction(input: {
  id: string;
  status: "DRAFT" | "TESTING" | "KILLED";
  killReason?: string;
}) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden");
  }

  const updated = await prisma.ideationThesis.update({
    where: { id: input.id },
    data: {
      status: input.status,
      ...(input.killReason !== undefined ? { killReason: input.killReason } : {}),
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: `THESIS_${input.status}`,
    entityType: "IdeationThesis",
    entityId: updated.id,
    summary: `Marked ideation thesis "${updated.title}" as ${input.status}`,
  });

  revalidatePath("/studio");
}

const promoteThesisSchema = z.object({
  thesisId: z.string().min(1),
  studioEquityPct: z.coerce.number().min(0).max(100).default(30),
  allocatedBudget: z.coerce.number().nonnegative().default(20000),
  monthlyBudget: z.coerce.number().nonnegative().default(6000),
  leadId: z.string().optional(),
});

export async function promoteThesisToVentureAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden: Only Founders or Studio Lead can promote theses to Studio Builds.");
  }

  const parsed = promoteThesisSchema.parse({
    thesisId: formData.get("thesisId"),
    studioEquityPct: formData.get("studioEquityPct") || 30,
    allocatedBudget: formData.get("allocatedBudget") || 20000,
    monthlyBudget: formData.get("monthlyBudget") || 6000,
    leadId: String(formData.get("leadId") ?? "").trim() || undefined,
  });

  const equityCheck = validateStudioEquityRange(parsed.studioEquityPct);
  if (!equityCheck.valid) {
    throw new Error(
      `Studio equity must stay within ${equityCheck.min}%–${equityCheck.max}% under Phase 1 equity-only economics.`
    );
  }

  const thesis = await prisma.ideationThesis.findUnique({
    where: { id: parsed.thesisId },
  });
  if (!thesis) throw new Error("Thesis not found.");
  if (thesis.promotedVentureId) throw new Error("Thesis already promoted.");

  const hqEntity = await prisma.legalEntity.findFirst({
    where: { entityType: "HQ_OPERATING", active: true },
    select: { id: true },
  });

  const slugBase = thesis.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = Math.random().toString(36).slice(2, 6);
  const slug = `${slugBase || "venture"}-${suffix}`;
  const code = `VNT-${(slugBase || "NEW").toUpperCase().slice(0, 8)}-${suffix.toUpperCase()}`;

  const venture = await prisma.$transaction(async (tx) => {
    const cc = await tx.costCenter.create({
      data: {
        code,
        name: `Venture: ${thesis.title}`,
        nameAr: `مشروع: ${thesis.titleAr}`,
        type: "VENTURE",
        monthlyBudget: parsed.monthlyBudget,
        entityId: hqEntity?.id ?? null,
      },
    });

    const created = await tx.venture.create({
      data: {
        name: thesis.title,
        nameAr: thesis.titleAr,
        slug,
        sector: thesis.sector,
        stage: "VALIDATION",
        healthStatus: "GREEN",
        stageGateScore: thesis.validationScore,
        thesis: thesis.problemStatement,
        allocatedBudget: parsed.allocatedBudget,
        buildBudgetCapUsd: parsed.allocatedBudget,
        studioEquityPct: parsed.studioEquityPct,
        billingModel: "EQUITY_ONLY",
        operatingEntityId: hqEntity?.id ?? null,
        killOrGoNotes: `Promoted from Ideation Funnel (Score ${thesis.validationScore}/100).`,
        leadId: parsed.leadId || session.id,
        costCenterId: cc.id,
      },
    });

    await tx.capTableEntry.create({
      data: {
        ventureId: created.id,
        holderName: "Nafez Venture (Studio)",
        holderType: "NAFEZ_STUDIO",
        shares: Math.round(parsed.studioEquityPct * 100000),
        ownershipPct: parsed.studioEquityPct,
        roundLabel: "Studio Formation",
      },
    });

    await tx.stageGateReview.create({
      data: {
        ventureId: created.id,
        fromStage: "IDEA",
        toStage: "VALIDATION",
        decision: "GO",
        customerEvidenceScore: thesis.validationScore,
        eirReady: Boolean(parsed.leadId),
        notes: `Promoted thesis "${thesis.title}" to Validation build with $${parsed.allocatedBudget} cap & ${parsed.studioEquityPct}% Studio equity.`,
        reviewerId: session.id,
      },
    });

    await tx.ideationThesis.update({
      where: { id: thesis.id },
      data: { status: "PROMOTED", promotedVentureId: created.id },
    });

    return created;
  });

  await recordAuditLog({
    actorId: session.id,
    action: "THESIS_PROMOTED",
    entityType: "Venture",
    entityId: venture.id,
    summary: `Promoted ideation thesis "${thesis.title}" -> Venture (${parsed.studioEquityPct}% Studio Equity)`,
  });

  revalidatePath("/studio");
  revalidatePath("/finance");
  revalidatePath("/");
}

const stageGateSchema = z.object({
  ventureId: z.string().min(1),
  toStage: z.enum(VENTURE_STAGES),
  decision: z.enum(["GO", "ITERATE", "KILL"]),
  customerEvidenceScore: z.coerce.number().int().min(0).max(100),
  eirReady: z.boolean().default(false),
  notes: z.string().min(3).max(600),
});

export async function submitStageGateReviewAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canManageStudio(session.role)) {
    throw new Error("Forbidden: Only Founders or Studio Lead can log Stage-Gate reviews.");
  }

  const parsed = stageGateSchema.parse({
    ventureId: formData.get("ventureId"),
    toStage: formData.get("toStage"),
    decision: formData.get("decision"),
    customerEvidenceScore: formData.get("customerEvidenceScore") || 70,
    eirReady: formData.get("eirReady") === "on",
    notes: formData.get("notes"),
  });

  const existing = await prisma.venture.findUnique({
    where: { id: parsed.ventureId },
  });
  if (!existing) throw new Error("Venture not found.");

  const nextStage =
    parsed.decision === "KILL"
      ? "ARCHIVED"
      : parsed.decision === "GO"
        ? parsed.toStage
        : existing.stage;

  await prisma.$transaction([
    prisma.stageGateReview.create({
      data: {
        ventureId: existing.id,
        fromStage: existing.stage,
        toStage: nextStage,
        decision: parsed.decision,
        customerEvidenceScore: parsed.customerEvidenceScore,
        eirReady: parsed.eirReady,
        notes: parsed.notes,
        reviewerId: session.id,
      },
    }),
    prisma.venture.update({
      where: { id: existing.id },
      data: {
        stage: nextStage,
        stageGateScore: parsed.customerEvidenceScore,
        killOrGoNotes: `${parsed.decision}: ${parsed.notes}`,
        ...(parsed.decision === "KILL" ? { healthStatus: "RED" } : {}),
      },
    }),
  ]);

  await Promise.all([
    recordAuditLog({
      actorId: session.id,
      action: `STAGE_GATE_${parsed.decision}`,
      entityType: "Venture",
      entityId: existing.id,
      summary: `Gate ${parsed.decision} for "${existing.name}" (${existing.stage} -> ${nextStage}, Score ${parsed.customerEvidenceScore}/100)`,
    }),
    notifyRoles(["FOUNDER", "STUDIO_LEAD"], {
      title: `Stage-Gate ${parsed.decision}: ${existing.name}`,
      titleAr: `قرار بوابة المرحلة (${parsed.decision}): ${existing.nameAr}`,
      body: `${existing.stage} -> ${nextStage} (Score: ${parsed.customerEvidenceScore}/100). ${parsed.notes}`,
      href: `/studio/${existing.id}`,
      category: "STUDIO",
      excludeUserId: session.id,
    }),
  ]);

  revalidatePath("/studio");
  revalidatePath(`/studio/${existing.id}`);
  revalidatePath("/");
}

const kpiUpdateSchema = z.object({
  ventureId: z.string().min(1),
  periodLabel: z.string().regex(/^\d{4}-\d{2}$/),
  mrrUsd: z.coerce.number().min(0),
  monthlyBurnUsd: z.coerce.number().min(0),
  runwayMonths: z.coerce.number().min(0),
  activeUsers: z.coerce.number().int().min(0).default(0),
  healthStatus: z.enum(["GREEN", "YELLOW", "RED"]),
  notes: z.string().max(500).optional(),
});

export async function recordVentureKpiAction(formData: FormData) {
  const session = await requireActionSession();
  const ventureId = String(formData.get("ventureId") ?? "");

  if (
    !canManageStudio(session.role) &&
    session.role !== "FINANCE_OPS" &&
    !(session.role === "VENTURE_FOUNDER" && session.ventureId === ventureId)
  ) {
    throw new Error("Forbidden");
  }

  const parsed = kpiUpdateSchema.parse({
    ventureId,
    periodLabel: formData.get("periodLabel") || CURRENT_PERIOD,
    mrrUsd: formData.get("mrrUsd") ?? 0,
    monthlyBurnUsd: formData.get("monthlyBurnUsd") ?? 0,
    runwayMonths: formData.get("runwayMonths") ?? 12,
    activeUsers: formData.get("activeUsers") ?? 0,
    healthStatus: formData.get("healthStatus") || "GREEN",
    notes: String(formData.get("notes") ?? "").trim() || undefined,
  });

  const venture = await prisma.venture.findUnique({
    where: { id: parsed.ventureId },
  });
  if (!venture) throw new Error("Venture not found");

  await prisma.$transaction([
    prisma.ventureKpiUpdate.create({
      data: {
        ...parsed,
        reporterId: session.id,
      },
    }),
    prisma.venture.update({
      where: { id: venture.id },
      data: { healthStatus: parsed.healthStatus },
    }),
  ]);

  await recordAuditLog({
    actorId: session.id,
    action: "VENTURE_KPI_LOGGED",
    entityType: "Venture",
    entityId: venture.id,
    summary: `Logged ${parsed.periodLabel} traction for "${venture.name}" (MRR $${parsed.mrrUsd}, Burn $${parsed.monthlyBurnUsd}, Health: ${parsed.healthStatus})`,
  });

  if (parsed.healthStatus === "RED" || parsed.runwayMonths <= 4) {
    await notifyRoles(["FOUNDER", "STUDIO_LEAD", "FINANCE_OPS"], {
      title: `Venture Runway Alert: ${venture.name}`,
      titleAr: `تنبيه صحة المشروع: ${venture.nameAr} (${parsed.runwayMonths} شهور)`,
      body: `Health set to ${parsed.healthStatus} | MRR $${parsed.mrrUsd} | Runway ${parsed.runwayMonths} mo.`,
      href: `/studio/${venture.id}`,
      category: "RUNWAY_ALERT",
      excludeUserId: session.id,
    });
  }

  revalidatePath("/studio");
  revalidatePath(`/studio/${venture.id}`);
  revalidatePath("/");
}

const spinOutTransferSchema = z.object({
  ventureId: z.string().min(1),
  spvName: z.string().min(2).max(140),
  spvNameAr: z.string().min(2).max(140),
  taxRegNo: z.string().max(40).optional(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function recordSpinOutTransferAction(formData: FormData) {
  const session = await requireActionSession();
  if (!canApproveExpenses(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Finance & Ops can execute Spin-Out Legal Entity & Payroll Transfers."
    );
  }

  const parsed = spinOutTransferSchema.parse({
    ventureId: formData.get("ventureId"),
    spvName: formData.get("spvName"),
    spvNameAr: formData.get("spvNameAr"),
    taxRegNo: String(formData.get("taxRegNo") ?? "").trim() || undefined,
    effectiveDate: formData.get("effectiveDate"),
  });

  const userIds = formData
    .getAll("userIds")
    .map((v) => String(v).trim())
    .filter(Boolean);

  const effDate = new Date(`${parsed.effectiveDate}T00:00:00.000Z`);
  const dayBefore = new Date(effDate.getTime() - 24 * 60 * 60 * 1000);

  const result = await prisma.$transaction(async (tx) => {
    const venture = await tx.venture.findUnique({
      where: { id: parsed.ventureId },
      include: { spvEntity: true },
    });
    if (!venture) throw new Error("Venture not found");

    const spvCode = `VNT-${venture.slug.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10)}-EG`;
    const spv = venture.spvEntityId
      ? await tx.legalEntity.update({
          where: { id: venture.spvEntityId },
          data: {
            name: parsed.spvName,
            nameAr: parsed.spvNameAr,
            taxRegNo: parsed.taxRegNo ?? null,
          },
        })
      : await tx.legalEntity.create({
          data: {
            code: spvCode,
            name: parsed.spvName,
            nameAr: parsed.spvNameAr,
            entityType: "VENTURE_SPV",
            jurisdiction: "EGYPT",
            taxRegNo: parsed.taxRegNo ?? null,
            functionalCurrency: "EGP",
            reportingCurrency: "USD",
            active: true,
          },
        });

    await tx.venture.update({
      where: { id: venture.id },
      data: {
        stage: venture.stage === "GRADUATED" ? "GRADUATED" : "SPIN_OUT",
        spvEntityId: spv.id,
        spinOutEffectiveDate: effDate,
      },
    });

    await tx.costCenter.update({
      where: { id: venture.costCenterId },
      data: { entityId: spv.id },
    });

    for (const uid of userIds) {
      const user = await tx.user.findUnique({
        where: { id: uid },
        select: { id: true, monthlyCost: true },
      });
      if (!user) continue;

      await tx.employmentAssignment.updateMany({
        where: { userId: uid, effectiveTo: null },
        data: { effectiveTo: dayBefore },
      });

      await tx.employmentAssignment.create({
        data: {
          userId: uid,
          legalEntityId: spv.id,
          effectiveFrom: effDate,
          monthlyCostUsd: user.monthlyCost,
          monthlyCostEgp: user.monthlyCost * 50,
          transferReason: "SPIN_OUT_TRANSFER",
          spinOutVentureId: venture.id,
          notes: `Payroll responsibility migrated from Nafez HQ LLC to ${spv.name} effective ${parsed.effectiveDate}`,
        },
      });
    }

    return { ventureName: venture.name, spvId: spv.id, spvName: spv.name };
  });

  await recordAuditLog({
    actorId: session.id,
    action: "SPIN_OUT_PAYROLL_TRANSFERRED",
    entityType: "Venture",
    entityId: parsed.ventureId,
    summary: `Recorded Spin-Out SPV "${result.spvName}" for ${result.ventureName} effective ${parsed.effectiveDate} (${userIds.length} staff moved off Nafez HQ payroll)`,
  });

  revalidatePath("/studio");
  revalidatePath(`/studio/${parsed.ventureId}`);
  revalidatePath("/team");
  revalidatePath("/finance");
  revalidatePath("/access");
}
