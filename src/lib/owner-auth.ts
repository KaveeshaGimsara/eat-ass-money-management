export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(key: string, nowMs = Date.now()): RateLimitDecision {
    const cutoff = nowMs - this.windowMs;
    const active = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(key, active);
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    active.push(nowMs);
    this.hits.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.hits.delete(key);
      return;
    }
    this.hits.clear();
  }
}

export const authRateLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);
export const apiWriteRateLimiter = new SlidingWindowRateLimiter(120, 60 * 1000);

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? "").trim().toLowerCase();
}

export function getConfiguredOwnerEmail(): string | null {
  const normalized = normalizeEmail(process.env.OWNER_EMAIL);
  return normalized.length > 0 ? normalized : null;
}

export function isOwnerEmail(
  candidateEmail: string | null | undefined,
  configuredEmail = getConfiguredOwnerEmail(),
): boolean {
  if (!configuredEmail) return false;
  const candidate = normalizeEmail(candidateEmail);
  return candidate.length > 0 && candidate === normalizeEmail(configuredEmail);
}

const DISALLOWED_AUTH_PATH_FRAGMENTS = [
  "/sign-up",
  "/signup",
  "/register",
  "/organization",
  "/admin",
  "/invite",
  "/forget-password",
  "/request-password-reset",
  "/reset-password",
  "/email-otp",
  "/magic-link",
  "/phone-number",
  "/anonymous",
];

export function isDisallowedAuthEndpoint(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return DISALLOWED_AUTH_PATH_FRAGMENTS.some((fragment) => lower.includes(fragment));
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

export const OWNER_REMEMBER_DEVICE_DAYS = 15;
export const OWNER_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * OWNER_REMEMBER_DEVICE_DAYS;

export const SAFE_LOGIN_ERROR = "Invalid email or password.";
export const SAFE_OWNER_ONLY_ERROR = "Access is restricted to the configured application owner.";
