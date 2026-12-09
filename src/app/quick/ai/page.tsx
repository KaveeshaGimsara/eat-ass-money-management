import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickAiPage() {
  return renderProtectedQuickPage("ai", "/quick/ai");
}
