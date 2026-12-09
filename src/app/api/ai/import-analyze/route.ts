import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { analyzeCsvRowsForImport, type AiContextSummary } from "@/lib/ai/finance-assistant";
import {
  callGeminiGenerateContent,
  extractJsonObjectFromText,
  isGeminiConfigured,
} from "@/lib/ai/gemini-client";
import { apiWriteRateLimiter, extractClientIp } from "@/lib/owner-auth";

const importAnalyzeSchema = z.object({
  consentAccepted: z.boolean(),
  fileName: z.string().min(1).max(200),
  rawText: z.string().min(1).max(2_000_000),
  existingFingerprints: z
    .array(z.object({ amount: z.number(), date: z.string(), description: z.string() }))
    .max(5000)
    .default([]),
  context: z.object({
    activeProfileId: z.string().optional(),
    profiles: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        type: z.enum(["personal", "business"]),
        baseCurrency: z.string(),
      }),
    ),
    accounts: z.array(
      z.object({
        id: z.string(),
        profileId: z.string(),
        name: z.string(),
        type: z.string(),
        currency: z.string(),
      }),
    ),
    categories: z.array(
      z.object({
        id: z.string(),
        profileId: z.string(),
        name: z.string(),
        kind: z.enum(["income", "expense"]),
        parentId: z.string().nullable().optional(),
      }),
    ),
    people: z.array(z.object({ id: z.string(), name: z.string(), relationship: z.string() })),
  }),
});

/**
 * Inspects uploaded CSV/XLSX text, classifies transaction types, suggests categories/subcategories
 * with confidence scores, flags duplicates and paired transfer candidates without storing raw files.
 * When `GEMINI_API_KEY` is configured and consent is accepted, enriches low-confidence row categories
 * using Gemini `gemini-flash-latest`.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req.headers);
  const rate = apiWriteRateLimiter.consume(`ai-import:${ip}`);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = importAnalyzeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid import analysis request." }, { status: 400 });
  }
  if (!parsed.data.consentAccepted) {
    return NextResponse.json(
      { error: "Explicit owner consent is required before analyzing uploaded financial files." },
      { status: 400 },
    );
  }

  try {
    const ctx: AiContextSummary = parsed.data.context;
    const analysis = analyzeCsvRowsForImport(
      parsed.data.rawText,
      parsed.data.fileName,
      ctx,
      parsed.data.existingFingerprints,
    );

    const lowConfRows = analysis.rows.filter((r) => r.confidence !== "high").slice(0, 40);
    if (isGeminiConfigured() && lowConfRows.length > 0) {
      const catNames = Array.from(new Set(ctx.categories.map((c) => c.name))).slice(0, 60);
      const compactRows = lowConfRows.map((r) => ({
        rowIndex: r.rowIndex,
        desc: r.originalDescription.slice(0, 80),
        payee: r.payee.slice(0, 40),
        type: r.suggestedType,
      }));
      const gem = await callGeminiGenerateContent({
        systemInstruction:
          "Classify CSV statement rows into the closest category from AllowedCategories. Return JSON object { suggestions: [{ rowIndex: number, category: string }] }.",
        prompt: `AllowedCategories: ${JSON.stringify(catNames)}\nRows: ${JSON.stringify(compactRows)}`,
        jsonMode: true,
        temperature: 0.1,
      });
      if (gem.ok && gem.text) {
        const parsedJson = extractJsonObjectFromText<{
          suggestions?: Array<{ rowIndex?: number; category?: string }>;
        }>(gem.text);
        if (parsedJson?.suggestions && Array.isArray(parsedJson.suggestions)) {
          const suggMap = new Map<number, string>();
          for (const item of parsedJson.suggestions) {
            if (typeof item.rowIndex === "number" && typeof item.category === "string" && item.category.trim()) {
              suggMap.set(item.rowIndex, item.category.trim());
            }
          }
          for (const row of analysis.rows) {
            const picked = suggMap.get(row.rowIndex);
            if (picked) {
              row.suggestedCategory = picked;
              row.confidence = "medium";
              row.warnings = row.warnings.filter((w) => !w.includes("Low category confidence"));
            }
          }
          analysis.summary.lowConfidenceCount = analysis.rows.filter((x) => x.confidence === "low").length;
        }
      }
    }

    return NextResponse.json({ analysis });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not parse uploaded spreadsheet." },
      { status: 400 },
    );
  }
}
