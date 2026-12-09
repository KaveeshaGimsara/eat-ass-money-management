"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  resolveAccountVisual,
  resolveTransactionIconName,
  type SemanticTone,
} from "@/lib/finance/theme";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  Baby,
  BadgeCheck,
  Banknote,
  BarChart3,
  BookOpen,
  Briefcase,
  BriefcaseBusiness,
  Building2,
  Bus,
  Calculator,
  Calendar,
  CalendarClock,
  Car,
  CarTaxiFront,
  ChartNoAxesCombined,
  Check,
  Clapperboard,
  Code,
  Coffee,
  Coins,
  Compass,
  Cookie,
  Cpu,
  CreditCard,
  Croissant,
  Droplets,
  Dumbbell,
  Eye,
  EyeOff,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Film,
  Flame,
  Footprints,
  Fuel,
  Gamepad2,
  Gem,
  Gift,
  GlassWater,
  Glasses,
  Globe,
  GraduationCap,
  Hammer,
  HandCoins,
  HandHeart,
  Heart,
  HeartHandshake,
  HeartPulse,
  Home,
  Hospital,
  Key,
  Landmark,
  Laptop,
  LayoutDashboard,
  Layers,
  Loader2,
  Lock,
  Megaphone,
  Milestone,
  Monitor,
  MonitorPlay,
  MoreVertical,
  Music,
  NotebookPen,
  Package,
  PackageCheck,
  Palette,
  Paperclip,
  PawPrint,
  Pencil,
  PenTool,
  Percent,
  PiggyBank,
  Pill,
  Plane,
  Plus,
  Receipt,
  RefreshCw,
  Repeat,
  RotateCcw,
  Sandwich,
  Scale,
  School,
  Scissors,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  ShieldPlus,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Smile,
  Sofa,
  SprayCan,
  Stethoscope,
  Tag,
  Ticket,
  Trash2,
  TrendingUp,
  Trophy,
  Tv,
  UserCheck,
  UserCog,
  UserRound,
  Users,
  Utensils,
  UtensilsCrossed,
  Wallet,
  Watch,
  Wifi,
  Wrench,
  X,
  Zap,
} from "lucide-react";

import {
  formatCompactAxis,
  formatCompactCurrency,
  formatCompactNumber,
  formatExactCurrency,
} from "@/lib/finance/formatters";

export { formatCompactAxis, formatCompactCurrency, formatCompactNumber, formatExactCurrency };

export const fmtMoney = (n: number, currency = "LKR", hide = false) =>
  formatExactCurrency(n, currency, "en-US", hide);

export const fmtDate = (v: string) => {
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? `${v.trim()}T12:00:00` : v;
  const dt = new Date(normalized);
  if (!Number.isFinite(dt.getTime())) return v;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(dt);
};

