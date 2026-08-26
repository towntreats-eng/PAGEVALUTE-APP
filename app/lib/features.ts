/**
 * Feature keys — the vocabulary the FeatureFlag table speaks.
 *
 * A block never asks "is this shop on Growth?". It asks
 * "is `reviews.photo` enabled for this shop?" and the FeatureFlag table
 * answers. That is what makes changing a tier's contents a data change
 * rather than a deploy.
 */

import type { TierName } from "./tiers.ts";

export const FEATURES = {
  // Catalog
  CATALOG_ITEMS: "catalog.items",
  CATALOG_FULL_LIBRARY: "catalog.full_library",

  // India essentials pack (Starter)
  INDIA_COD_BADGE: "india.cod_badge",
  INDIA_PINCODE: "india.pincode_checker",
  INDIA_WHATSAPP: "india.whatsapp_cta",
  INDIA_UPI: "india.upi_trust_marks",
  INDIA_GST: "india.gst_note",
  INDIA_BILINGUAL: "india.bilingual",
  RATINGS_BASIC: "reviews.basic_stars",

  // Growth pack
  REVIEWS_PHOTO: "reviews.photo",
  REVIEWS_REQUEST_EMAIL: "reviews.request_email",
  WISHLIST: "wishlist",
  STOCK_ALERTS: "stock_alerts",
  BUNDLES: "bundles",
  STICKY_ATC: "sticky_atc",
  INVENTORY_URGENCY: "inventory_urgency",

  // Scale
  AB_TESTING: "ab_testing",
  BLOCK_ANALYTICS: "block_analytics",
  ADVANCED_BUNDLE_RULES: "bundles.advanced_rules",

  // Support
  PRIORITY_SUPPORT: "support.priority",
  DEDICATED_SUPPORT: "support.dedicated",
} as const;

export type FeatureKey = (typeof FEATURES)[keyof typeof FEATURES];

/**
 * The seed for the FeatureFlag table. This is the *initial* state only —
 * once seeded, the table is the source of truth and can be edited without a
 * deploy. Anything absent for a tier is treated as disabled.
 *
 * `limit` is an optional numeric ceiling (e.g. FREE gets 5 catalog items).
 */
export interface FeatureGrant {
  featureKey: FeatureKey;
  limit?: number | null;
}

export const TIER_FEATURE_SEED: Record<TierName, FeatureGrant[]> = {
  FREE: [
    { featureKey: FEATURES.CATALOG_ITEMS, limit: 5 },
  ],
  STARTER: [
    { featureKey: FEATURES.CATALOG_ITEMS, limit: null },
    { featureKey: FEATURES.CATALOG_FULL_LIBRARY },
    { featureKey: FEATURES.INDIA_COD_BADGE },
    { featureKey: FEATURES.INDIA_PINCODE },
    { featureKey: FEATURES.INDIA_WHATSAPP },
    { featureKey: FEATURES.INDIA_UPI },
    { featureKey: FEATURES.INDIA_GST },
    { featureKey: FEATURES.INDIA_BILINGUAL },
    { featureKey: FEATURES.RATINGS_BASIC },
  ],
  GROWTH: [
    { featureKey: FEATURES.REVIEWS_PHOTO },
    { featureKey: FEATURES.REVIEWS_REQUEST_EMAIL },
    { featureKey: FEATURES.WISHLIST },
    { featureKey: FEATURES.STOCK_ALERTS },
    { featureKey: FEATURES.BUNDLES },
    { featureKey: FEATURES.STICKY_ATC },
    { featureKey: FEATURES.INVENTORY_URGENCY },
  ],
  SCALE: [
    { featureKey: FEATURES.AB_TESTING },
    { featureKey: FEATURES.BLOCK_ANALYTICS },
    { featureKey: FEATURES.ADVANCED_BUNDLE_RULES },
    { featureKey: FEATURES.PRIORITY_SUPPORT },
  ],
  PRO: [
    { featureKey: FEATURES.DEDICATED_SUPPORT },
  ],
};

/**
 * Tiers are cumulative: Growth includes everything Starter has. Expanding the
 * seed here keeps that rule in one place instead of repeating grants per tier.
 */
export function expandCumulativeSeed(): Record<TierName, FeatureGrant[]> {
  const order: TierName[] = ["FREE", "STARTER", "GROWTH", "SCALE", "PRO"];
  const out = {} as Record<TierName, FeatureGrant[]>;
  const running = new Map<string, FeatureGrant>();

  for (const tier of order) {
    for (const grant of TIER_FEATURE_SEED[tier]) {
      running.set(grant.featureKey, grant);
    }
    out[tier] = [...running.values()].map((g) => ({ ...g }));
  }
  return out;
}

/** Human-readable labels used by the upgrade prompt. */
export const FEATURE_LABELS: Record<string, string> = {
  [FEATURES.CATALOG_ITEMS]: "Catalog items",
  [FEATURES.CATALOG_FULL_LIBRARY]: "Full page & section library",
  [FEATURES.INDIA_COD_BADGE]: "COD badge",
  [FEATURES.INDIA_PINCODE]: "Pincode delivery checker",
  [FEATURES.INDIA_WHATSAPP]: "WhatsApp CTA",
  [FEATURES.INDIA_UPI]: "UPI trust marks",
  [FEATURES.INDIA_GST]: "GST note",
  [FEATURES.INDIA_BILINGUAL]: "Bilingual copy",
  [FEATURES.RATINGS_BASIC]: "Basic star ratings",
  [FEATURES.REVIEWS_PHOTO]: "Photo reviews",
  [FEATURES.REVIEWS_REQUEST_EMAIL]: "Review request emails",
  [FEATURES.WISHLIST]: "Wishlist",
  [FEATURES.STOCK_ALERTS]: "Back-in-stock alerts",
  [FEATURES.BUNDLES]: "Bundle & upsell blocks",
  [FEATURES.STICKY_ATC]: "Sticky add to cart",
  [FEATURES.INVENTORY_URGENCY]: "Real inventory urgency",
  [FEATURES.AB_TESTING]: "A/B testing",
  [FEATURES.BLOCK_ANALYTICS]: "Per-block conversion analytics",
  [FEATURES.ADVANCED_BUNDLE_RULES]: "Advanced bundle rules",
  [FEATURES.PRIORITY_SUPPORT]: "Priority support",
  [FEATURES.DEDICATED_SUPPORT]: "Dedicated support",
};
