import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickIncomePage() {
  return renderProtectedQuickPage("income", "/quick/income");
}
