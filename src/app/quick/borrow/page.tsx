import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickBorrowPage() {
  return renderProtectedQuickPage("borrow", "/quick/borrow");
}
