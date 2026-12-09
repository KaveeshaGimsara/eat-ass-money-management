# UI Design System (Obsidian Charcoal, White Master Sheet & Acid Lime)

Design specification implemented in [`src/lib/finance/theme.ts`](../src/lib/finance/theme.ts), [`src/app/globals.css`](../src/app/globals.css), [`src/components/ui/primitives.tsx`](../src/components/ui/primitives.tsx), [`src/components/finance-app.tsx`](../src/components/finance-app.tsx), and [`src/components/views/overview-view.tsx`](../src/components/views/overview-view.tsx).

## Core Dual-Surface Architecture (`FINTECH_TOKENS`)

High-contrast fintech cockpit balancing deep obsidian/charcoal KPI panels with crisp pure-white primary workbooks and electric Acid-Lime active controls:

| Role | Token / Class | Hex | Usage |
|---|---|---|---|
| **Obsidian Canvas** | `--canvas` | `#0B1014` | Root viewport background, top cutout tab shells, and dark pill switchers |
| **Charcoal Surface** | `--surface` / `.card` | `#151C21` | Top hero KPI containers, secondary section cards, and summary strips |
| **Charcoal Inset** | `--surface-inset` / `.sheet-dark-inset` | `#141B20` | Analytics sub-panel inside white master sheet, selected ledger rows, Recharts tooltips |
| **Charcoal Elevated** | `--surface-elevated` / `.field` | `#1C252C` | Dropdown menus, dark category tiles, form inputs (`border: #253038`) |
| **White Master Sheet** | `--surface-light` / `.sheet-white` | `#FFFFFF` | Floating top pill navigation, main transaction/ledger workspace containers (`#11181C` ink) |
| **Acid Lime Accent** | `--brand` / `.primary-btn` | `#A8F526` | Primary CTAs, active top/tab pills (`#0B1014` ink), highlighted summary cards, progress bars |
| **Semantic Dark Tones** | `DARK_TONE_STYLES` | `#A8F526`, `#38BDF8`, `#A78BFA`, `#FB923C`, `#FB7185`, `#2DD4BF` | Circular Lucide icon badges (`NAV_TONE_MAP`, `KPI_CARD_TONE_MAP`, category badges) and chart series |

## Visual & Accessibility Standards

1. **Floating Top Pill Bar & 3-Mode Dark Sidebar:** Compact `#0D1318` left sidebar (`expanded`, `collapsed`, `hidden`, `Ctrl+B`) with single-owner Financial Profile switcher and Net Worth footer, paired with a floating pure-white center top pill bar (`Overview`, `Transactions`, `Planned`, `Debts & Loans`, `Analytics`) highlighted by `#A8F526` pills.
2. **One Unified Primary Entry Point:** One primary Acid-Lime `+ Add` CTA sits in the top header bar, keeping dashboard toolbars uncluttered. Per-row and per-card secondary actions collapse into contextual `<ActionMenu />` (`⋮`).
3. **High-Contrast Cutout Sheet Pattern:** Primary lists (`Overview`, `Transactions`) sit on a crisp `rounded-[26px]` pure-white surface topped by an obsidian `#0B1014` floating pill switcher, `#141B20` active dark rows, and embedded `#141B20` analytics panels.
4. **System Typography & Tabular Figures:** Native OS sans-serif stack (`ui-sans-serif`, `-apple-system`, `Segoe UI`, `Roboto`) paired with light display headings (`font-light`), `tabular-nums` alignment, compact `K`/`M`/`B` KPI scaling with exact hover tooltips, and exact ledger figures.
5. **Accessibility Floor:** Visible `:focus-visible` outlines (`#A8F526`), explicit `<label htmlFor>` / `aria-label` associations, keyboard `Escape` modal dismissal, `@media (prefers-reduced-motion: reduce)` support, zero `transition-all`, zero generic AI slop.
