import { renderProtectedQuickPage } from "@/lib/quick-page";
export const dynamic = "force-dynamic";
export default function QuickHubPage() {
  return renderProtectedQuickPage("hub", "/quick");
}
