"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Lock, ShieldCheck } from "lucide-react";
import { OWNER_REMEMBER_DEVICE_DAYS } from "@/lib/owner-auth";

const SIGN_IN_TIMEOUT_MS = 20_000;

function sanitizeRedirectTarget(rawPath: string): string {
  if (!rawPath || !rawPath.startsWith("/") || rawPath.startsWith("//") || rawPath.startsWith("/login")) {
    return "/";
  }
  return rawPath;
}

function classifyAuthFailure(status: number, body: { message?: string; error?: string; code?: string } | null): string {
  const code = (body?.code || "").toUpperCase();
  const serverText = body?.error || body?.message || "";

  if (status === 429 || code === "RATE_LIMITED") {
    return serverText || "Too many sign-in attempts. Please wait a minute before trying again.";
  }
  if (status === 408 || status === 504) {
    return "Sign-in request timed out while waiting for the server. Please try again.";
  }
  if (status === 503 || status === 502 || code === "DATABASE_UNAVAILABLE" || code === "OWNER_NOT_CONFIGURED") {
    return serverText || "Authentication service or database is temporarily unavailable. Please try again shortly.";
  }
  if (code === "INVALID_ORIGIN" || code === "MISSING_OR_NULL_ORIGIN") {
    return "Request origin could not be verified. Open the app from its primary URL, reload, and try again.";
  }
  if (status === 401 || status === 403 || code === "INVALID_EMAIL_OR_PASSWORD") {
    return "Invalid email or password.";
  }
  if (status >= 500) {
    return "Authentication server encountered an error. Please try again.";
  }
  return serverText || "Sign-in failed. Please verify your email and password.";
}

export function LoginForm({
  nextPath = "/",
  expired = false,
  showFirstRunSetup = false,
}: {
  nextPath?: string;
  expired?: boolean;
  showFirstRunSetup?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberDevice, setRememberDevice] = useState(true);
  const [phase, setPhase] = useState<"idle" | "signing-in" | "success">("idle");
  const [error, setError] = useState("");

  const busy = phase !== "idle";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setError("You appear to be offline. Connect to Wi-Fi or mobile data and try again.");
      return;
    }

    setPhase("signing-in");
    setError("");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SIGN_IN_TIMEOUT_MS);

    try {
      const res = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: email.trim(),
          password,
          rememberMe: rememberDevice,
        }),
        signal: controller.signal,
      });

      const body = (await res.json().catch(() => null)) as {
        message?: string;
        error?: string;
        code?: string;
      } | null;

      if (!res.ok) {
        setError(classifyAuthFailure(res.status, body));
        setPhase("idle");
        return;
      }

      setPhase("success");
      window.location.replace(sanitizeRedirectTarget(nextPath));
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError("Sign-in request timed out while waiting for the server or database. Please try again.");
      } else if (typeof navigator !== "undefined" && !navigator.onLine) {
        setError("Network connection lost during sign-in. Check your connection and try again.");
      } else {
        setError(
          "Could not reach the authentication server on this address. Verify the app server is running and reload this page.",
        );
      }
      setPhase("idle");
    } finally {
      clearTimeout(timer);
    }
  }

  return (
    <main className="min-h-screen grid place-items-center p-5 bg-[#EDF2F6] text-[#111318]">
      <div className="w-full max-w-md card p-8 relative overflow-hidden">
        {busy && (
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#E5EAF0] overflow-hidden" aria-hidden="true">
            <div className="h-full w-1/3 bg-[#08090B] ea-indeterminate" />
          </div>
        )}

        <div className="mb-7">
          <img
            src="/logo-wordmark.png"
            alt="EA Money Management logo"
            className="h-16 w-auto object-contain"
          />
          <div className="text-xs text-[#626A75] mt-1.5 flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[#111318]" />
            <span>Private single-owner finance ledger · Sign-in required</span>
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[#111318]">Owner sign in</h1>
        <p className="text-sm text-[#626A75] mt-2 mb-6">
          Sign in with your provisioned owner account to access your Personal and Business financial profiles.
        </p>

        {expired && !error && (
          <p
            className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-lg px-3 py-2 mb-4"
            role="status"
          >
            Your session expired or you signed out. Please sign in to continue.
          </p>
        )}

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="label" htmlFor="owner-email">
              Owner email
            </label>
            <input
              id="owner-email"
              className="field"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="owner-password">
              Password
            </label>
            <input
              id="owner-password"
              className="field"
              type="password"
              autoComplete="current-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={busy}
              required
            />
          </div>

          <label
            htmlFor="remember-device"
            className="flex items-start gap-2.5 p-3 rounded-[10px] border border-[#E1E5EA] bg-[#F5F6F8] cursor-pointer select-none"
          >
            <input
              id="remember-device"
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              disabled={busy}
              className="mt-0.5 h-4 w-4 rounded border-[#CDD4DE] accent-[#08090B]"
            />
            <span className="text-xs leading-snug">
              <span className="block font-medium text-[#111318]">
                Remember this device for {OWNER_REMEMBER_DEVICE_DAYS} days
              </span>
              <span className="block text-[#626A75] mt-0.5">
                Keep this browser signed in for {OWNER_REMEMBER_DEVICE_DAYS} days. Uncheck on shared devices.
              </span>
            </span>
          </label>

          {error && (
            <p className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2" role="alert">
              {error}
            </p>
          )}

          <button className="primary-btn w-full py-3" disabled={busy}>
            {phase === "signing-in" ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Signing in...</span>
              </>
            ) : phase === "success" ? (
              <>
                <CheckCircle2 size={16} className="animate-pulse" />
                <span>
                  {rememberDevice
                    ? `Device remembered (${OWNER_REMEMBER_DEVICE_DAYS}d) · Opening ledger...`
                    : "Signed in · Opening ledger..."}
                </span>
              </>
            ) : (
              <>
                <Lock size={16} />
                <span>Sign in</span>
              </>
            )}
          </button>
        </form>

        <p className="text-xs text-[#626A75] mt-7 text-center leading-relaxed">
          Public registration is disabled. Owner credentials are provisioned privately via the CLI or setup token.
        </p>
        {showFirstRunSetup && (
          <div className="mt-3 text-center">
            <Link href="/setup" className="text-xs font-semibold text-[#111318] underline">
              First time here? Complete one-time owner setup &rarr;
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
