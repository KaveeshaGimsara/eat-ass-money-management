import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickRepaymentPage() {
  return renderProtectedQuickPage("repayment", "/quick/repayment");
}
