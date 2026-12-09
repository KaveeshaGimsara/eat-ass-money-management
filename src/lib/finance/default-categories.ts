import { getCategoryVisualTone } from "./theme";
import type { Category, CategoryNature, Transaction, TransactionKind } from "./types";

export interface CategorySeedNode {
  key: string;
  name: string;
  kind: TransactionKind;
  nature: CategoryNature;
  icon: string;
  description: string;
  children?: Array<{
    key: string;
    name: string;
    icon?: string;
    nature?: CategoryNature;
    children?: Array<{ key: string; name: string; icon?: string }>;
  }>;
}

// Complete 13-group starter category taxonomy (owner can customize, add 3rd-level subcategories, reorder, hide, or archive).
export const DEFAULT_CATEGORY_TAXONOMY: CategorySeedNode[] = [
  {
    key: "income",
    name: "Income",
    kind: "income",
    nature: "essential",
    icon: "briefcase",
    description: "Salary, business revenue, freelance, investment yields, and other inflows",
    children: [
      { key: "salary", name: "Salary", icon: "banknote" },
      { key: "wages", name: "Wages", icon: "wallet" },
      { key: "bonus", name: "Bonus", icon: "award" },
      { key: "commission", name: "Commission", icon: "percent" },
      { key: "freelance-income", name: "Freelance Income", icon: "laptop" },
      { key: "business-revenue", name: "Business Revenue", icon: "building-2" },
      { key: "rental-income", name: "Rental Income", icon: "home" },
      { key: "bank-interest", name: "Bank Interest", icon: "landmark" },
      { key: "investment-dividends", name: "Investment Dividends", icon: "trending-up" },
      { key: "capital-gains", name: "Capital Gains", icon: "line-chart" },
      { key: "gifts-received", name: "Gifts Received", icon: "gift" },
      { key: "other-income", name: "Other Income", icon: "circle-dollar-sign" },
    ],
  },
  {
    key: "food-drinks",
    name: "Food & Drinks",
    kind: "expense",
    nature: "essential",
    icon: "utensils",
    description: "Daily groceries, dining out, cafes, and takeaway",
    children: [
      { key: "groceries", name: "Groceries", icon: "shopping-basket", nature: "essential" },
      { key: "restaurants", name: "Restaurants", icon: "utensils-crossed", nature: "want" },
      { key: "fast-food", name: "Fast Food", icon: "sandwich", nature: "want" },
      { key: "cafe-bar", name: "Cafe & Bar", icon: "coffee", nature: "want" },
      { key: "takeaway-delivery", name: "Takeaway & Delivery", icon: "package", nature: "want" },
      { key: "bakery", name: "Bakery", icon: "croissant", nature: "need" },
      { key: "snacks", name: "Snacks", icon: "cookie", nature: "want" },
    ],
  },
  {
    key: "shopping",
    name: "Shopping",
    kind: "expense",
    nature: "want",
    icon: "shopping-bag",
    description: "Apparel, electronics, household goods, and personal purchases",
    children: [
      { key: "clothing", name: "Clothing", icon: "shirt" },
      { key: "shoes", name: "Shoes", icon: "footprints" },
      { key: "accessories", name: "Accessories", icon: "watch" },
      {
        key: "electronics-tech",
        name: "Electronics & Tech",
        icon: "cpu",
        children: [
          { key: "computers-laptops", name: "Computers & Laptops", icon: "laptop" },
          { key: "mobile-phones", name: "Mobile Phones", icon: "smartphone" },
        ],
      },
      { key: "home-appliances", name: "Home Appliances", icon: "refrigerator" },
      { key: "online-shopping", name: "Online Shopping", icon: "globe" },
      { key: "personal-items", name: "Personal Items", icon: "package-check" },
      { key: "stationery-tools", name: "Stationery & Tools", icon: "wrench" },
      { key: "gifts-shopping", name: "Gifts", icon: "gift" },
    ],
  },
  {
    key: "housing-utilities",
    name: "Housing & Utilities",
    kind: "expense",
    nature: "essential",
    icon: "home",
    description: "Rent, utilities, connectivity, and home upkeep",
    children: [
      { key: "rent", name: "Rent", icon: "key" },
      { key: "electricity", name: "Electricity", icon: "zap" },
      { key: "water", name: "Water", icon: "droplets" },
      { key: "gas", name: "Gas", icon: "flame" },
      { key: "internet", name: "Internet", icon: "wifi" },
      { key: "mobile-bills", name: "Mobile Bills", icon: "smartphone" },
      { key: "household-supplies", name: "Household Supplies", icon: "spray-can" },
      { key: "furniture", name: "Furniture", icon: "sofa" },
      { key: "repairs-maintenance", name: "Repairs & Maintenance", icon: "hammer" },
    ],
  },
  {
    key: "transportation-vehicle",
    name: "Transportation & Vehicle",
    kind: "expense",
    nature: "need",
    icon: "car",
    description: "Commute, fuel, vehicle servicing, and insurance",
    children: [
      { key: "public-transport", name: "Public Transport", icon: "bus" },
      { key: "fuel", name: "Fuel", icon: "fuel" },
      { key: "taxi-ride-hailing", name: "Taxi & Ride Hailing", icon: "car-taxi-front" },
      { key: "parking", name: "Parking", icon: "square-parking" },
      { key: "tolls", name: "Tolls", icon: "milestone" },
      { key: "vehicle-maintenance", name: "Vehicle Maintenance", icon: "wrench" },
      { key: "vehicle-repairs", name: "Repairs", icon: "settings" },
      { key: "vehicle-insurance", name: "Insurance", icon: "shield" },
      { key: "vehicle-registration", name: "Vehicle Registration", icon: "file-badge" },
    ],
  },
  {
    key: "education",
    name: "Education",
    kind: "expense",
    nature: "need",
    icon: "graduation-cap",
    description: "Books, courses, tuition, exams, and certifications",
    children: [
      { key: "books", name: "Books", icon: "book-open" },
      { key: "tuition", name: "Tuition", icon: "notebook-pen" },
      { key: "school-fees", name: "School Fees", icon: "building" },
      { key: "university-fees", name: "University Fees", icon: "graduation-cap" },
      { key: "online-courses", name: "Online Courses", icon: "monitor-play" },
      { key: "exams", name: "Exams", icon: "file-check" },
      { key: "educational-software", name: "Educational Software", icon: "code" },
      { key: "edu-stationery", name: "Stationery", icon: "pen-tool" },
      { key: "certifications", name: "Certifications", icon: "badge-check" },
    ],
  },
  {
    key: "health-personal-care",
    name: "Health & Personal Care",
    kind: "expense",
    nature: "essential",
    icon: "heart-pulse",
    description: "Medical visits, pharmacy, wellness, and personal grooming",
    children: [
      { key: "doctor", name: "Doctor", icon: "stethoscope" },
      { key: "medicine-pharmacy", name: "Medicine & Pharmacy", icon: "pill" },
      { key: "hospital", name: "Hospital", icon: "hospital" },
      { key: "dental", name: "Dental", icon: "smile" },
      { key: "optical", name: "Optical", icon: "glasses" },
      { key: "health-insurance", name: "Health Insurance", icon: "shield-plus" },
      { key: "gym-fitness", name: "Gym & Fitness", icon: "dumbbell" },
      { key: "salon", name: "Salon", icon: "scissors" },
      { key: "personal-care", name: "Personal Care", icon: "user-check" },
    ],
  },
  {
    key: "lifestyle-entertainment",
    name: "Lifestyle & Entertainment",
    kind: "expense",
    nature: "want",
    icon: "film",
    description: "Media, gaming, hobbies, sports, and events",
    children: [
      { key: "entertainment", name: "Entertainment & Games", icon: "gamepad-2" },
      { key: "movies", name: "Movies", icon: "clapperboard" },
      { key: "streaming-services", name: "Streaming Services", icon: "tv" },
      { key: "gaming", name: "Gaming", icon: "gamepad-2" },
      { key: "hobbies", name: "Hobbies", icon: "palette" },
      { key: "sports", name: "Sports", icon: "trophy" },
      { key: "events", name: "Events", icon: "ticket" },
      { key: "music", name: "Music", icon: "music" },
      { key: "nightlife", name: "Nightlife", icon: "glass-water" },
      { key: "entertainment-subscriptions", name: "Entertainment Subscriptions", icon: "repeat" },
    ],
  },
  {
    key: "travel-holidays",
    name: "Travel & Holidays",
    kind: "expense",
    nature: "want",
    icon: "plane",
    description: "Flights, hotels, visas, and trip activities",
    children: [
      { key: "flights", name: "Flights", icon: "plane-takeoff" },
      { key: "accommodation", name: "Accommodation", icon: "bed" },
      { key: "travel-food", name: "Travel Food", icon: "utensils" },
      { key: "local-transport", name: "Local Transport", icon: "train" },
      { key: "activities", name: "Activities", icon: "compass" },
      { key: "visa", name: "Visa", icon: "stamp" },
      { key: "travel-insurance", name: "Travel Insurance", icon: "shield" },
    ],
  },
  {
    key: "financial-expenses",
    name: "Financial Expenses",
    kind: "expense",
    nature: "essential",
    icon: "landmark",
    description: "Bank charges, interest, taxes, insurance, and advisory fees",
    children: [
      { key: "bank-bills", name: "Bills & Charges", icon: "receipt" },
      { key: "bank-fees", name: "Bank Fees", icon: "receipt" },
      { key: "credit-card-fees", name: "Credit Card Fees", icon: "credit-card" },
      { key: "loan-interest", name: "Loan Interest", icon: "percent" },
      { key: "taxes", name: "Taxes", icon: "file-text" },
      { key: "penalties", name: "Penalties", icon: "alert-circle" },
      { key: "insurance-premiums", name: "Insurance Premiums", icon: "shield-check" },
      { key: "legal-fees", name: "Legal Fees", icon: "scale" },
      { key: "accounting-fees", name: "Accounting Fees", icon: "calculator" },
    ],
  },
  {
    key: "savings-investments",
    name: "Savings & Investments",
    kind: "expense",
    nature: "need",
    icon: "piggy-bank",
    description: "Tracked contributions and investment fees (asset movements handled via transfers/investments)",
    children: [
      { key: "savings-contributions", name: "Savings Contributions", icon: "piggy-bank" },
      { key: "fixed-deposits", name: "Fixed Deposits", icon: "lock" },
      { key: "investments-general", name: "Investments", icon: "chart-no-axes-combined" },
      { key: "stocks", name: "Stocks", icon: "trending-up" },
      { key: "etfs", name: "ETFs", icon: "bar-chart-3" },
      { key: "cryptocurrency", name: "Cryptocurrency", icon: "coins" },
      { key: "gold", name: "Gold", icon: "gem" },
      { key: "property", name: "Property", icon: "building-2" },
      { key: "investment-fees", name: "Investment Fees", icon: "receipt" },
    ],
  },
  {
    key: "business-work",
    name: "Business & Work",
    kind: "expense",
    nature: "essential",
    icon: "briefcase-business",
    description: "Operating costs, tools, staff, contractors, and office expenses",
    children: [
      { key: "office-supplies", name: "Office Supplies", icon: "paperclip" },
      { key: "software", name: "Software", icon: "laptop" },
      { key: "equipment", name: "Equipment", icon: "monitor" },
      { key: "marketing", name: "Marketing", icon: "megaphone" },
      { key: "professional-services", name: "Professional Services", icon: "briefcase" },
      { key: "business-travel", name: "Business Travel", icon: "plane" },
      { key: "business-meals", name: "Business Meals", icon: "utensils" },
      { key: "staff-payments", name: "Staff Payments", icon: "users" },
      { key: "contractors", name: "Contractors", icon: "user-cog" },
      { key: "office-rent", name: "Office Rent", icon: "building" },
      { key: "business-utilities", name: "Business Utilities", icon: "zap" },
    ],
  },
  {
    key: "family-gifts-other",
    name: "Family, Gifts & Other",
    kind: "expense",
    nature: "need",
    icon: "heart-handshake",
    description: "Family support, childcare, pets, charity, and miscellaneous",
    children: [
      { key: "family-support", name: "Family Support", icon: "users" },
      { key: "childcare", name: "Childcare", icon: "baby" },
      { key: "pets", name: "Pets", icon: "paw-print" },
      { key: "donations", name: "Donations", icon: "hand-heart" },
      { key: "charity", name: "Charity", icon: "heart" },
      { key: "gifts-other", name: "Gifts", icon: "gift" },
      { key: "miscellaneous", name: "Miscellaneous", icon: "more-horizontal" },
    ],
  },
];

