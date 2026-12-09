import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { getVerifiedOwnerSession } from "@/lib/server-session";
import { isOwnerInitialized, isSetupTokenConfigured } from "@/lib/setup-service";

export const dynamic = "force-dynamic";

function sanitizeNextPath(raw: string | string[] | undefined): string {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || !val.startsWith("/") || val.startsWith("//") || val.startsWith("/login")) return "/";
  return val;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; reason?: string | string[] }>;
}) {
  const resolved = await searchParams;
  const nextPath = sanitizeNextPath(resolved?.next);
  const reason = Array.isArray(resolved?.reason) ? resolved?.reason[0] : resolved?.reason;
  const owner = await getVerifiedOwnerSession();
  if (owner) {
    redirect(nextPath);
  }
  const initialized = await isOwnerInitialized();
  return (
    <LoginForm
      nextPath={nextPath}
      expired={reason === "expired"}
      showFirstRunSetup={!initialized && isSetupTokenConfigured()}
    />
  );
}
