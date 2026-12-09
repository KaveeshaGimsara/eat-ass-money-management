import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { parseFinancialCommandLocally, type AiContextSummary } from "../src/lib/ai/finance-assistant";
import { GET as financeGet } from "../src/app/api/finance/route";

const MOCK_CTX: AiContextSummary = {
  activeProfileId: "prof-1",
  profiles: [{ id: "prof-1", name: "Personal", type: "personal", baseCurrency: "LKR" }],
  accounts: [
    { id: "acc-chk", profileId: "prof-1", name: "CHK", bankName: "Main Checking Bank", type: "bank", currency: "USD", balance: 1250.5 },
    { id: "acc-sav", profileId: "prof-1", name: "SAV", bankName: "Reserve Savings Bank", type: "bank", currency: "USD", balance: 4500.0 },
    { id: "acc-cash", profileId: "prof-1", name: "Cash", bankName: null, type: "cash", currency: "USD", balance: 120 },
  ],
  categories: [
    { id: "cat-groc", profileId: "prof-1", name: "Groceries", kind: "expense", parentId: "cat-food" },
    { id: "cat-trans", profileId: "prof-1", name: "Public Transit", kind: "expense", parentId: "cat-veh" },
    { id: "cat-sal", profileId: "prof-1", name: "Salary", kind: "income", parentId: null },
  ],
  people: [{ id: "per-alex", name: "Alex", relationship: "friend" }],
  obligations: [
    {
      id: "loan-alex",
      personId: "per-alex",
      personName: "Alex",
      description: "Owner -> Alex",
      direction: "loan",
      outstanding: 200,
      currency: "USD",
      status: "open",
    },
  ],
};

test("1. PWA manifest, EA pumpkin icons, and secure non-leaking service worker", () => {
  const manifestRaw = fs.readFileSync(path.join(process.cwd(), "public/manifest.webmanifest"), "utf8");
  const manifest = JSON.parse(manifestRaw) as {
    display: string;
    icons: Array<{ src: string; sizes: string }>;
    shortcuts: Array<{ url: string; name: string }>;
  };
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((i) => i.src === "/icon-192.png" && i.sizes === "192x192"));
  assert.ok(manifest.icons.some((i) => i.src === "/icon-512.png" && i.sizes === "512x512"));
  assert.ok(fs.existsSync(path.join(process.cwd(), "public/icon-192.png")));
  assert.ok(fs.existsSync(path.join(process.cwd(), "public/icon-512.png")));

  const shortcutUrls = manifest.shortcuts.map((s) => s.url);
  for (const required of ["/quick/expense", "/quick/income", "/quick/transfer", "/quick/ai", "/quick"]) {
    assert.ok(shortcutUrls.includes(required), `Manifest shortcut missing ${required}`);
  }

  const swSrc = fs.readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");
  assert.ok(swSrc.includes('url.pathname.startsWith("/api/")'));
  assert.ok(swSrc.includes('req.mode === "navigate"'));
  assert.ok(swSrc.includes("skipWaiting"));
  assert.ok(swSrc.includes("clients.claim"));
});

test("2. All 9 dedicated /quick routes exist, enforce auth, and avoid heavy dashboard bundles", () => {
  const routes = [
    "src/app/quick/page.tsx",
    "src/app/quick/expense/page.tsx",
    "src/app/quick/income/page.tsx",
    "src/app/quick/transfer/page.tsx",
    "src/app/quick/lend/page.tsx",
    "src/app/quick/borrow/page.tsx",
    "src/app/quick/repayment/page.tsx",
    "src/app/quick/balance/page.tsx",
    "src/app/quick/ai/page.tsx",
  ];
  for (const rel of routes) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.ok(src.includes("renderProtectedQuickPage"), `${rel} must use auth-protected quick wrapper`);
    assert.equal(src.includes("FinanceApp"), false, `${rel} must not load heavy FinanceApp`);
  }

  const quickShellSrc = fs.readFileSync(path.join(process.cwd(), "src/components/quick/quick-entry-client.tsx"), "utf8");
  const quickAiSrc = fs.readFileSync(path.join(process.cwd(), "src/components/quick/quick-ai-client.tsx"), "utf8");
  for (const banned of ["recharts", "xlsx", "jspdf", "Sparkles"]) {
    assert.equal(quickShellSrc.includes(banned), false, `quick-entry-client must not include ${banned}`);
    assert.equal(quickAiSrc.includes(banned), false, `quick-ai-client must not include ${banned}`);
  }
});

test("3. Ass AI quick entry parses English, Sinhala, and mixed Sinhala-English with alias matching", () => {
  const grocery = parseFinancialCommandLocally("Spent 50 at Fresh Market groceries from Main Checking Bank.", MOCK_CTX);
  assert.equal(grocery.destination, "transaction_expense");
  assert.equal(grocery.fields.amount, 50);
  assert.equal(grocery.fields.accountId, "acc-chk");
  assert.equal(grocery.fields.categoryName, "Groceries");

  const alex = parseFinancialCommandLocally("Received 200 from Alex.", MOCK_CTX);
  assert.equal(alex.destination, "debt_loan_payment");
  assert.equal(alex.fields.amount, 200);
  assert.equal(alex.fields.personId, "per-alex");

  const sinhalaBus = parseFinancialCommandLocally("බස් එකට 120 cash වලින්", MOCK_CTX);
  assert.equal(sinhalaBus.destination, "transaction_expense");
  assert.equal(sinhalaBus.fields.amount, 120);
  assert.equal(sinhalaBus.fields.accountId, "acc-cash");
  assert.equal(sinhalaBus.fields.categoryName, "Public Transit");

  const singlishGrocery = parseFinancialCommandLocally("Supermarket eken 850 SAV eken", MOCK_CTX);
  assert.equal(singlishGrocery.destination, "transaction_expense");
  assert.equal(singlishGrocery.fields.amount, 850);
  assert.equal(singlishGrocery.fields.accountId, "acc-sav");
});

test("4. Quick API scope=quick fails closed without auth and Mobile & Quick Actions settings exist", async () => {
  const res = await financeGet(new NextRequest("http://localhost:3000/api/finance?scope=quick"));
  assert.ok([401, 503].includes(res.status));

  const apiSrc = fs.readFileSync(path.join(process.cwd(), "src/app/api/finance/route.ts"), "utf8");
  assert.ok(apiSrc.includes('scope === "quick"'));
  assert.ok(apiSrc.includes("quickEntry"));

  const settingsSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/settings-view.tsx"), "utf8");
  const mobileSettingsSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/settings-mobile-quick-view.tsx"), "utf8");
  assert.ok(settingsSrc.includes("Mobile & Quick Actions"));
  assert.ok(mobileSettingsSrc.includes("Install Web App"));
  assert.ok(mobileSettingsSrc.includes("Add to Home screen"));
  assert.ok(mobileSettingsSrc.includes("Default Account"));
});