export function buildDefaultCategoriesForProfile(profileId: string): Category[] {
  const result: Category[] = [];
  let sortOrder = 0;

  for (const top of DEFAULT_CATEGORY_TAXONOMY) {
    const topId = `cat-${profileId}-${top.key}`;
    const topTone = getCategoryVisualTone(top.name, top.kind);
    result.push({
      id: topId,
      profileId,
      name: top.name,
      description: top.description,
      kind: top.kind,
      nature: top.nature,
      icon: top.icon,
      iconBg: topTone.iconBg,
      iconFg: topTone.iconFg,
      iconSize: 16,
      color: topTone.iconFg,
      parentId: null,
      sortOrder: sortOrder++,
      isSystem: true,
      isHidden: false,
      isArchived: false,
    });

    for (const sub of top.children ?? []) {
      const subId = `cat-${profileId}-${sub.key}`;
      const subTone = getCategoryVisualTone(sub.name, top.kind);
      result.push({
        id: subId,
        profileId,
        name: sub.name,
        description: null,
        kind: top.kind,
        nature: sub.nature ?? top.nature,
        icon: sub.icon ?? top.icon,
        iconBg: subTone.iconBg,
        iconFg: subTone.iconFg,
        iconSize: 16,
        color: subTone.iconFg,
        parentId: topId,
        sortOrder: sortOrder++,
        isSystem: true,
        isHidden: false,
        isArchived: false,
      });

      for (const leaf of sub.children ?? []) {
        const leafTone = getCategoryVisualTone(leaf.name, top.kind);
        result.push({
          id: `cat-${profileId}-${leaf.key}`,
          profileId,
          name: leaf.name,
          description: null,
          kind: top.kind,
          nature: sub.nature ?? top.nature,
          icon: leaf.icon ?? sub.icon ?? top.icon,
          iconBg: leafTone.iconBg,
          iconFg: leafTone.iconFg,
          iconSize: 16,
          color: leafTone.iconFg,
          parentId: subId,
          sortOrder: sortOrder++,
          isSystem: true,
          isHidden: false,
          isArchived: false,
        });
      }
    }
  }

  return result;
}

