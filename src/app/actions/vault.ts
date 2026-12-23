"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireActionSession } from "@/lib/auth";
import {
  canViewRestrictedDocs,
  getAllowedDocumentArms,
} from "@/lib/rbac";
import { recordAuditLog } from "@/lib/audit";
import { ARMS, DOC_CATEGORIES } from "@/lib/constants";

const createDocSchema = z.object({
  title: z.string().min(2).max(160),
  titleAr: z.string().min(2).max(160),
  category: z.enum(DOC_CATEGORIES),
  arm: z.enum(ARMS),
  fileRef: z.string().min(2).max(300),
  fileName: z.string().max(200).optional(),
  restricted: z.boolean().default(false),
});

export async function createDocumentAction(formData: FormData) {
  const session = await requireActionSession();
  const isRestricted = formData.get("restricted") === "on";
  const arm = String(formData.get("arm") ?? "SHARED") as
    | "CORE"
    | "STUDIO"
    | "SHARED";

  const allowedArms = getAllowedDocumentArms(session.role);
  if (!allowedArms.includes(arm)) {
    throw new Error(
      "Forbidden: You cannot upload documents to an arm outside your scope."
    );
  }
  if (isRestricted && !canViewRestrictedDocs(session.role)) {
    throw new Error(
      "Forbidden: Only Founders or Finance & Ops can mark restricted documents."
    );
  }

  const rawFileName = String(formData.get("fileName") ?? "").trim();

  const parsed = createDocSchema.parse({
    title: formData.get("title"),
    titleAr: formData.get("titleAr"),
    category: formData.get("category"),
    arm,
    fileRef: formData.get("fileRef"),
    fileName: rawFileName || undefined,
    restricted: isRestricted,
  });

  const doc = await prisma.documentItem.create({
    data: {
      ...parsed,
      uploadedById: session.id,
    },
  });

  await recordAuditLog({
    actorId: session.id,
    action: "DOCUMENT_ADDED",
    entityType: "DocumentItem",
    entityId: doc.id,
    summary: `Uploaded document "${doc.title}" (${doc.category})`,
  });

  revalidatePath("/vault");
}
