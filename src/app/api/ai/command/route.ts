import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  buildAnalyticalResponse,
  isConversationalFinanceQuestion,
  parseFinancialCommandLocally,
  sanitizeAiActionProposal,
  suggestQuickTemplatesForInstruction,
  type AiContextSummary,
} from "@/lib/ai/finance-assistant";
import {
  callGeminiGenerateContent,
  extractJsonObjectFromText,
  isGeminiConfigured,
} from "@/lib/ai/gemini-client";
import { apiWriteRateLimiter, extractClientIp } from "@/lib/owner-auth";

const commandReqSchema = z.object({
  instruction: z.string().min(2).max(600),
  resolvedAccountId: z.string().optional(),
  resolvedDestAccountId: z.string().optional(),
  resolvedTargetId: z.string().optional(),
  consentAccepted: z.boolean().default(true),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(1000),
      }),
    )
    .max(10)
    .optional(),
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
        bankName: z.string().nullable().optional(),
        type: z.string(),
        currency: z.string(),
        balance: z.number().optional(),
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
    financialSummary: z
      .object({
        currency: z.string(),
        netWorth: z.number(),
        income: z.number(),
        expenses: z.number(),
        cashFlow: z.number(),
        accountCount: z.number(),
        openDebtsTotal: z.number(),
        openLoansTotal: z.number(),
        topCategories: z.array(z.object({ name: z.string(), amount: z.number() })).optional(),
      })
      .optional(),
    periodMetrics: z
      .object({
        thisMonthIncome: z.number(),
        thisMonthExpenses: z.number(),
        lastMonthIncome: z.number(),
        lastMonthExpenses: z.number(),
        thisYearIncome: z.number(),
        thisYearExpenses: z.number(),
        thisYearSaved: z.number(),
        thisMonthTopCategories: z.array(z.object({ name: z.string(), amount: z.number() })).optional(),
      })
      .optional(),
    profileSummaries: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          type: z.string(),
          currency: z.string(),
          netBalance: z.number(),
          income: z.number(),
          expenses: z.number(),
        }),
      )
      .optional(),
    budgets: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          categoryName: z.string().optional(),
          amount: z.number(),
          currency: z.string(),
          period: z.string(),
        }),
      )
      .optional(),
    upcomingBills: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          amount: z.number(),
          currency: z.string(),
          dueDate: z.string(),
          status: z.string(),
        }),
      )
      .optional(),
    subscriptions: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          amount: z.number(),
          currency: z.string(),
          billingCycle: z.string(),
          nextRenewalDate: z.string(),
          isActive: z.boolean(),
        }),
      )
      .optional(),
    recurringTransactions: z
      .array(
        z.object({
          id: z.string(),
          description: z.string(),
          amount: z.number(),
          currency: z.string(),
          frequency: z.string(),
          kind: z.string(),
        }),
      )
      .optional(),
    fixedDeposits: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          bankName: z.string(),
          principal: z.number(),
          rate: z.number(),
          currency: z.string(),
          maturityDate: z.string(),
          estimatedInterest: z.number(),
        }),
      )
      .optional(),
    savingsGoals: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          targetAmount: z.number(),
          currentAmount: z.number(),
          currency: z.string(),
        }),
      )
      .optional(),
    investments: z
      .array(
        z.object({
          id: z.string(),
          symbol: z.string(),
          name: z.string(),
          quantity: z.number(),
          currentPrice: z.number(),
          currency: z.string(),
        }),
      )
      .optional(),
    warranties: z
      .array(
        z.object({
          id: z.string(),
          productName: z.string(),
          merchant: z.string().nullable().optional(),
          purchasePrice: z.number(),
          currency: z.string(),
          expiryDate: z.string(),
        }),
      )
      .optional(),
    labels: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          isProject: z.boolean(),
        }),
      )
      .optional(),
    obligations: z
      .array(
        z.object({
          id: z.string().optional(),
          personId: z.string().optional(),
          personName: z.string(),
          description: z.string().optional(),
          direction: z.enum(["debt", "loan"]),
          outstanding: z.number(),
          currency: z.string(),
          dueDate: z.string().nullable().optional(),
          status: z.string(),
        }),
      )
      .optional(),
    recentTransactions: z
      .array(
        z.object({
          id: z.string(),
          date: z.string(),
          kind: z.enum(["income", "expense"]),
          amount: z.number(),
          currency: z.string(),
          category: z.string(),
          description: z.string(),
          profileName: z.string(),
          accountName: z.string(),
        }),
      )
      .max(200)
      .optional(),
    templates: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          categoryName: z.string(),
          amount: z.number().nullable().optional(),
          kind: z.enum(["income", "expense"]),
        }),
      )
      .optional(),
  }),
});

