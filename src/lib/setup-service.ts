import { randomUUID, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { hashPassword } from "@better-auth/utils/password";
import { db } from "@/lib/db";
import {
  authAccount,
  authUser,
  categories,
  financeProfiles,
  ownerSettings,
} from "@/lib/db/schema";
import { buildDefaultCategoriesForProfile } from "@/lib/finance/default-categories";
import { getConfiguredOwnerEmail, isOwnerEmail, normalizeEmail } from "@/lib/owner-auth";

export interface SetupInitializationInput {
  setupToken: string;
  appName?: string;
  ownerName: string;
  email: string;
  password: string;
  confirmPassword: string;
  defaultCurrency: string;
  timezone: string;
  profileName?: string;
  profileType?: "personal" | "business";
}

export interface SetupInitializationResult {
  ok: boolean;
  status: number;
  message: string;
}

export function isSetupTokenConfigured(): boolean {
  const token = process.env.SETUP_TOKEN?.trim() ?? "";
  return token.length >= 16;
}

export function verifySetupToken(candidate: string): boolean {
  const expected = process.env.SETUP_TOKEN?.trim() ?? "";
  if (expected.length < 16 || !candidate) return false;
  const a = Buffer.from(candidate.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function isOwnerInitialized(): Promise<boolean> {
  if (!db) return false;
  try {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(authUser);
    return Number(rows[0]?.count ?? 0) > 0;
  } catch {
    return false;
  }
}

export async function initializeOwnerOnce(
  input: SetupInitializationInput,
): Promise<SetupInitializationResult> {
  if (!isSetupTokenConfigured()) {
    return {
      ok: false,
      status: 403,
      message: "Web setup is disabled because SETUP_TOKEN is not configured. Use npm run owner:bootstrap instead.",
    };
  }

  if (!verifySetupToken(input.setupToken)) {
    return { ok: false, status: 403, message: "Invalid setup token." };
  }

  if (!db) {
    return { ok: false, status: 503, message: "Database is not configured." };
  }

  const configuredOwner = getConfiguredOwnerEmail();
  if (!configuredOwner) {
    return {
      ok: false,
      status: 503,
      message: "OWNER_EMAIL must be configured in your server environment before initializing.",
    };
  }

  const normalizedEmail = normalizeEmail(input.email);
  if (!isOwnerEmail(normalizedEmail, configuredOwner)) {
    return {
      ok: false,
      status: 403,
      message: "Email must match the OWNER_EMAIL configured in your environment.",
    };
  }

  if (input.password !== input.confirmPassword) {
    return { ok: false, status: 400, message: "Passwords do not match." };
  }
  if (input.password.length < 8 || !/[a-zA-Z]/.test(input.password) || !/\d/.test(input.password)) {
    return {
      ok: false,
      status: 400,
      message: "Password must be at least 8 characters and include letters and numbers.",
    };
  }

  const currency = (input.defaultCurrency || "USD").trim().toUpperCase().slice(0, 3) || "USD";
  const timezone = (input.timezone || "UTC").trim().slice(0, 60) || "UTC";
  const ownerName = input.ownerName.trim() || "Owner";
  const profileName = (input.profileName || "Personal").trim() || "Personal";
  const profileType = input.profileType === "business" ? "business" : "personal";
  const passwordHash = await hashPassword(input.password);

  return await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(9021077)`);
    const existingCountRows = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(authUser);
    if (Number(existingCountRows[0]?.count ?? 0) > 0) {
      return {
        ok: false,
        status: 403,
        message: "Owner setup is already completed and permanently disabled.",
      };
    }

    const ownerId = randomUUID();
    await tx.insert(authUser).values({
      id: ownerId,
      name: ownerName,
      email: normalizedEmail,
      emailVerified: true,
    });

    await tx.insert(authAccount).values({
      id: randomUUID(),
      accountId: ownerId,
      providerId: "credential",
      userId: ownerId,
      password: passwordHash,
    });

    await tx
      .insert(ownerSettings)
      .values({
        id: "owner",
        ownerId,
        defaultCurrency: currency,
        locale: currency === "LKR" ? "en-LK" : "en-US",
        timezone,
      })
      .onConflictDoNothing();

    const [profile] = await tx
      .insert(financeProfiles)
      .values({
        ownerId,
        name: profileName,
        description: input.appName?.trim() ? `${input.appName.trim()} primary profile` : "Primary financial profile",
        type: profileType,
        baseCurrency: currency,
        color: "#111318",
        sortOrder: 0,
      })
      .returning();

    const starterCats = buildDefaultCategoriesForProfile(profile.id);
    const idMap = new Map<string, string>();
    for (const cat of starterCats.filter((c) => !c.parentId)) {
      const [inserted] = await tx
        .insert(categories)
        .values({
          profileId: profile.id,
          name: cat.name,
          description: cat.description ?? null,
          kind: cat.kind,
          nature: cat.nature ?? "need",
          icon: cat.icon,
          iconBg: cat.iconBg ?? "#E5EAF0",
          color: cat.color,
          parentId: null,
          sortOrder: cat.sortOrder ?? 0,
          isSystem: true,
        })
        .returning();
      idMap.set(cat.id, inserted.id);
    }
    for (const cat of starterCats.filter((c) => c.parentId)) {
      const parentDbId = cat.parentId ? idMap.get(cat.parentId) ?? null : null;
      await tx.insert(categories).values({
        profileId: profile.id,
        name: cat.name,
        description: cat.description ?? null,
        kind: cat.kind,
        nature: cat.nature ?? "need",
        icon: cat.icon,
        iconBg: cat.iconBg ?? "#E5EAF0",
        color: cat.color,
        parentId: parentDbId,
        sortOrder: cat.sortOrder ?? 0,
        isSystem: true,
      });
    }

    return {
      ok: true,
      status: 201,
      message: "Owner account initialized cleanly. Initial setup is now permanently locked.",
    };
  });
}
