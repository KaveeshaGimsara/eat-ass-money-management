import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import {
  isDisallowedAuthEndpoint,
  isOwnerEmail,
  normalizeEmail,
  OWNER_REMEMBER_DEVICE_DAYS,
  OWNER_SESSION_MAX_AGE_SECONDS,
  SlidingWindowRateLimiter,
} from "../src/lib/owner-auth";
import { GET as authGet, OPTIONS as authOptions, POST as authPost } from "../src/app/api/auth/[...all]/route";
import { resolveTrustedOriginsForRequest } from "../src/lib/auth";
import { GET as financeGet, POST as financePost } from "../src/app/api/finance/route";

test("1 & 3. Allow-listed owner email check normalizes case and rejects non-owner emails", () => {
  assert.equal(normalizeEmail("  Owner@Example.COM "), "owner@example.com");
  assert.equal(isOwnerEmail("Owner@Example.com", "owner@example.com"), true);
  assert.equal(isOwnerEmail("other@example.com", "owner@example.com"), false);
  assert.equal(isOwnerEmail("", "owner@example.com"), false);
  assert.equal(isOwnerEmail("owner@example.com", null), false);
});

test("2. Public sign-up and multi-user auth endpoints are blocked with HTTP 403", async () => {
  assert.equal(isDisallowedAuthEndpoint("/api/auth/sign-up/email"), true);
  assert.equal(isDisallowedAuthEndpoint("/api/auth/signup"), true);
  assert.equal(isDisallowedAuthEndpoint("/api/auth/organization/create"), true);
  assert.equal(isDisallowedAuthEndpoint("/api/auth/sign-in/email"), false);

  const reqPost = new NextRequest("http://localhost:3000/api/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ email: "intruder@example.com", password: "password123", name: "Intruder" }),
  });
  const resPost = await authPost(reqPost);
  assert.equal(resPost.status, 403);

  const reqGet = new NextRequest("http://localhost:3000/api/auth/sign-up/email", { method: "GET" });
  const resGet = await authGet(reqGet);
  assert.equal(resGet.status, 403);
});

test("1b. Non-allow-listed email is rejected on sign-in and rate limiter throttles brute force", async () => {
  const prevOwner = process.env.OWNER_EMAIL;
  process.env.OWNER_EMAIL = "owner@example.com";

  try {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    assert.equal(limiter.consume("127.0.0.1", 1000).allowed, true);
    assert.equal(limiter.consume("127.0.0.1", 2000).allowed, true);
    const blocked = limiter.consume("127.0.0.1", 3000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    const req = new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "attacker@example.com", password: "password123" }),
    });
    const res = await authPost(req);
    // Either 403 (non-owner rejected) or 503 (if DB not configured in test env, still never signs in)
    assert.ok([403, 503].includes(res.status));
    if (res.status === 403) {
      const json = await res.json();
      assert.match(json.error, /invalid email or password/i);
    }
  } finally {
    if (prevOwner === undefined) delete process.env.OWNER_EMAIL;
    else process.env.OWNER_EMAIL = prevOwner;
  }
});

test("1c. Unauthenticated finance API requests fail closed (401 or 503 when DB unconfigured)", async () => {
  const getRes = await financeGet(new NextRequest("http://localhost:3000/api/finance"));
  assert.ok([401, 503].includes(getRes.status));

  const postReq = new NextRequest("http://localhost:3000/api/finance", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "profile.create", name: "Business X", type: "business" }),
  });
  const postRes = await financePost(postReq);
  assert.ok([401, 503].includes(postRes.status));
});

test("1d. Mandatory sign-in guards protected pages & device remember window is 15 days", () => {
  assert.equal(OWNER_REMEMBER_DEVICE_DAYS, 15);
  assert.equal(OWNER_SESSION_MAX_AGE_SECONDS, 60 * 60 * 24 * 15);

  const authSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/auth.ts"), "utf8");
  assert.ok(authSrc.includes("OWNER_SESSION_MAX_AGE_SECONDS"));

  for (const rel of ["src/app/page.tsx", "src/app/transactions/page.tsx", "src/app/analytics/page.tsx"]) {
    const src = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.ok(src.includes("getVerifiedOwnerSession"), `${rel} must verify owner session`);
    assert.ok(src.includes('redirect("/login")'), `${rel} must redirect unauthenticated requests to /login`);
  }

  const loginFormSrc = fs.readFileSync(path.join(process.cwd(), "src/components/auth/login-form.tsx"), "utf8");
  assert.ok(loginFormSrc.includes("rememberMe: rememberDevice"));
  assert.ok(loginFormSrc.includes("Remember this device"));
});

test("1e. Sign-in removes hardcoded localhost client URLs, rejects untrusted CORS preflight, and trusts reverse proxy hosts", async () => {
  const clientSrc = fs.readFileSync(path.join(process.cwd(), "src/lib/auth-client.ts"), "utf8");
  const loginFormSrc = fs.readFileSync(path.join(process.cwd(), "src/components/auth/login-form.tsx"), "utf8");
  assert.equal(clientSrc.includes("localhost:3000"), false, "auth-client must not hardcode localhost:3000");
  assert.equal(loginFormSrc.includes("localhost:3000"), false, "login-form must not hardcode localhost:3000");
  assert.ok(loginFormSrc.includes('fetch("/api/auth/sign-in/email"'));
  assert.ok(loginFormSrc.includes('credentials: "include"'));
  assert.ok(loginFormSrc.includes("AbortController"));

  const proxyReq = new NextRequest("http://internal:3000/api/auth/sign-in/email", {
    headers: {
      host: "internal:3000",
      "x-forwarded-host": "finance.example.com",
      "x-forwarded-proto": "https",
    },
  });
  const trusted = resolveTrustedOriginsForRequest(proxyReq);
  assert.ok(trusted.includes("https://finance.example.com"));
  assert.equal(trusted.includes("*"), false);

  const evilOpt = new NextRequest("http://localhost:3000/api/auth/sign-in/email", {
    method: "OPTIONS",
    headers: { origin: "https://evil.example.com", host: "localhost:3000" },
  });
  const evilRes = await authOptions(evilOpt);
  assert.equal(evilRes.status, 403);

  const goodOpt = new NextRequest("http://10.4.2.2:3000/api/auth/sign-in/email", {
    method: "OPTIONS",
    headers: { origin: "http://10.4.2.2:3000", host: "10.4.2.2:3000" },
  });
  const goodRes = await authOptions(goodOpt);
  assert.equal(goodRes.status, 204);
  assert.equal(goodRes.headers.get("Access-Control-Allow-Origin"), "http://10.4.2.2:3000");
});
