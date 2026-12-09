import { redirect } from "next/navigation";
import FinanceApp from "@/components/finance-app";
import { getVerifiedOwnerSession } from "@/lib/server-session";

export const dynamic = "force-dynamic";

export default async function TransactionsPage() {
  const owner = await getVerifiedOwnerSession();
  if (!owner) {
    redirect("/login");
  }
  return <FinanceApp initialNav="transactions" />;
}
