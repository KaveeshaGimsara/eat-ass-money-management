# Google Gemini & Ass AI Setup Guide

EA Money Management works completely without any AI provider key. When `GEMINI_API_KEY` is absent, **Ass AI** uses deterministic zero-key local parsing and stays strictly offline inside your server.

If you want natural-language parsing across Sinhala, English, mixed queries, complex phrasing, and CSV/text import categorization hints, you can optionally connect your own Google Gemini API key.

---

## 1. Obtain Your Own Gemini API Key

1. Visit Google AI Studio: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Sign in with your Google account.
3. Create a new Google Cloud project or select an existing one.
4. Click **Create API key**.
5. Apply API restrictions where appropriate inside Google Cloud Console.
6. Copy the generated key securely. Never commit it to Git and never expose it via `NEXT_PUBLIC_*`.

---

## 2. Configure Server-Side Environment Variables

Add the following to `.env.local` (or your Vercel project's **Server Environment Variables**):

```env
GEMINI_API_KEY=your_own_gemini_api_key_here
# Optional model override (default: gemini-flash-latest)
GEMINI_MODEL=gemini-3.8-flash
```

Always check the official Google Gemini API Models page for currently supported model IDs and deprecation notices:
[https://ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models)

Restart your development server (or redeploy on Vercel) whenever environment variables change.

---

## 3. Quotas, Limits & Billing

- Google AI Studio offers a free tier with requests-per-minute and tokens-per-minute limits, as well as pay-as-you-go billing depending on your Google Cloud project setup.
- Monitor your quota and billing alerts inside Google AI Studio / Google Cloud Console.
- To **disable external Gemini requests immediately**, remove or clear `GEMINI_API_KEY` and restart/redeploy. Manual entry and local Ass AI parsing continue working immediately.

---

## 4. Privacy & Security Model

Self-hosting EA Money Management means your database stays yours, **but** calling Google Gemini sends the prompt context needed for that AI request to Google's servers under Google's Gemini API terms.

Built-in safeguards in this codebase:
- **Explicit Consent:** AI requests require explicit owner AI consent before calling external LLM endpoints.
- **No Browser Key Exposure:** Calls go exclusively through authenticated Next.js API routes (`/api/ai/command`, `/api/ai/import-analyze`) using `src/lib/ai/gemini-client.ts`.
- **Minimized Context:** Ass AI passes structured account/category names and aggregate period summaries—never raw full database dumps, credentials, or session tokens.
- **Preview Confirmation Before Writes:** Natural-language commands produce an editable preview and require explicit owner confirmation before mutating database balances or creating ledger records.
- **Idempotency Protected:** Confirmed AI actions send idempotency keys through the same validated financial handlers as manual UI forms.