function buildMinimalMetadata(ctx: AiContextSummary) {
  return {
    profiles: ctx.profiles.map((p) => ({ id: p.id, name: p.name, type: p.type, currency: p.baseCurrency })),
    accounts: ctx.accounts.map((a) => ({
      id: a.id,
      profileId: a.profileId,
      name: a.name,
      ...(a.bankName ? { bankName: a.bankName } : {}),
      type: a.type,
      currency: a.currency,
      ...(a.balance !== undefined ? { balance: a.balance } : {}),
    })),
    categories: ctx.categories.slice(0, 140).map((c) => ({ id: c.id, name: c.name, kind: c.kind, parentId: c.parentId ?? null })),
    people: ctx.people.map((p) => ({ id: p.id, name: p.name, relationship: p.relationship })),
    financialSummary: ctx.financialSummary ?? null,
    periodMetrics: ctx.periodMetrics ?? null,
    profileSummaries: ctx.profileSummaries ?? [],
    budgets: ctx.budgets?.slice(0, 15) ?? [],
    upcomingBills: ctx.upcomingBills?.slice(0, 15) ?? [],
    subscriptions: ctx.subscriptions?.slice(0, 15) ?? [],
    recurringTransactions: ctx.recurringTransactions?.slice(0, 15) ?? [],
    fixedDeposits: ctx.fixedDeposits?.slice(0, 15) ?? [],
    savingsGoals: ctx.savingsGoals?.slice(0, 15) ?? [],
    investments: ctx.investments?.slice(0, 15) ?? [],
    warranties: ctx.warranties?.slice(0, 15) ?? [],
    labels: ctx.labels?.slice(0, 20) ?? [],
    obligations: ctx.obligations?.slice(0, 20) ?? [],
    recentTransactions: ctx.recentTransactions?.slice(0, 50) ?? [],
    templates: ctx.templates?.slice(0, 15) ?? [],
  };
}

