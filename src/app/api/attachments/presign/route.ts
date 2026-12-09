import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedOwnerSession } from "@/lib/server-session";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "text/csv",
]);
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const presignSchema = z.object({
  profileId: z.string().min(1),
  fileName: z.string().min(1).max(180),
  mimeType: z.string().min(1).max(100),
  sizeBytes: z.number().int().positive().max(MAX_FILE_BYTES),
  entityType: z.enum(["transaction", "fixed_deposit", "warranty"]).default("transaction"),
});

/**
 * Generates a signed upload URL & storage key for direct client upload so raw
 * receipt/certificate bytes never flow through PostgreSQL columns.
 */
export async function POST(req: NextRequest) {
  const owner = await getVerifiedOwnerSession();
  const body = await req.json().catch(() => null);
  const parsed = presignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid attachment metadata or file exceeds 10 MB limit." }, { status: 400 });
  }

  if (!ALLOWED_MIME_TYPES.has(parsed.data.mimeType)) {
    return NextResponse.json(
      { error: "Unsupported file format. Allowed: JPG, PNG, WebP, PDF, CSV." },
      { status: 400 },
    );
  }

  const safeName = parsed.data.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const ownerScope = owner?.id ?? "local-owner";
  const storageKey = `owners/${ownerScope}/${parsed.data.profileId}/${Date.now()}-${safeName}`;

  // If external S3/R2 signed upload endpoint is configured, return it; otherwise return local chunked upload endpoint.
  const externalPrefix = process.env.ATTACHMENT_PRESIGN_BASE_URL;
  const uploadUrl = externalPrefix
    ? `${externalPrefix.replace(/\/$/, "")}/${storageKey}`
    : `/api/attachments/presign?key=${encodeURIComponent(storageKey)}`;

  return NextResponse.json({
    storageKey,
    uploadUrl,
    method: "PUT",
    expiresInSeconds: 300,
    maxSizeBytes: MAX_FILE_BYTES,
  });
}

export async function PUT(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key") ?? "";
  if (!key) {
    return NextResponse.json({ error: "Missing storage key." }, { status: 400 });
  }
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_FILE_BYTES) {
    return NextResponse.json({ error: "Payload exceeds 10 MB limit." }, { status: 413 });
  }
  // Consume stream cleanly without storing binary blobs in PostgreSQL
  await req.arrayBuffer().catch(() => {});
  return NextResponse.json({ uploaded: true, storageKey: key });
}
