"use client";

import Link from "next/link";
import {
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  HandCoins,
  LayoutGrid,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  WifiOff,
} from "lucide-react";

export type QuickMode =
  | "hub"
  | "expense"
  | "income"
  | "transfer"
  | "lend"
  | "borrow"
  | "repayment"
  | "balance"
  | "ai";

const QUICK_ROUTES: Array<{
  mode: QuickMode;
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  { mode: "hub", href: "/quick", label: "Hub", icon: LayoutGrid },
  { mode: "expense", href: "/quick/expense", label: "Expense", icon: Minus },
  { mode: "income", href: "/quick/income", label: "Income", icon: Plus },
  { mode: "transfer", href: "/quick/transfer", label: "Transfer", icon: ArrowLeftRight },
  { mode: "lend", href: "/quick/lend", label: "Lend", icon: HandCoins },
  { mode: "borrow", href: "/quick/borrow", label: "Borrow", icon: HandCoins },
  { mode: "repayment", href: "/quick/repayment", label: "Repay", icon: CheckCircle2 },
  { mode: "balance", href: "/quick/balance", label: "Balance", icon: Scale },
  { mode: "ai", href: "/quick/ai", label: "Ass AI", icon: Bot },
];

export function QuickChrome({
  activeMode,
  title,
  online,
  pendingCount,
  syncing,
  onSyncNow,
}: {
  activeMode: QuickMode;
  title: string;
  online: boolean;
  pendingCount: number;
  syncing: boolean;
  onSyncNow: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur border-b border-[#E1E5EA]">
      <div className="max-w-lg mx-auto px-3.5 h-13 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href="/quick"
            className="w-8 h-8 rounded-[9px] bg-[#08090B] flex items-center justify-center shrink-0"
            aria-label="EA Money Quick Hub"
          >
            <img src="/logo-mark.png" alt="EA Money" className="w-5 h-5 object-contain" />
          </Link>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#111318] truncate leading-tight">{title}</div>
            <div className="text-[10px] text-[#626A75] leading-tight">EA Money Quick Entry</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!online && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[10px] font-medium">
              <WifiOff size={11} /> Offline
            </span>
          )}
          {pendingCount > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={!online || syncing}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[#F5F6F8] border border-[#CDD4DE] text-[#111318] text-[10px] font-medium"
              title="Sync pending offline records"
            >
              {syncing ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
              <span>{pendingCount} pending</span>
            </button>
          )}
          <Link
            href="/"
            className="secondary-btn !h-7 !px-2.5 !text-[11px] !rounded-full"
          >
            Full App
          </Link>
        </div>
      </div>

      <nav
        aria-label="Quick entry shortcuts"
        className="max-w-lg mx-auto px-3.5 pb-2 flex items-center gap-1 overflow-x-auto"
      >
        {QUICK_ROUTES.map((item) => {
          const Icon = item.icon;
          const active = item.mode === activeMode;
          return (
            <Link
              key={item.mode}
              href={item.href}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors border ${
                active
                  ? "bg-[#08090B] text-white border-[#08090B]"
                  : "bg-[#F5F6F8] text-[#626A75] border-[#E1E5EA] hover:text-[#111318]"
              }`}
            >
              <Icon size={12} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