const ICON_MAP: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>> = {
  briefcase: Briefcase,
  "briefcase-business": BriefcaseBusiness,
  "user-round": UserRound,
  banknote: Banknote,
  wallet: Wallet,
  award: Award,
  percent: Percent,
  laptop: Laptop,
  "building-2": Building2,
  building: Building2,
  home: Home,
  landmark: Landmark,
  "chart-no-axes-combined": ChartNoAxesCombined,
  "trending-up": TrendingUp,
  "line-chart": ChartNoAxesCombined,
  "bar-chart-3": BarChart3,
  gift: Gift,
  "circle-dollar-sign": Coins,
  utensils: Utensils,
  "utensils-crossed": UtensilsCrossed,
  "shopping-basket": ShoppingBasket,
  coffee: Coffee,
  package: Package,
  "package-check": PackageCheck,
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  footprints: Footprints,
  watch: Watch,
  cpu: Cpu,
  smartphone: Smartphone,
  refrigerator: Home,
  globe: Globe,
  wrench: Wrench,
  key: Key,
  zap: Zap,
  droplets: Droplets,
  flame: Flame,
  wifi: Wifi,
  "spray-can": SprayCan,
  sofa: Sofa,
  hammer: Hammer,
  car: Car,
  "car-taxi-front": CarTaxiFront,
  bus: Bus,
  fuel: Fuel,
  milestone: Milestone,
  shield: Shield,
  "shield-check": ShieldCheck,
  "shield-plus": ShieldPlus,
  "graduation-cap": GraduationCap,
  "book-open": BookOpen,
  "notebook-pen": NotebookPen,
  school: School,
  "monitor-play": MonitorPlay,
  "file-check": FileCheck,
  "file-spreadsheet": FileSpreadsheet,
  code: Code,
  "pen-tool": PenTool,
  "badge-check": BadgeCheck,
  "heart-pulse": HeartPulse,
  stethoscope: Stethoscope,
  pill: Pill,
  hospital: Hospital,
  smile: Smile,
  glasses: Glasses,
  dumbbell: Dumbbell,
  scissors: Scissors,
  "user-check": UserCheck,
  "user-cog": UserCog,
  film: Film,
  clapperboard: Clapperboard,
  tv: Tv,
  "gamepad-2": Gamepad2,
  palette: Palette,
  trophy: Trophy,
  ticket: Ticket,
  music: Music,
  "glass-water": GlassWater,
  repeat: Repeat,
  "refresh-cw": RefreshCw,
  "rotate-ccw": RotateCcw,
  "arrow-left-right": ArrowLeftRight,
  "arrow-down-left": ArrowDownLeft,
  "arrow-up-right": ArrowUpRight,
  plane: Plane,
  compass: Compass,
  receipt: Receipt,
  "file-text": FileText,
  scale: Scale,
  calculator: Calculator,
  calendar: Calendar,
  "calendar-clock": CalendarClock,
  "piggy-bank": PiggyBank,
  lock: Lock,
  coins: Coins,
  "hand-coins": HandCoins,
  gem: Gem,
  paperclip: Paperclip,
  monitor: Monitor,
  megaphone: Megaphone,
  users: Users,
  "heart-handshake": HeartHandshake,
  heart: Heart,
  "hand-heart": HandHeart,
  baby: Baby,
  "paw-print": PawPrint,
  "more-horizontal": MoreVertical,
  "credit-card": CreditCard,
  sandwich: Sandwich,
  croissant: Croissant,
  cookie: Cookie,
  layers: Layers,
  "layout-dashboard": LayoutDashboard,
  settings: Settings,
  tag: Tag,
  search: Search,
  pencil: Pencil,
  trash: Trash2,
  plus: Plus,
  check: Check,
  eye: Eye,
  "eye-off": EyeOff,
  x: X,
};

export const AVAILABLE_LUCIDE_ICONS = Object.keys(ICON_MAP);

export function AppIcon({
  name,
  size = 18,
  strokeWidth = 1.65,
  color,
  className = "",
  depth3d = false,
}: {
  name?: string | null;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
  depth3d?: boolean;
}) {
  const Comp = (name && ICON_MAP[name]) || Tag;
  return (
    <span
      style={
        color || depth3d
          ? {
              ...(color ? { color } : {}),
              ...(depth3d ? { filter: "drop-shadow(0 1px 1px rgba(8, 9, 11, 0.35))" } : {}),
            }
          : undefined
      }
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <Comp size={size} strokeWidth={strokeWidth} />
    </span>
  );
}

export function CategoryIcon({
  name,
  size = 17,
  bg: _bg,
  fg,
  withBadge = false,
  categoryName,
  subcategoryName,
  transactionType,
  kind,
  variant,
}: {
  name?: string | null;
  size?: number;
  bg?: string | null;
  fg?: string | null;
  withBadge?: boolean;
  categoryName?: string;
  subcategoryName?: string | null;
  transactionType?: string | null;
  kind?: string;
  variant?: "dark" | "light";
}) {
  const candidate = resolveTransactionIconName({
    categoryIcon: name && ICON_MAP[name] ? name : null,
    parentCategory: categoryName,
    subcategory: subcategoryName,
    transactionType,
    kind,
  });
  const resolvedIcon = ICON_MAP[candidate] ? candidate : "receipt";
  const resolvedVariant = variant ?? (kind === "income" ? "dark" : "light");

  if (!withBadge) {
    return <AppIcon name={resolvedIcon} size={size} strokeWidth={1.65} color={fg || undefined} depth3d />;
  }
  return (
    <span
      className={`w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
        resolvedVariant === "dark" ? "icon-3d-dark" : "icon-3d-light"
      }`}
    >
      <AppIcon name={resolvedIcon} size={size} strokeWidth={1.65} depth3d />
    </span>
  );
}

export function TransactionTypeIcon({
  type,
  size = 16,
  withBadge = true,
}: {
  type: "income" | "expense" | "transfer" | "refund" | "import";
  size?: number;
  withBadge?: boolean;
}) {
  const spec = {
    income: { icon: "arrow-down-left", variant: "dark" as const },
    expense: { icon: "arrow-up-right", variant: "light" as const },
    transfer: { icon: "arrow-left-right", variant: "dark" as const },
    refund: { icon: "rotate-ccw", variant: "light" as const },
    import: { icon: "file-spreadsheet", variant: "light" as const },
  }[type];

  if (!withBadge) return <AppIcon name={spec.icon} size={size} strokeWidth={1.65} depth3d />;
  return (
    <span
      className={`w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
        spec.variant === "dark" ? "icon-3d-dark" : "icon-3d-light"
      }`}
    >
      <AppIcon name={spec.icon} size={size} strokeWidth={1.65} depth3d />
    </span>
  );
}

