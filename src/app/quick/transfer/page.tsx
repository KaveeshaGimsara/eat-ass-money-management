import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickTransferPage() {
  return renderProtectedQuickPage("transfer", "/quick/transfer");
}
