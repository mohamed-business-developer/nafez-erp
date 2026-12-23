import { requireSession } from "@/lib/auth";
import { getLang } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import {
  canViewAuditLog,
  canViewRestrictedDocs,
  getAllowedDocumentArms,
  getDocumentScopeWhere,
} from "@/lib/rbac";
import { VaultClient } from "@/components/vault/vault-client";

export default async function VaultPage() {
  const [viewer, lang] = await Promise.all([requireSession(), getLang()]);

  const showRestricted = canViewRestrictedDocs(viewer.role);
  const showAudit = canViewAuditLog(viewer.role);
  const allowedArms = getAllowedDocumentArms(viewer.role);

  const [documents, auditLogs] = await Promise.all([
    prisma.documentItem.findMany({
      where: getDocumentScopeWhere(viewer),
      include: {
        uploadedBy: { select: { name: true, nameAr: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    showAudit
      ? prisma.auditLog.findMany({
          include: { actor: { select: { name: true, nameAr: true, role: true } } },
          orderBy: { createdAt: "desc" },
          take: 40,
        })
      : Promise.resolve([]),
  ]);

  return (
    <VaultClient
      lang={lang}
      showAudit={showAudit}
      canSetRestricted={showRestricted}
      allowedArms={allowedArms}
      documents={documents}
      auditLogs={auditLogs}
    />
  );
}
