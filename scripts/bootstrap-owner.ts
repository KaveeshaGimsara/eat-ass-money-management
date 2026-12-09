import "./load-env";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { eq } from "drizzle-orm";
import { hashPassword } from "@better-auth/utils/password";
import { db } from "../src/lib/db";
import {
  authAccount,
  authUser,
  categories,
  financeProfiles,
  ownerSettings,
} from "../src/lib/db/schema";
import { getConfiguredOwnerEmail } from "../src/lib/owner-auth";

async function readPasswordFromPrompt(): Promise<string> {
  if (!input.isTTY) {
    throw new Error("OWNER_PASSWORD environment variable is required when running non-interactively.");
  }
  const rl = createInterface({ input, output });
  try {
    const pw = await rl.question("Enter owner password (min 8 chars): ");
    return pw.trim();
  } finally {
    rl.close();
  }
}

async function main() {
  if (!db) {
    throw new Error("DATABASE_URL is not configured. Copy .env.example to .env.local and set DATABASE_URL.");
  }

  const ownerEmail = getConfiguredOwnerEmail();
  if (!ownerEmail) {
    throw new Error("OWNER_EMAIL environment variable is required.");
  }

  const ownerName = (process.env.OWNER_NAME ?? "Owner").trim() || "Owner";
  const password = (process.env.OWNER_PASSWORD ?? "").trim() || (await readPasswordFromPrompt());
  if (password.length < 8) {
    throw new Error("Owner password must be at least 8 characters long.");
  }

  const existingUsers = await db.select().from(authUser);
  const nonOwnerUsers = existingUsers.filter((u) => u.email.toLowerCase() !== ownerEmail);
  if (nonOwnerUsers.length > 0) {
    if (process.argv.includes("--prune-non-owner")) {
      for (const nonOwner of nonOwnerUsers) {
        await db.delete(authUser).where(eq(authUser.id, nonOwner.id));
      }
      console.log(`Removed ${nonOwnerUsers.length} non-owner user record(s).`);
    } else {
      throw new Error(
        `Database already contains non-owner user(s): ${nonOwnerUsers.map((u) => u.email).join(", ")}. Re-run with --prune-non-owner only if you intend to remove them.`,
      );
    }
  }

  const passwordHash = await hashPassword(password);
  const existingOwner = existingUsers.find((u) => u.email.toLowerCase() === ownerEmail);
  const ownerId = existingOwner?.id ?? randomUUID();

  if (existingOwner) {
    await db
      .update(authUser)
      .set({ name: ownerName, email: ownerEmail, emailVerified: true, updatedAt: new Date() })
      .where(eq(authUser.id, ownerId));
  } else {
    await db.insert(authUser).values({
      id: ownerId,
      name: ownerName,
      email: ownerEmail,
      emailVerified: true,
    });
  }

  const existingCred = await db
    .select()
    .from(authAccount)
    .where(eq(authAccount.userId, ownerId))
    .limit(1);

  if (existingCred[0]) {
    await db
      .update(authAccount)
      .set({ password: passwordHash, updatedAt: new Date() })
      .where(eq(authAccount.id, existingCred[0].id));
  } else {
    await db.insert(authAccount).values({
      id: randomUUID(),
      accountId: ownerId,
      providerId: "credential",
      userId: ownerId,
      password: passwordHash,
    });
  }

  const existingSettings = await db
    .select()
    .from(ownerSettings)
    .where(eq(ownerSettings.ownerId, ownerId))
    .limit(1);

  const defaultCurrency = (process.env.DEFAULT_CURRENCY ?? "USD").trim().toUpperCase().slice(0, 3) || "USD";
  const defaultTimezone = (process.env.OWNER_TIMEZONE ?? "UTC").trim() || "UTC";

  if (!existingSettings[0]) {
    await db.insert(ownerSettings).values({
      id: "owner",
      ownerId,
      defaultCurrency,
      locale: defaultCurrency === "LKR" ? "en-LK" : "en-US",
      timezone: defaultTimezone,
    });
  }

  const profiles = await db
    .select()
    .from(financeProfiles)
    .where(eq(financeProfiles.ownerId, ownerId))
    .limit(1);

  if (!profiles[0]) {
    const [personal] = await db
      .insert(financeProfiles)
      .values({
        ownerId,
        name: "Personal",
        type: "personal",
        baseCurrency: defaultCurrency,
        color: "#111318",
        sortOrder: 0,
      })
      .returning();

    await db.insert(categories).values([
      { profileId: personal.id, name: "Salary", kind: "income", icon: "briefcase", color: "#13845B", iconBg: "#EAF4F0", isSystem: true },
      { profileId: personal.id, name: "Freelance Income", kind: "income", icon: "laptop", color: "#13845B", iconBg: "#EAF4F0", isSystem: true },
      { profileId: personal.id, name: "Food & Drinks", kind: "expense", icon: "utensils", color: "#13845B", iconBg: "#EAF4F0", isSystem: true },
      { profileId: personal.id, name: "Transportation & Vehicle", kind: "expense", icon: "car", color: "#13845B", iconBg: "#EAF4F0", isSystem: true },
      { profileId: personal.id, name: "Housing & Utilities", kind: "expense", icon: "receipt", color: "#13845B", iconBg: "#EAF4F0", isSystem: true },
    ]);
  }

  console.log(`Owner provisioned successfully for ${ownerEmail} (id: ${ownerId}).`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
