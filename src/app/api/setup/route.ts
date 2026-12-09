import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validateRuntimeEnv } from "@/lib/env-check";
import { getConfiguredOwnerEmail } from "@/lib/owner-auth";
import {
  initializeOwnerOnce,
  isOwnerInitialized,
  isSetupTokenConfigured,
} from "@/lib/setup-service";

const setupPayloadSchema = z.object({
  setupToken: z.string().min(16).max(256),
  appName: z.string().max(80).optional(),
  ownerName: z.string().min(1).max(80),
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
  defaultCurrency: z.string().length(3).default("USD"),
  timezone: z.string().min(2).max(60).default("UTC"),
  profileName: z.string().max(80).optional(),
  profileType: z.enum(["personal", "business"]).optional(),
});

export async function GET() {
  const initialized = await isOwnerInitialized();
  const envReport = validateRuntimeEnv();
  return NextResponse.json(
    {
      initialized,
      setupTokenConfigured: isSetupTokenConfigured(),
      ownerEmailConfigured: Boolean(getConfiguredOwnerEmail()),
      aiEnabled: envReport.aiEnabled,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = setupPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(" ") },
      { status: 400 },
    );
  }

  const result = await initializeOwnerOnce(parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: result.status });
  }
  return NextResponse.json({ initialized: true, message: result.message }, { status: 201 });
}
