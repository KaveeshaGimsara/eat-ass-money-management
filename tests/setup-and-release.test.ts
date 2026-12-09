import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";
import { POST as setupPost } from "../src/app/api/setup/route";
import { APP_FULL_NAME, APP_NAME, APP_VERSION, CRYPTO_WARNING_TEXT, DONATION_ADDRESSES, KOFI_URL, PUBLIC_REPO_URL } from "../src/lib/app-meta";
import { validateRuntimeEnv } from "../src/lib/env-check";
import { verifySetupToken } from "../src/lib/setup-service";

function verifyBech32Checksum(addr: string): boolean {
  const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
  const sep = addr.lastIndexOf("1");
  if (sep < 1 || sep + 7 > addr.length) return false;
  const hrp = addr.slice(0, sep);
  const dataPart = addr.slice(sep + 1);
  const values: number[] = [];
  for (const ch of dataPart) {
    const idx = CHARSET.indexOf(ch);
    if (idx === -1) return false;
    values.push(idx);
  }
  const polymod = (vals: number[]) => {
    const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    let chk = 1;
    for (const v of vals) {
      const top = chk >> 25;
      chk = ((chk & 0x1ffffff) << 5) ^ v;
      for (let i = 0; i < 5; i++) {
        if ((top >> i) & 1) chk ^= GEN[i];
      }
    }
    return chk;
  };
  const hrpExpand = (s: string) => {
    const ret: number[] = [];
    for (let i = 0; i < s.length; i++) ret.push(s.charCodeAt(i) >> 5);
    ret.push(0);
    for (let i = 0; i < s.length; i++) ret.push(s.charCodeAt(i) & 31);
    return ret;
  };
  return polymod([...hrpExpand(hrp), ...values]) === 1;
}

test("Public branding and approved donation metadata validate cleanly", () => {
  assert.equal(APP_NAME, "EA Money Management");
  assert.equal(APP_FULL_NAME, "Eat Ass Money Management");
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+/);
  assert.equal(PUBLIC_REPO_URL, "https://github.com/KaveeshaGimsara/eat-ass-money-management");
  assert.equal(KOFI_URL, "https://ko-fi.com/W6L3274F5O");
  assert.ok(CRYPTO_WARNING_TEXT.includes("irreversible"));

  const bsc = DONATION_ADDRESSES.find((d) => d.symbol === "BNB / BSC");
  const btc = DONATION_ADDRESSES.find((d) => d.symbol === "BTC");
  const eth = DONATION_ADDRESSES.find((d) => d.symbol === "ETH");

  assert.equal(bsc?.address, "0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288");
  assert.equal(eth?.address, "0x180c393626c0a83d2eC81Ab0CeB9a0Fd12803288");
  assert.equal(btc?.address, "bc1q8sw2762qhn9vvj7z3pxj4d44z0gjfucxxlm5qx");

  assert.match(bsc!.address, /^0x[a-fA-F0-9]{40}$/);
  assert.match(eth!.address, /^0x[a-fA-F0-9]{40}$/);
  assert.equal(verifyBech32Checksum(btc!.address), true);
});

test("Runtime env validation enforces required keys and permits AI-disabled operation", () => {
  const backup = {
    DATABASE_URL: process.env.DATABASE_URL,
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    OWNER_EMAIL: process.env.OWNER_EMAIL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    SETUP_TOKEN: process.env.SETUP_TOKEN,
  };

  try {
    delete process.env.DATABASE_URL;
    delete process.env.BETTER_AUTH_SECRET;
    delete process.env.OWNER_EMAIL;
    delete process.env.GEMINI_API_KEY;
    delete process.env.SETUP_TOKEN;

    const emptyReport = validateRuntimeEnv();
    assert.equal(emptyReport.readyForDatabaseMode, false);
    assert.ok(emptyReport.errors.some((e) => e.includes("DATABASE_URL")));
    assert.ok(emptyReport.errors.some((e) => e.includes("BETTER_AUTH_SECRET")));

    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/ea_test";
    process.env.BETTER_AUTH_SECRET = "a_very_long_synthetic_random_secret_32chars";
    process.env.OWNER_EMAIL = "synthetic-owner@example.com";

    const aiDisabledReport = validateRuntimeEnv();
    assert.equal(aiDisabledReport.readyForDatabaseMode, true);
    assert.equal(aiDisabledReport.aiEnabled, false);
    assert.equal(aiDisabledReport.setupTokenConfigured, false);
  } finally {
    for (const [k, v] of Object.entries(backup)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("verifySetupToken uses constant-time check and rejects weak/mismatched tokens", () => {
  const prev = process.env.SETUP_TOKEN;
  try {
    delete process.env.SETUP_TOKEN;
    assert.equal(verifySetupToken("anything"), false);

    process.env.SETUP_TOKEN = "short";
    assert.equal(verifySetupToken("short"), false);

    process.env.SETUP_TOKEN = "super-secure-one-time-setup-token-123456";
    assert.equal(verifySetupToken("super-secure-one-time-setup-token-123456"), true);
    assert.equal(verifySetupToken("super-secure-one-time-setup-token-000000"), false);
  } finally {
    if (prev === undefined) delete process.env.SETUP_TOKEN;
    else process.env.SETUP_TOKEN = prev;
  }
});

test("POST /api/setup blocks unauthorized setup requests and enforces strong validation", async () => {
  const prevToken = process.env.SETUP_TOKEN;
  try {
    process.env.SETUP_TOKEN = "valid-setup-token-with-sufficient-entropy";

    const unauthReq = new NextRequest("http://localhost:3000/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        setupToken: "wrong-token-of-sufficient-length",
        ownerName: "Owner",
        email: "owner@example.com",
        password: "StrongPassword123!",
        confirmPassword: "StrongPassword123!",
      }),
    });
    const unauthRes = await setupPost(unauthReq);
    assert.equal(unauthRes.status, 403);

    const weakPwReq = new NextRequest("http://localhost:3000/api/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        setupToken: "valid-setup-token-with-sufficient-entropy",
        ownerName: "Owner",
        email: "owner@example.com",
        password: "short",
        confirmPassword: "short",
      }),
    });
    const weakPwRes = await setupPost(weakPwReq);
    assert.equal(weakPwRes.status, 400);
  } finally {
    if (prevToken === undefined) delete process.env.SETUP_TOKEN;
    else process.env.SETUP_TOKEN = prevToken;
  }
});

test("Settings UI wires About & Support tab without exposing private deployment links", () => {
  const settingsSrc = fs.readFileSync(path.join(process.cwd(), "src/components/views/settings-view.tsx"), "utf8");
  assert.ok(settingsSrc.includes('"about_support"'));
  assert.ok(settingsSrc.includes("About & Support"));

  const envExample = fs.readFileSync(path.join(process.cwd(), ".env.example"), "utf8");
  assert.ok(envExample.includes("DATABASE_URL="));
  assert.ok(envExample.includes("BETTER_AUTH_SECRET="));
  assert.ok(envExample.includes("SETUP_TOKEN="));
  assert.equal(/@gmail\.com|-private\b|vercel\.app|AIza[0-9A-Za-z]/i.test(envExample), false);
});
