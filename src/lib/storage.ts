import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_BUCKET = "nafez-vault";

export const MIME_MAP: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    ?.trim()
    .replace(/\/+$/, "")
    .replace(/\/rest\/v1$/i, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET;
  return { url, serviceKey, bucket };
}

function buildServiceHeaders(
  serviceKey: string,
  extra?: Record<string, string>
): Record<string, string> {
  const authHeaders: Record<string, string> = serviceKey.startsWith("sb_secret_")
    ? {}
    : { Authorization: `Bearer ${serviceKey}` };
  return {
    apikey: serviceKey,
    ...authHeaders,
    ...extra,
  };
}

export function isSupabaseStorageEnabled(): boolean {
  const { url, serviceKey } = getSupabaseConfig();
  return Boolean(url && serviceKey);
}

async function ensurePrivateBucket(
  url: string,
  serviceKey: string,
  bucket: string
): Promise<void> {
  const res = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: buildServiceHeaders(serviceKey, {
      "Content-Type": "application/json",
    }),
    body: JSON.stringify({ id: bucket, name: bucket, public: false }),
  });
  if (!res.ok && res.status !== 409) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`Supabase bucket setup failed (${res.status}): ${msg}`);
  }
}

/** Upload an object to private Supabase Storage in production, or local /uploads in offline dev. */
export async function uploadStorageObject(
  fileName: string,
  data: Buffer,
  contentType: string
): Promise<"supabase" | "local"> {
  const { url, serviceKey, bucket } = getSupabaseConfig();
  if (!url || !serviceKey) {
    const uploadDir = path.join(process.cwd(), "uploads");
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, fileName), data);
    return "local";
  }

  const target = `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeURIComponent(fileName)}`;
  const body = new Uint8Array(data);
  const headers = buildServiceHeaders(serviceKey, {
    "Content-Type": contentType,
    "x-upsert": "true",
  });

  let res = await fetch(target, { method: "POST", headers, body });
  if (res.status === 400 || res.status === 404) {
    await ensurePrivateBucket(url, serviceKey, bucket);
    res = await fetch(target, { method: "POST", headers, body });
  }
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`Supabase Storage upload failed (${res.status}): ${msg}`);
  }
  return "supabase";
}

/** Download an object after RBAC verification from Supabase Storage or local /uploads fallback. */
export async function downloadStorageObject(fileName: string): Promise<Buffer> {
  const { url, serviceKey, bucket } = getSupabaseConfig();
  if (!url || !serviceKey) {
    return readFile(path.join(process.cwd(), "uploads", fileName));
  }

  const target = `${url}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodeURIComponent(fileName)}`;
  const res = await fetch(target, {
    headers: buildServiceHeaders(serviceKey),
  });
  if (!res.ok) {
    throw new Error(`Supabase Storage fetch failed (${res.status})`);
  }
  return Buffer.from(await res.arrayBuffer());
}
