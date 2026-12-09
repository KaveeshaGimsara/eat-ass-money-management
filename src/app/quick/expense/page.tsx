import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickExpensePage() {
  return renderProtectedQuickPage("expense", "/quick/expense");
}
