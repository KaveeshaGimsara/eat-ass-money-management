import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { categories, financeProfiles, transactions } from "@/lib/db/schema";
import { getVerifiedOwnerSession } from "@/lib/server-session";

/**
 * Server-side SQL aggregation endpoint for owner analytics.
 * Uses indexed (profile_id, occurred_at) and (category_id, occurred_at) columns and
 * excludes transfers, deleted, and archived records from Income / Expense totals.
 */
export async function GET(req: NextRequest) {
  if (!db) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const owner = await getVerifiedOwnerSession();
  if (!owner) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  const profileRows = await db
    .select({ id: financeProfiles.id })
    .from(financeProfiles)
    .where(eq(financeProfiles.ownerId, owner.id));
  const ownedIds = profileRows.map((p) => p.id);
  if (!ownedIds.length) {
    return NextResponse.json({ totals: [], byCategory: [] });
  }

  const reqProfileId = req.nextUrl.searchParams.get("profileId");
  const startIso = req.nextUrl.searchParams.get("start");
  const endIso = req.nextUrl.searchParams.get("end");
  const currency = req.nextUrl.searchParams.get("currency") || "LKR";

  const scopedProfileIds =
    reqProfileId && reqProfileId !== "all" && ownedIds.includes(reqProfileId)
      ? [reqProfileId]
      : ownedIds;

  const filters = [
    inArray(transactions.profileId, scopedProfileIds),
    eq(transactions.isDeleted, false),
    eq(transactions.isArchived, false),
    eq(transactions.currency, currency),
    sql`${transactions.transactionType} not in ('transfer', 'investment_buy', 'investment_sell', 'adjustment')`,
  ];
  if (startIso) filters.push(gte(transactions.occurredAt, new Date(startIso)));
  if (endIso) filters.push(lte(transactions.occurredAt, new Date(endIso)));

  const [totals, byCategory] = await Promise.all([
    db
      .select({
        kind: transactions.kind,
        totalAmount: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
        txCount: sql<number>`count(*)::int`,
      })
      .from(transactions)
      .where(and(...filters))
      .groupBy(transactions.kind),
    db
      .select({
        categoryId: transactions.categoryId,
        categoryName: sql<string>`coalesce(${categories.name}, 'Uncategorised')`,
        kind: transactions.kind,
        totalAmount: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
        txCount: sql<number>`count(*)::int`,
      })
      .from(transactions)
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(and(...filters))
      .groupBy(transactions.categoryId, categories.name, transactions.kind),
  ]);

  return NextResponse.json({
    totals: totals.map((r) => ({ ...r, totalAmount: Number(r.totalAmount) })),
    byCategory: byCategory.map((c) => ({ ...c, totalAmount: Number(c.totalAmount) })),
  });
}
