/**
 * The pricing ladder, as data.
 *
 * Nothing in this file may be duplicated as a hardcoded check anywhere else.
 * Per the brief (Part 3.3): "Tier gating goes through FeatureFlag, never
 * hardcoded in a block." This file defines the ladder's *shape*; the
 * FeatureFlag table defines what each rung unlocks.
 */

export const TIERS = ["FREE", "STARTER", "GROWTH", "SCALE", "PRO"] as const;
export type TierName = (typeof TIERS)[number];

/** Rank is the only thing that makes one tier "higher" than another. */
const TIER_RANK: Record<TierName, number> = {
  FREE: 0,
  STARTER: 1,
  GROWTH: 2,
  SCALE: 3,
  PRO: 4,
};

export function tierRank(tier: TierName): number {
  return TIER_RANK[tier];
}

export function tierAtLeast(actual: TierName, required: TierName): boolean {
  return tierRank(actual) >= tierRank(required);
}

/** The next tier up, or null at the top of the ladder. */
export function nextTier(tier: TierName): TierName | null {
  const idx = TIERS.indexOf(tier);
  return idx >= 0 && idx < TIERS.length - 1 ? TIERS[idx + 1] : null;
}

export function isTierName(value: string): value is TierName {
  return (TIERS as readonly string[]).includes(value);
}

/**
 * Plan handles as configured in the Partner Dashboard under Shopify App
 * Pricing. Shopify owns the price; we only map handle -> tier so the app knows
 * what to unlock. Keep these in sync with the plan handles you create there.
 */
export const PLAN_HANDLE_TO_TIER: Record<string, TierName> = {
  free: "FREE",
  starter: "STARTER",
  growth: "GROWTH",
  scale: "SCALE",
  pro: "PRO",
};

export function tierForPlanHandle(handle: string | null | undefined): TierName {
  if (!handle) return "FREE";
  return PLAN_HANDLE_TO_TIER[handle.trim().toLowerCase()] ?? "FREE";
}

/**
 * Order-volume caps. The second pricing dial from Part 2.1 — the merchant's own
 * growth moves them up the ladder without a sales conversation.
 * null = unlimited.
 */
export const TIER_ORDER_CAP: Record<TierName, number | null> = {
  FREE: 0,
  STARTER: 100,
  GROWTH: 500,
  SCALE: 2000,
  PRO: null,
};

/**
 * Display prices. These are for our own admin copy only — the charge itself is
 * created by Shopify App Pricing from the plan you configured in the Partner
 * Dashboard. If you change a price there, change it here too; nothing in this
 * file can charge a merchant.
 */
export interface PlanDisplay {
  handle: string;
  tier: TierName;
  displayName: string;
  priceInr: number;
  priceUsd: number;
  capOrders: number | null;
  sortOrder: number;
}

export const PLAN_DISPLAY: PlanDisplay[] = [
  { handle: "free", tier: "FREE", displayName: "Free", priceInr: 0, priceUsd: 0, capOrders: 0, sortOrder: 0 },
  { handle: "starter", tier: "STARTER", displayName: "Starter", priceInr: 799, priceUsd: 9, capOrders: 100, sortOrder: 1 },
  { handle: "growth", tier: "GROWTH", displayName: "Growth", priceInr: 2499, priceUsd: 29, capOrders: 500, sortOrder: 2 },
  { handle: "scale", tier: "SCALE", displayName: "Scale", priceInr: 4999, priceUsd: 59, capOrders: 2000, sortOrder: 3 },
  { handle: "pro", tier: "PRO", displayName: "Pro", priceInr: 8999, priceUsd: 99, capOrders: null, sortOrder: 4 },
];

/**
 * Which currency to *show*. Shopify decides what a merchant is actually billed
 * in; this only picks the number we print next to a plan name.
 */
export function displayCurrencyFor(shop: { countryCode?: string | null; currency?: string | null }): "INR" | "USD" {
  if (shop.countryCode?.toUpperCase() === "IN") return "INR";
  if (shop.currency?.toUpperCase() === "INR") return "INR";
  return "USD";
}

export function formatPlanPrice(plan: PlanDisplay, currency: "INR" | "USD"): string {
  if (currency === "INR") {
    return plan.priceInr === 0 ? "Free" : `₹${plan.priceInr.toLocaleString("en-IN")}/mo`;
  }
  return plan.priceUsd === 0 ? "Free" : `$${plan.priceUsd}/mo`;
}
