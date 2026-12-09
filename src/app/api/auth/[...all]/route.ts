import { toNextJsHandler } from "better-auth/next-js";
import { NextRequest, NextResponse } from "next/server";
import { auth, resolveTrustedOriginsForRequest } from "@/lib/auth";
import {
  authRateLimiter,
  extractClientIp,
  getConfiguredOwnerEmail,
  isDisallowedAuthEndpoint,
  isOwnerEmail,
  SAFE_LOGIN_ERROR,
} from "@/lib/owner-auth";

const unavailable = async () =>
  NextResponse.json(
    { error: "Database is not configured. Add DATABASE_URL and run migrations." },
    { status: 503 },
  );

const handlers = auth ? toNextJsHandler(auth) : { GET: unavailable, POST: unavailable };

function safeAuthErrorResponse(err: unknown) {
  const msg = err instanceof Error ? err.message.toLowerCase() : "";
  const isDbFailure =
    msg.includes("connect") ||
    msg.includes("timeout") ||
    msg.includes("econn") ||
    msg.includes("postgres") ||
    msg.includes("neon") ||
    msg.includes("terminated");
  return NextResponse.json(
    {
      error: isDbFailure
        ? "Authentication service could not reach the database. Please try again in a moment."
        : "Authentication service error. Please try again.",
      code: isDbFailure ? "DATABASE_UNAVAILABLE" : "AUTH_SERVER_ERROR",
    },
    { status: 503 },
  );
}

export async function OPTIONS(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) {
    return new NextResponse(null, { status: 204 });
  }
  const trusted = resolveTrustedOriginsForRequest(req);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  const isSameHost =
    Boolean(host) &&
    (origin === `http://${host}` || origin === `https://${host}`);
  if (!isSameHost && !trusted.includes(origin)) {
    return NextResponse.json({ error: "Untrusted origin." }, { status: 403 });
  }
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      Vary: "Origin",
    },
  });
}

export async function GET(req: NextRequest) {
  if (isDisallowedAuthEndpoint(req.nextUrl.pathname)) {
    return NextResponse.json(
      { error: "Public registration and multi-user endpoints are disabled." },
      { status: 403 },
    );
  }
  try {
    const res = await handlers.GET(req);
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return res;
  } catch (err) {
    return safeAuthErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  if (isDisallowedAuthEndpoint(req.nextUrl.pathname)) {
    return NextResponse.json(
      { error: "Public registration and multi-user endpoints are disabled." },
      { status: 403 },
    );
  }

  if (!auth) {
    return unavailable();
  }

  const pathname = req.nextUrl.pathname.toLowerCase();
  if (pathname.includes("/sign-in")) {
    const ip = extractClientIp(req.headers);
    const decision = authRateLimiter.consume(`signin:${ip}`);
    if (!decision.allowed) {
      return NextResponse.json(
        { error: "Too many sign-in attempts. Please wait before trying again.", code: "RATE_LIMITED" },
        {
          status: 429,
          headers: { "Retry-After": String(decision.retryAfterSeconds) },
        },
      );
    }

    const ownerEmail = getConfiguredOwnerEmail();
    if (!ownerEmail) {
      return NextResponse.json(
        {
          error: "Owner sign-in is not configured. Set OWNER_EMAIL and run the owner bootstrap script.",
          code: "OWNER_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const cloned = req.clone();
    const payload = (await cloned.json().catch(() => null)) as { email?: string } | null;
    if (!payload || !isOwnerEmail(payload.email, ownerEmail)) {
      return NextResponse.json({ error: SAFE_LOGIN_ERROR, code: "INVALID_EMAIL_OR_PASSWORD" }, { status: 403 });
    }
  }

  try {
    const res = await handlers.POST(req);
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    return res;
  } catch (err) {
    return safeAuthErrorResponse(err);
  }
}
