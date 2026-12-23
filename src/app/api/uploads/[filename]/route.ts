import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getDocumentScopeWhere,
  getExpenseScopeWhere,
} from "@/lib/rbac";
import { downloadStorageObject, MIME_MAP } from "@/lib/storage";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { filename } = await params;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const fileUrl = `/api/uploads/${filename}`;

  const [anyDoc, allowedDoc, anyExpense, allowedExpense] = await Promise.all([
    prisma.documentItem.findFirst({ where: { fileRef: fileUrl } }),
    prisma.documentItem.findFirst({
      where: { AND: [{ fileRef: fileUrl }, getDocumentScopeWhere(session)] },
    }),
    prisma.expenseRequest.findFirst({ where: { attachmentUrl: fileUrl } }),
    prisma.expenseRequest.findFirst({
      where: { AND: [{ attachmentUrl: fileUrl }, getExpenseScopeWhere(session)] },
    }),
  ]);

  if (anyDoc && !allowedDoc) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (anyExpense && !allowedExpense) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const data = await downloadStorageObject(filename);
    const ext = path.extname(filename).toLowerCase();
    const contentType = MIME_MAP[ext] ?? "application/octet-stream";

    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${allowedDoc?.fileName ?? filename}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
