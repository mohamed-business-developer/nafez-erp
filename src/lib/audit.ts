import { prisma } from "./prisma";

export async function recordAuditLog(input: {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}) {
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      summary: input.summary,
    },
  });
}
