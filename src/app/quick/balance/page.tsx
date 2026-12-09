import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickBalancePage() {
  return renderProtectedQuickPage("balance", "/quick/balance");
}
