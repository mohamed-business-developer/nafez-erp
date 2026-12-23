import { randomUUID } from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { MIME_MAP, uploadStorageObject } from "@/lib/storage";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = new Set(Object.keys(MIME_MAP));

export async function POST(req: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");

  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json(
      { error: "Please attach a non-empty file." },
      { status: 400 }
    );
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds 5 MB limit." },
      { status: 400 }
    );
  }

  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED_EXTS.has(ext)) {
    return NextResponse.json(
      { error: `Unsupported file type (${ext || "unknown"}).` },
      { status: 400 }
    );
  }

  const safeName = `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const contentType = MIME_MAP[ext] ?? "application/octet-stream";

  try {
    const driver = await uploadStorageObject(safeName, buffer, contentType);
    return NextResponse.json({
      url: `/api/uploads/${safeName}`,
      fileName: file.name,
      size: file.size,
      driver,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to store uploaded file.",
      },
      { status: 500 }
    );
  }
}