/**
 * Parses a natural-language financial instruction OR answers a personal-finance question
 * using Google Gemini (`gemini-flash-latest` via `X-goog-api-key`) when configured, with
 * deterministic offline parsing fallback so the assistant works cleanly without external keys.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req.headers);
  const rate = apiWriteRateLimiter.consume(`ai-cmd:${ip}`);
  if (!rate.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = commandReqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid AI command payload." }, { status: 400 });
  }

  const { instruction, context, resolvedAccountId, resolvedDestAccountId, resolvedTargetId, consentAccepted, history = [] } = parsed.data;
  const ctx: AiContextSummary = context;
  const templateSuggestions = suggestQuickTemplatesForInstruction(instruction, ctx);
  const historyBlock =
    history.length > 0
      ? `\n\nRecentConversation:\n${history.slice(-6).map((h) => `${h.role.toUpperCase()}: ${h.content}`).join("\n")}`
      : "";
  const isQuestion = !resolvedAccountId && !resolvedDestAccountId && !resolvedTargetId && isConversationalFinanceQuestion(instruction);

  // 1. Conversational Q&A / Analysis path (read-only answer backed by deterministic facts)
  if (isQuestion) {
    const analytical = buildAnalyticalResponse(instruction, ctx);
    if (isGeminiConfigured() && consentAccepted) {
      const meta = buildMinimalMetadata(ctx);
      const gem = await callGeminiGenerateContent({
        systemInstruction:
          "You are the private single-owner AI finance assistant inside a personal & business money tracker. Answer concisely in 2-5 crisp bullet points or sentences using ONLY the provided DeterministicFacts, RecentConversation, and Owner Financial Context. Never invent numbers, never mention multi-user features, and never claim you already executed a write.",
        prompt: `DeterministicFacts:\n${analytical.answer}\n\nOwner Financial Context:\n${JSON.stringify(meta)}${historyBlock}\n\nOwner Question:\n${instruction}`,
        jsonMode: false,
        temperature: 0.2,
      });
      if (gem.ok && gem.text) {
        return NextResponse.json({
          provider: "gemini",
          model: gem.model,
          kind: "answer",
          answer: gem.text,
          matchingTemplates: templateSuggestions.matchingTemplates,
          suggestedTemplatePattern: templateSuggestions.suggestedTemplatePattern,
          navigateFilter: analytical.navigateFilter,
        });
      }
    }

    return NextResponse.json({
      provider: "local-parser",
      kind: "answer",
      answer: analytical.answer,
      matchingTemplates: templateSuggestions.matchingTemplates,
      suggestedTemplatePattern: templateSuggestions.suggestedTemplatePattern,
      navigateFilter: analytical.navigateFilter,
    });
  }

  // 2. Action extraction path (always returns structured preview requiring explicit confirmation)
  const localProposal = {
    ...parseFinancialCommandLocally(
      instruction,
      ctx,
      resolvedAccountId,
      resolvedDestAccountId,
      resolvedTargetId,
    ),
    actionId: randomUUID(),
  };

  if (isGeminiConfigured() && consentAccepted && !localProposal.isDestructiveBlocked) {
    const meta = buildMinimalMetadata(ctx);
    const gem = await callGeminiGenerateContent({
      systemInstruction:
        "Extract a single-owner financial CRUD action as strict JSON matching ProposedAiAction. Understand English, Sinhala (සිංහල), and mixed Sinhala-English (Singlish) instructions accurately. Supported destinations include create, update, and delete routes: transaction_income, transaction_expense, transaction_update, transaction_delete, transfer, debt_loan_create, debt_loan_update, debt_loan_delete, debt_loan_payment, fixed_deposit_create, fixed_deposit_rate_update, fixed_deposit_update, fixed_deposit_delete, fd_interest_credit, account_create, account_update, account_delete, profile_create, profile_update, profile_delete, category_create, category_update, category_delete, budget_create, budget_update, budget_delete, bill_create, bill_update, bill_delete, subscription_create, subscription_update, subscription_delete, subscription_toggle, recurring_create, recurring_update, recurring_delete, recurring_toggle, person_create, person_update, person_delete, savings_goal_create, savings_goal_update, savings_goal_delete, investment_create, investment_update, investment_delete, warranty_create, warranty_update, warranty_delete, label_create, label_update, label_delete, shopping_item_add, template_create, template_delete. For any *_update, *_delete, or *_toggle action, set fields.targetId to the exact matching record id from AllowedContext (or set needsClarification:true with clarificationOptions if multiple match). Use RecentConversation for follow-ups like 'that one' or 'the first one'. Use ONLY ids/names present in AllowedContext. Never claim an action is already saved.",
      prompt: `AllowedContext:\n${JSON.stringify(meta)}${historyBlock}\n\nBaselineLocalParse:\n${JSON.stringify(localProposal)}\n\nInstruction:\n${instruction}\n\nReturn refined JSON object with destination, summary, targetModuleNav, confidence, needsClarification, clarificationQuestion, clarificationOptions, missingFields, fields.`,
      jsonMode: true,
      temperature: 0.1,
    });

    if (gem.ok && gem.text) {
      const obj = extractJsonObjectFromText<Record<string, unknown>>(gem.text);
      if (obj) {
        const sanitized = sanitizeAiActionProposal(obj, localProposal, ctx);
        if (sanitized) {
          return NextResponse.json({
            provider: "gemini",
            model: gem.model,
            kind: "action",
            matchingTemplates: templateSuggestions.matchingTemplates,
            suggestedTemplatePattern: templateSuggestions.suggestedTemplatePattern,
            proposal: { ...sanitized, actionId: localProposal.actionId },
          });
        }
      }
    }
  }

  const openAiKey = process.env.OPENAI_API_KEY;
  if (openAiKey && consentAccepted && !localProposal.needsClarification) {
    try {
      const llmRes = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                "Extract a single-owner personal finance action as JSON matching ProposedAiAction without inventing accounts/people/values. Allowed metadata only: " +
                JSON.stringify(buildMinimalMetadata(ctx)),
            },
            { role: "user", content: instruction },
          ],
        }),
      });
      if (llmRes.ok) {
        const llmData = await llmRes.json();
        const content = JSON.parse(llmData.choices?.[0]?.message?.content ?? "{}") as Record<string, unknown>;
        const sanitized = sanitizeAiActionProposal(content, localProposal, ctx);
        if (sanitized) {
          return NextResponse.json({
            provider: "openai",
            kind: "action",
            proposal: sanitized,
          });
        }
      }
    } catch {
      // Gracefully degrade to deterministic local parser
    }
  }

  return NextResponse.json({
    provider: "local-parser",
    kind: "action",
    matchingTemplates: templateSuggestions.matchingTemplates,
    suggestedTemplatePattern: templateSuggestions.suggestedTemplatePattern,
    proposal: localProposal,
  });
}
