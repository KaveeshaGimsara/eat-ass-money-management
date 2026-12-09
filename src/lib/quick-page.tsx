import { Suspense } from "react";
import { redirect } from "next/navigation";
import { QuickAiClient } from "@/components/quick/quick-ai-client";
import type { QuickMode } from "@/components/quick/quick-chrome";
import { QuickEntryClient } from "@/components/quick/quick-entry-client";
import { AppLoader } from "@/components/ui/app-loader";
import { getVerifiedOwnerSession } from "@/lib/server-session";

export async function renderProtectedQuickPage(mode: QuickMode, routePath: string) {
  const owner = await getVerifiedOwnerSession();
  if (!owner) {
    redirect(`/login?next=${encodeURIComponent(routePath)}`);
  }
  return (
    <Suspense fallback={<AppLoader label="Quick Entry" sublabel="Loading quick entry..." />}>
      {mode === "ai" ? <QuickAiClient /> : <QuickEntryClient mode={mode} />}
    </Suspense>
  );
}
