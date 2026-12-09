import { redirect } from "next/navigation";
import { SetupForm } from "@/components/auth/setup-form";
import { validateRuntimeEnv } from "@/lib/env-check";
import { getConfiguredOwnerEmail } from "@/lib/owner-auth";
import { isOwnerInitialized, isSetupTokenConfigured } from "@/lib/setup-service";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const initialized = await isOwnerInitialized();
  if (initialized) {
    redirect("/login");
  }
  const envReport = validateRuntimeEnv();
  return (
    <SetupForm
      setupTokenConfigured={isSetupTokenConfigured()}
      ownerEmailConfigured={Boolean(getConfiguredOwnerEmail())}
      aiEnabled={envReport.aiEnabled}
    />
  );
}
