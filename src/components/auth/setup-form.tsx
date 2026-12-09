"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, Loader2, ShieldCheck } from "lucide-react";

const CURRENCIES = ["USD", "EUR", "GBP", "LKR", "SGD", "AUD", "CAD", "INR", "JPY"];
const TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Colombo",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function SetupForm({
  setupTokenConfigured,
  ownerEmailConfigured,
  aiEnabled,
}: {
  setupTokenConfigured: boolean;
  ownerEmailConfigured: boolean;
  aiEnabled: boolean;
}) {
  const [setupToken, setSetupToken] = useState("");
  const [appName, setAppName] = useState("EA Money Management");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("USD");
  const [timezone, setTimezone] = useState("UTC");
  const [profileName, setProfileName] = useState("Personal");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupToken: setupToken.trim(),
          appName: appName.trim(),
          ownerName: ownerName.trim(),
          email: email.trim(),
          password,
          confirmPassword,
          defaultCurrency,
          timezone,
          profileName: profileName.trim() || "Personal",
        }),
      });
      const json = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(json?.error || "Owner initialization failed.");
        setBusy(false);
        return;
      }
      setDone(true);
      setTimeout(() => {
        window.location.replace("/login");
      }, 1000);
    } catch {
      setError("Network failure while contacting the setup endpoint.");
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen grid place-items-center p-5 bg-[#EDF2F6] text-[#111318]">
      <div className="w-full max-w-lg card p-7 sm:p-8 space-y-5">
        <div>
          <img src="/logo-wordmark.png" alt="EA Money Management" className="h-14 w-auto object-contain" />
          <div className="text-xs text-[#626A75] mt-1.5 flex items-center gap-1.5">
            <ShieldCheck size={13} className="text-[#111318]" />
            <span>One-Time First-Run Owner Setup</span>
          </div>
        </div>

        {!setupTokenConfigured || !ownerEmailConfigured ? (
          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E] space-y-2">
            <div className="font-semibold">Server Environment Incomplete for Web Setup</div>
            <p>
              To prevent unauthorized takeover on public hosts, first-run web setup requires both{" "}
              <code>OWNER_EMAIL</code> and a high-entropy <code>SETUP_TOKEN</code> (&ge; 16 characters) in your server
              environment, or initialize privately via CLI: <code>npm run owner:bootstrap</code>.
            </p>
            <Link href="/login" className="inline-block font-semibold text-[#111318] underline">
              Go to Sign in
            </Link>
          </div>
        ) : done ? (
          <div className="rounded-xl border border-[#CDD4DE] bg-[#F5F6F8] p-5 text-center space-y-2">
            <CheckCircle2 size={24} className="mx-auto text-[#111318]" />
            <div className="text-sm font-semibold">Owner Account Initialized</div>
            <p className="text-xs text-[#626A75]">
              First-run setup is now permanently locked. Redirecting to sign in...
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3.5">
            <div className="rounded-xl border border-[#E1E5EA] bg-[#F5F6F8] px-3 py-2 text-xs text-[#626A75]">
              Optional Ass AI: <strong className="text-[#111318]">{aiEnabled ? "GEMINI_API_KEY configured" : "Not configured (manual + offline parser active)"}</strong>
            </div>

            <div>
              <label className="label" htmlFor="setup-token">Setup Token (from server env)</label>
              <input
                id="setup-token"
                type="password"
                className="field"
                value={setupToken}
                onChange={(e) => setSetupToken(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="setup-app-name">Application Name</label>
                <input
                  id="setup-app-name"
                  className="field"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                />
              </div>
              <div>
                <label className="label" htmlFor="setup-profile-name">Initial Financial Profile</label>
                <input
                  id="setup-profile-name"
                  className="field"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="setup-owner-name">Owner Name</label>
                <input
                  id="setup-owner-name"
                  className="field"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="setup-email">Owner Email</label>
                <input
                  id="setup-email"
                  type="email"
                  className="field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Must match OWNER_EMAIL"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="setup-pw">Password (min 8, letters + numbers)</label>
                <input
                  id="setup-pw"
                  type="password"
                  minLength={8}
                  className="field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="setup-pw2">Confirm Password</label>
                <input
                  id="setup-pw2"
                  type="password"
                  minLength={8}
                  className="field"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="setup-currency">Default Currency</label>
                <select
                  id="setup-currency"
                  className="field"
                  value={defaultCurrency}
                  onChange={(e) => setDefaultCurrency(e.target.value)}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="setup-tz">Timezone</label>
                <select
                  id="setup-tz"
                  className="field"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>{tz}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2" role="alert">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} className="primary-btn w-full py-3">
              {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
              <span>Initialize Single Owner</span>
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