export function NavigationIcon({
  navKey,
  size = 17,
  active = false,
}: {
  navKey: string;
  size?: number;
  active?: boolean;
}) {
  const iconMap: Record<string, string> = {
    overview: "layout-dashboard",
    transactions: "arrow-left-right",
    planned: "calendar-clock",
    calendar: "calendar",
    loans: "hand-coins",
    people: "users",
    savings: "piggy-bank",
    investments: "chart-no-axes-combined",
    shopping: "shopping-bag",
    analytics: "bar-chart-3",
    settings: "settings",
    accounts: "landmark",
    profiles: "briefcase-business",
    categories: "tag",
    budgets: "wallet",
    import_export: "file-spreadsheet",
  };
  return (
    <AppIcon
      name={iconMap[navKey] ?? "tag"}
      size={size}
      strokeWidth={active ? 1.85 : 1.55}
      className="transition-transform duration-150"
      depth3d={active}
    />
  );
}

export function AccountIcon({
  accountType,
  name,
  icon,
  color,
  iconBg,
  size = 17,
  withBadge = true,
}: {
  accountType: string;
  name?: string;
  icon?: string | null;
  color?: string | null;
  iconBg?: string | null;
  size?: number;
  withBadge?: boolean;
}) {
  const resolved = resolveAccountVisual({ type: accountType, icon, color, iconBg });
  const iconName = ICON_MAP[resolved.icon] ? resolved.icon : "landmark";
  if (!withBadge) {
    return <AppIcon name={iconName} size={size} strokeWidth={1.65} color={resolved.fg} depth3d />;
  }
  const hasCustomVisual = Boolean(iconBg && iconBg.trim()) || Boolean(color && color.trim() && color !== "#13845B");
  if (!hasCustomVisual) {
    return (
      <span
        className={`w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 ${
          resolved.isDarkBg ? "icon-3d-dark" : "icon-3d-light"
        }`}
        title={name}
      >
        <AppIcon name={iconName} size={size} strokeWidth={1.65} depth3d />
      </span>
    );
  }
  return (
    <span
      className="w-9 h-9 rounded-[10px] inline-flex items-center justify-center shrink-0 border"
      style={{
        backgroundColor: resolved.bg,
        color: resolved.fg,
        borderColor: resolved.isDarkBg ? "#272B32" : "#D5DCE5",
        boxShadow: resolved.isDarkBg
          ? "0 4px 10px rgba(8, 9, 11, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.2)"
          : "0 3px 8px rgba(8, 9, 11, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.9)",
      }}
      title={name}
    >
      <AppIcon name={iconName} size={size} strokeWidth={1.65} color={resolved.fg} depth3d />
    </span>
  );
}

export function FinancialProfileIcon({
  icon,
  type = "personal",
  bg: _bg,
  fg: _fg,
  size = 16,
}: {
  icon?: string | null;
  type?: "personal" | "business";
  bg?: string | null;
  fg?: string | null;
  size?: number;
}) {
  const fallbackIcon = type === "personal" ? "user-round" : "briefcase-business";
  return (
    <span className="w-9 h-9 rounded-[10px] icon-3d-dark inline-flex items-center justify-center shrink-0">
      <AppIcon name={icon && icon !== "circle" ? icon : fallbackIcon} size={size} strokeWidth={1.65} depth3d />
    </span>
  );
}

export function ActionIcon({
  action,
  size = 16,
  className = "",
}: {
  action: "edit" | "delete" | "close" | "more" | "search" | "show" | "hide" | "add";
  size?: number;
  className?: string;
}) {
  const map: Record<string, string> = {
    edit: "pencil",
    delete: "trash",
    close: "x",
    more: "more-horizontal",
    search: "search",
    show: "eye",
    hide: "eye-off",
    add: "plus",
  };
  return <AppIcon name={map[action]} size={size} strokeWidth={1.6} className={className} />;
}