export interface CategoryDependencyInfo {
  transactionCount: number;
  childCount: number;
  total: number;
}

export function getCategoryDependencies(
  category: Category,
  allCategories: Category[],
  transactions: Transaction[],
): CategoryDependencyInfo {
  const childCount = allCategories.filter((c) => c.parentId === category.id && !c.isArchived).length;
  const transactionCount = transactions.filter(
    (t) =>
      !t.isDeleted &&
      (t.categoryId === category.id ||
        t.subcategoryId === category.id ||
        (t.profileId === category.profileId && t.category === category.name)),
  ).length;

  return {
    transactionCount,
    childCount,
    total: transactionCount + childCount,
  };
}

export function safeDeleteCategoryFromState(
  categoryId: string,
  allCategories: Category[],
  transactions: Transaction[],
  reassignToCategoryId?: string,
): { categories: Category[]; transactions: Transaction[] } {
  const target = allCategories.find((c) => c.id === categoryId);
  if (!target) {
    throw new Error("Category not found.");
  }

  const deps = getCategoryDependencies(target, allCategories, transactions);
  if (deps.childCount > 0) {
    throw new Error(
      `Cannot delete "${target.name}" while it still has ${deps.childCount} active subcategories. Archive or delete subcategories first.`,
    );
  }

  if (deps.transactionCount > 0 && !reassignToCategoryId) {
    throw new Error(
      `Category "${target.name}" is used by ${deps.transactionCount} transaction(s). Select a replacement category before deleting.`,
    );
  }

  const replacement = reassignToCategoryId
    ? allCategories.find((c) => c.id === reassignToCategoryId)
    : undefined;

  if (deps.transactionCount > 0 && !replacement) {
    throw new Error("Replacement category not found.");
  }

  const nextTransactions = transactions.map((t) => {
    const matches =
      t.categoryId === target.id ||
      t.subcategoryId === target.id ||
      (t.profileId === target.profileId && t.category === target.name);
    if (!matches || !replacement) return t;
    return {
      ...t,
      categoryId: replacement.id,
      subcategoryId: replacement.parentId ? replacement.id : null,
      category: replacement.name,
    };
  });

  const nextCategories = allCategories.filter((c) => c.id !== categoryId);
  return { categories: nextCategories, transactions: nextTransactions };
}
