import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { authUser, authSession, authAccount, authVerification } from "@/lib/db/schema";
import {
  getConfiguredOwnerEmail,
  isOwnerEmail,
  OWNER_SESSION_MAX_AGE_SECONDS,
} from "@/lib/owner-auth";

const resolvedBaseUrl =
  process.env.BETTER_AUTH_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined);

export function resolveTrustedOriginsForRequest(request?: Request): string[] {
  const origins = new Set<string>([
    "http://localhost:*",
    "http://127.0.0.1:*",
    "http://10.*.*.*:*",
    "http://192.168.*.*:*",
    "http://172.16.*.*:*",
  ]);
  if (process.env.NEXT_PUBLIC_APP_URL) origins.add(process.env.NEXT_PUBLIC_APP_URL);
  if (process.env.BETTER_AUTH_URL) origins.add(process.env.BETTER_AUTH_URL);
  if (process.env.VERCEL_URL) origins.add(`https://${process.env.VERCEL_URL}`);

  const forwardedHost = request?.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const directHost = request?.headers.get("host")?.trim();
  const host = forwardedHost || directHost;
  const forwardedProto = request?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (host) {
    if (forwardedProto === "http" || forwardedProto === "https") {
      origins.add(`${forwardedProto}://${host}`);
    }
    origins.add(`https://${host}`);
    origins.add(`http://${host}`);
  }
  return Array.from(origins);
}

export const auth = db
  ? betterAuth({
      database: drizzleAdapter(db, {
        provider: "pg",
        schema: {
          user: authUser,
          session: authSession,
          account: authAccount,
          verification: authVerification,
        },
      }),
      emailAndPassword: {
        enabled: true,
        disableSignUp: true,
        requireEmailVerification: false,
      },
      rateLimit: {
        enabled: true,
        window: 60,
        max: 10,
      },
      databaseHooks: {
        user: {
          create: {
            // Public / runtime user creation is permanently disabled; provision the single owner via CLI only.
            before: async () => false,
          },
        },
        session: {
          create: {
            before: async (session) => {
              const ownerEmail = getConfiguredOwnerEmail();
              if (!ownerEmail || !db) return false;
              const rows = await db
                .select({ email: authUser.email })
                .from(authUser)
                .where(eq(authUser.id, session.userId))
                .limit(1);
              const candidate = rows[0]?.email;
              if (!isOwnerEmail(candidate, ownerEmail)) {
                return false;
              }
            },
          },
        },
      },
      secret: process.env.BETTER_AUTH_SECRET,
      ...(resolvedBaseUrl ? { baseURL: resolvedBaseUrl } : {}),
      trustedOrigins: (request?: Request) => resolveTrustedOriginsForRequest(request),
      advanced: {
        trustedProxyHeaders: true,
      },
      session: {
        expiresIn: OWNER_SESSION_MAX_AGE_SECONDS,
        updateAge: 60 * 60 * 24,
        cookieCache: {
          enabled: true,
          maxAge: 60 * 5,
        },
      },
    })
  : null;