export function MerchantAvatar({
  label,
  size = 36,
}: {
  label: string;
  size?: number;
}) {
  const words = label.trim().split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : (words[0]?.slice(0, 2) || "EA").toUpperCase();
  return (
    <span
      style={{ width: size, height: size }}
      className="rounded-[10px] icon-3d-light text-xs font-semibold inline-flex items-center justify-center shrink-0"
    >
      {initials}
    </span>
  );
}

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className = "",
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  loading?: boolean;
}) {
  const base =
    variant === "primary"
      ? "primary-btn"
      : variant === "danger"
        ? "danger-btn"
        : variant === "ghost"
          ? "inline-flex items-center justify-center gap-1.5 rounded-[8px] px-2.5 text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors"
          : "secondary-btn";
  const sizing = size === "sm" ? "!h-8 !px-2.5 !text-xs" : "";
  return (
    <button {...rest} disabled={rest.disabled || loading} className={`${base} ${sizing} ${className}`}>
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

export function ActionMenu({
  items,
  label = "Actions",
}: {
  items: ActionMenuItem[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOut(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", handleOut);
    return () => document.removeEventListener("mousedown", handleOut);
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        className="icon-btn !w-7 !h-7"
        aria-label={label}
        title={label}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <MoreVertical size={15} strokeWidth={1.5} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 mt-1 w-44 rounded-[8px] bg-[var(--surface)] border border-[var(--line-strong)] shadow-lg py-1 z-40"
          >
            {items.map((it, idx) => (
              <button
                key={idx}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  it.onClick();
                }}
                className={`w-full text-left px-3 py-1.5 text-xs font-medium transition-colors ${
                  it.disabled
                    ? "text-[var(--ink-subtle)] cursor-not-allowed"
                    : it.danger
                      ? "text-[#DE7474] hover:bg-[var(--danger-tint)]"
                      : "text-[var(--ink)] hover:bg-[var(--surface-hover)]"
                }`}
              >
                {it.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function PageHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink)]">{title}</h1>
        <p className="text-xs sm:text-[13px] text-[var(--ink-muted)] mt-1">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

export function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 72;
  const h = 22;
  const d = points
    .map((v, i) => {
      const x = (i / (points.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function MetricCard({
  label,
  value,
  exactValue,
  icon: Icon,
  note,
  tone: _tone = "slate",
  highlighted = false,
  sparkline,
  delta,
  surfaceVariant = "light",
}: {
  label: string;
  value: string;
  exactValue?: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  note: string;
  tone?: SemanticTone;
  highlighted?: boolean;
  sparkline?: number[];
  delta?: { text: string; positive?: boolean };
  surfaceVariant?: "light" | "neutral" | "dark";
}) {
  const variant = highlighted ? "dark" : surfaceVariant;
  const isDark = variant === "dark";
  const boxClass = variant === "dark" ? "card-dark" : variant === "neutral" ? "card-neutral" : "card";
  const lineColor = isDark ? "#FFFFFF" : "#111318";

  return (
    <div
      className={`${boxClass} metric-card min-w-0 flex flex-col justify-between transition-colors`}
      title={exactValue ?? value}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className={`text-xs font-medium truncate ${isDark ? "text-[#9299A3]" : "text-[var(--ink-muted)]"}`}>
          {label}
        </span>
        <div
          className={`w-8 h-8 rounded-[9px] inline-flex items-center justify-center shrink-0 ${
            isDark ? "icon-3d-light" : "icon-3d-dark"
          }`}
        >
          <Icon size={15} strokeWidth={1.65} />
        </div>
      </div>
      <div className="flex items-end justify-between gap-2 mt-2.5">
        <div className={`text-xl sm:text-[23px] font-semibold tracking-tight tabular-nums truncate ${isDark ? "text-white" : "text-[var(--ink)]"}`}>
          {value}
        </div>
        {sparkline && sparkline.length >= 2 && <Sparkline points={sparkline} color={lineColor} />}
      </div>
      <div className="flex items-center justify-between gap-2 mt-1.5 min-w-0">
        <span className={`text-[11px] truncate ${isDark ? "text-[#9299A3]" : "text-[var(--ink-muted)]"}`} title={note}>
          {note}
        </span>
        {delta && (
          <span
            className={`px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium tabular-nums shrink-0 ${
              delta.positive
                ? "bg-[#F5F6F8] text-[#111318] border border-[#E1E5EA]"
                : "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"
            }`}
          >
            {delta.text}
          </span>
        )}
      </div>
    </div>
  );
}

export function Tabs({
  items,
  value,
  onChange,
  layoutGroup = "tabs",
}: {
  items: Array<{ id: string; label: string; count?: number }>;
  value: string;
  onChange: (id: string) => void;
  layoutGroup?: string;
}) {
  return (
    <div className="inline-flex items-center gap-1 border-b border-[var(--line)] overflow-x-auto max-w-full">
      {items.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative px-3 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
              active ? "text-[var(--ink)]" : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span className="text-[11px] text-[var(--ink-subtle)] tabular-nums">{tab.count}</span>
              )}
            </span>
            {active && (
              <motion.span
                layoutId={layoutGroup}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="absolute left-0 right-0 bottom-0 h-[2px] bg-[var(--brand)] rounded-t"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function Skeleton({ className = "h-12 w-full" }: { className?: string }) {
  return <div className={`rounded-[8px] bg-[var(--surface-elevated)] border border-[var(--line)] ${className}`} />;
}

export function EmptyState({
  text,
  action,
}: {
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="text-center py-10 px-4">
      <div className="w-10 h-10 rounded-[8px] bg-[var(--surface-elevated)] border border-[var(--line)] text-[var(--ink-muted)] grid place-items-center mx-auto mb-3">
        <Receipt size={18} strokeWidth={1.5} />
      </div>
      <p className="text-xs sm:text-sm text-[var(--ink-muted)] max-w-sm mx-auto">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ModalShell({
  title,
  subtitle,
  onClose,
  wide,
  compact,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  compact?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close modal overlay"
        onClick={onClose}
        className="fixed inset-0 w-full h-full bg-transparent border-0 p-0 cursor-default"
      />
      <motion.div
        initial={{ opacity: 0, y: 8, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 6, scale: 0.99 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className={`modal p-5 relative z-10 ${wide ? "modal-wide" : ""} ${compact ? "modal-compact" : ""}`}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--ink-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn shrink-0" onClick={onClose} aria-label="Close dialog">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

export function DrawerShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close drawer overlay"
        onClick={onClose}
        className="flex-1 bg-transparent border-0 p-0 cursor-default"
      />
      <motion.div
        initial={{ x: 40, opacity: 0.8 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 40, opacity: 0.8 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="drawer-panel p-5 sm:p-6 relative z-10"
      >
        <div className="flex items-start justify-between gap-3 pb-4 mb-4 border-b border-[var(--line)]">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[var(--ink)]">{title}</h2>
            {subtitle && <p className="text-xs text-[var(--ink-muted)] mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn shrink-0" onClick={onClose} aria-label="Close drawer">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className="modal-backdrop"
      role="alertdialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cancel dialog"
        onClick={onCancel}
        className="fixed inset-0 w-full h-full bg-transparent border-0 p-0 cursor-default"
      />
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 4 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className="modal modal-compact p-5 relative z-10 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div
            className="w-8 h-8 rounded-[8px] grid place-items-center shrink-0 border border-[var(--danger-border)]"
            style={{ backgroundColor: "var(--danger-tint)", color: "var(--danger)" }}
          >
            <AlertTriangle size={16} strokeWidth={1.5} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-[var(--ink)]">{title}</h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">{message}</p>
          </div>
        </div>
        {children}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="secondary-btn !h-8 !px-3 !text-xs" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="danger-btn !h-8 !px-3 !text-xs" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function TransactionTypeBadge({
  type,
}: {
  type: string;
}) {
  const normalized = (type || "expense").toLowerCase();
  const variant =
    normalized === "income" || normalized === "debt_collection" || normalized === "investment_sell"
      ? "income"
      : normalized === "transfer"
        ? "transfer"
        : normalized === "refund" || normalized === "adjustment"
          ? "refund"
          : "expense";

  const labelMap: Record<string, string> = {
    income: "Income",
    expense: "Expense",
    transfer: "Transfer",
    refund: "Refund",
    debt_payment: "Debt Payment",
    debt_collection: "Debt Collection",
    adjustment: "Adjustment",
    investment_buy: "Investment Buy",
    investment_sell: "Investment Sell",
  };
  const label =
    labelMap[normalized] ??
    normalized
      .replaceAll("_", " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return <span className={`tx-badge tx-badge-${variant}`}>{label}</span>;
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "brand" | "warn" | "danger";
}) {
  const map = {
    neutral: "bg-[#F5F6F8] text-[#626A75] border border-[#E1E5EA]",
    brand: "bg-[#F5F6F8] text-[#111318] border border-[#D4D9E0]",
    warn: "bg-[#F5F6F8] text-[#92400E] border border-[#E1E5EA]",
    danger: "bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]",
  };
  return (
    <span className={`inline-flex items-center h-[21px] px-2 rounded-[6px] text-[11px] font-medium leading-none whitespace-nowrap ${map[tone]}`}>
      {label}
    </span>
  );
}
