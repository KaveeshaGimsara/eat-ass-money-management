# Category & Lucide Icon System

## Reusable `<CategoryIcon />` & Searchable `<IconPicker />`

Implemented in [`src/components/ui/primitives.tsx`](../src/components/ui/primitives.tsx) and [`src/components/ui/icon-picker.tsx`](../src/components/ui/icon-picker.tsx):

- Renders `lucide-react` stroke icons inside consistent circular badges (`bg`, `fg`, configurable `size`: `14 | 16 | 18 | 20`) with a safe `CircleDot` fallback so missing icons never break UI rendering.
- Standard icon mappings across the 13-group taxonomy ([`src/lib/finance/default-categories.ts`](../src/lib/finance/default-categories.ts)):
  - Salary → `banknote` / `wallet`
  - Investments → `chart-no-axes-combined`
  - Groceries → `shopping-basket`
  - Food → `utensils`
  - Electronics → `laptop` / `cpu`
  - Clothing → `shirt`
  - Education → `graduation-cap`
  - Books → `book-open`
  - Tuition → `notebook-pen`
  - Transport → `car`
  - Healthcare → `heart-pulse`
  - Bills → `receipt`
  - Savings → `piggy-bank`
  - Shopping → `shopping-bag`
  - Entertainment → `gamepad-2`

## `Settings → Categories & Icons`

- Create top-level categories, 2nd-level subcategories, and 3rd-level children.
- Customize icon, green-palette background swatch, foreground color, and icon size with live preview (`icon`, `iconBg`, `iconFg`, `iconSize` stored on `categories`).
- Drag-and-drop vertical reorder, hide/show in pickers, archive/restore, and safe delete (`safeDeleteCategoryFromState`) requiring reassignment whenever transactions reference the deleted category.
