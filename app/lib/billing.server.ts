/**
 * Billing — Shopify App Pricing.
 *
 * Why not the Billing API: for a new public app, Shopify App Pricing is the
 * default and recommended path ("Shopify App Pricing is the default option
 * when you submit a new public app for approval"); the Billing API is
 * documented as Manual Pricing (Legacy). Shopify hosts the plan selection
 * page, owns the charge, and handles trials, proration, upgrades and
 * downgrades. The app's only jobs are:
 *   1. send the merchant to the hosted plan page, and
 *   2. map the plan they chose to a tier, so the right features unlock.
 *
 * No external payment processor appears anywhere in this codebase.
 */

import { PLAN_DISPLAY, tierForPlanHandle, type PlanDisplay, type TierName } from "./tiers";

export const APP_HANDLE = process.env.SHOPIFY_APP_HANDLE ?? "pagevault";

/** "cool-shop.myshopify.com" -> "cool-shop" */
export function storeHandleFromDomain(shopDomain: string): string {
  return shopDomain.replace(/\.myshopify\.com$/i, "");
}

export function planSelectionUrl(shopDomain: string, appHandle: string = APP_HANDLE): string {
  return `https://admin.shopify.com/store/${storeHandleFromDomain(shopDomain)}/charges/${appHandle}/pricing_plans`;
}

export function planForTier(tier: TierName): PlanDisplay | undefined {
  return PLAN_DISPLAY.find((plan) => plan.tier === tier);
}

/**
 * Resolve the tier from whatever Shopify tells us about the active
 * subscription. Accepts a plan handle, a plan name, or nothing at all —
 * anything unrecognised degrades to FREE rather than throwing, because a
 * billing hiccup must never take a storefront block down.
 */
export function tierFromSubscription(
  subscription: { planHandle?: string | null; name?: string | null; status?: string | null } | null,
): TierName {
  if (!subscription) return "FREE";
  if (subscription.status && subscription.status.toUpperCase() !== "ACTIVE") return "FREE";
  return tierForPlanHandle(subscription.planHandle ?? subscription.name ?? null);
}
