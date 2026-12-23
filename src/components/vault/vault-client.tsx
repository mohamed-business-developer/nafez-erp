"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, History, Lock, Plus, Search } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { ActionAlert } from "@/components/ui/action-alert";
import { FileUploadInput } from "@/components/ui/file-upload-input";
import { createDocumentAction } from "@/app/actions/vault";
import { DOC_CATEGORIES } from "@/lib/constants";
import { formatDate } from "@/lib/utils";
import { dict, type Lang } from "@/lib/i18n";

interface DocRow {
  id: string;
  title: string;
  titleAr: string;
  category: string;
  arm: string;
  fileRef: string;
  fileName: string | null;
  restricted: boolean;
  createdAt: Date;
  uploadedBy: { name: string; nameAr: string };
}

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  summary: string;
  createdAt: Date;
  actor: { name: string; nameAr: string; role: string };
}

export function VaultClient({
  lang,
  showAudit,
  canSetRestricted,
  allowedArms,
  documents,
  auditLogs,
}: {
  lang: Lang;
  showAudit: boolean;
  canSetRestricted: boolean;
  allowedArms: ("CORE" | "STUDIO" | "SHARED")[];
  documents: DocRow[];
  auditLogs: AuditRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [docModal, setDocModal] = useState(false);
  const [search, setSearch] = useState("");
  const [formError, setFormError] = useState("");
  const [uploadedFileUrl, setUploadedFileUrl] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");

  const isAr = lang === "ar";
  const t = dict[lang];

  const q = search.trim().toLowerCase();
  const filteredDocs = useMemo(
    () =>
      !q
        ? documents
        : documents.filter((d) =>
            `${d.title} ${d.titleAr} ${d.category} ${d.fileRef}`
              .toLowerCase()
              .includes(q)
          ),
    [documents, q]
  );

  const filteredLogs = useMemo(
    () =>
      !q
        ? auditLogs
        : auditLogs.filter((l) =>
            `${l.action} ${l.summary} ${l.actor.name} ${l.actor.nameAr}`
              .toLowerCase()
              .includes(q)
          ),
    [auditLogs, q]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Nafez Venture Governance"
        eyebrowTone="default"
        title={isAr ? "خزينة الوثائق وسجل التدقيق" : "Document Vault & Audit Log"}
        subtitle={
          isAr
            ? "حفظ عقود Nafez HQ (LLC) واتفاقيات التأسيس والـ NDAs في خزينة مقيدة الصلاحية مع سجل التدقيق"
            : "Upload and manage Nafez HQ LLC corporate filings, Studio playbooks, NDAs & audit trail"
        }
        actions={
          <>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute start-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.common.search}
                className="ps-8 h-9 text-xs"
              />
            </div>
            <Button
              variant="accent"
              onClick={() => {
                setFormError("");
                setUploadedFileUrl("");
                setUploadedFileName("");
                setDocModal(true);
              }}
            >
              <Plus className="h-4 w-4" />
              {isAr ? "رفع وثيقة" : "Upload Document"}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className={showAudit ? "" : "lg:col-span-2"}>
          <CardHeader>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <CardTitle>
                {isAr ? "الوثائق والعقود المعتمدة" : "Corporate & Arm Documents"}
              </CardTitle>
            </div>
            <CardDescription>
              {isAr
                ? "الوثائق السرية محمية بالصلاحيات على مستوى السيرفر والتحميل"
                : "Restricted filings are scoped by role on both view and download"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {filteredDocs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">
                {t.common.noData}
              </p>
            ) : (
              filteredDocs.map((doc) => {
                const isUploaded = doc.fileRef.startsWith("/api/uploads/");
                return (
                  <div
                    key={doc.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {isAr ? doc.titleAr : doc.title}
                        </span>
                        {doc.restricted ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs font-mono text-slate-400 truncate">
                        {doc.fileName ?? doc.fileRef}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>
                          {isAr ? doc.uploadedBy.nameAr : doc.uploadedBy.name} •{" "}
                          {formatDate(doc.createdAt, lang)}
                        </span>
                        {isUploaded ? (
                          <a
                            href={doc.fileRef}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <Download className="h-3 w-3" />
                            {isAr ? "فتح الملف" : "Open File"}
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <Badge variant="outline">{doc.category}</Badge>
                      <Badge
                        variant={
                          doc.arm === "STUDIO"
                            ? "studio"
                            : doc.arm === "CAPITAL"
                              ? "capital"
                              : "primary"
                        }
                      >
                        {t.arms[doc.arm as keyof typeof t.arms]}
                      </Badge>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {showAudit ? (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-600 dark:text-slate-400" />
                <CardTitle>
                  {isAr ? "سجل التدقيق والنشاط" : "System Audit Log"}
                </CardTitle>
              </div>
              <CardDescription>
                {isAr
                  ? "توثيق تلقائي لكل اعتماد مالي أو مسير رواتب أو تحريك صفقة"
                  : "Chronological ledger of approvals, payroll, invoices & deal transitions"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 max-h-[540px] overflow-y-auto">
              {filteredLogs.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  {t.common.noData}
                </p>
              ) : (
                filteredLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-700 dark:text-indigo-400 font-mono">
                        {log.action}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDate(log.createdAt, lang)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                      {log.summary}
                    </p>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {isAr ? log.actor.nameAr : log.actor.name}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}
      </div>

      {/* Upload Document Modal */}
      <Modal
        open={docModal}
        onClose={() => setDocModal(false)}
        title={isAr ? "رفع وثيقة إلى الخزينة" : "Upload Document to Vault"}
      >
        <form
          action={(fd) => {
            setFormError("");
            startTransition(async () => {
              try {
                await createDocumentAction(fd);
                setDocModal(false);
                router.refresh();
              } catch (err) {
                setFormError(
                  err instanceof Error ? err.message : "Failed to add document"
                );
              }
            });
          }}
          className="space-y-3.5"
        >
          {formError ? <ActionAlert type="error" message={formError} /> : null}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "العنوان بالعربية" : "Arabic Title"}</Label>
              <Input name="titleAr" required />
            </div>
            <div>
              <Label>{isAr ? "العنوان بالإنجليزية" : "English Title"}</Label>
              <Input name="title" required />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{isAr ? "الفئة" : "Category"}</Label>
              <Select name="category" defaultValue="LEGAL">
                {DOC_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label>{isAr ? "الذراع" : "Arm"}</Label>
              <Select name="arm" defaultValue={allowedArms[allowedArms.length - 1] ?? "SHARED"}>
                {allowedArms.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <FileUploadInput
            label={isAr ? "ارفق ملف الوثيقة من جهازك" : "Upload file from device"}
            onUploaded={({ url, fileName }) => {
              setUploadedFileUrl(url);
              setUploadedFileName(fileName);
            }}
          />
          <input type="hidden" name="fileName" value={uploadedFileName} />

          <div>
            <Label>
              {isAr ? "مسار أو رابط الملف" : "File Ref / URL"}
            </Label>
            <Input
              name="fileRef"
              required
              value={uploadedFileUrl}
              onChange={(e) => setUploadedFileUrl(e.target.value)}
              placeholder="/api/uploads/... or vault/legal/agreement.pdf"
            />
          </div>

          {canSetRestricted ? (
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input type="checkbox" name="restricted" className="rounded" />
              {isAr
                ? "وثيقة سرية (للمؤسسين والمالية فقط)"
                : "Restricted (Founders & Finance only)"}
            </label>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDocModal(false)}
            >
              {t.common.cancel}
            </Button>
            <Button type="submit" variant="accent" disabled={isPending}>
              {t.common.save}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
