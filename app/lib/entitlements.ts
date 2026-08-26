/**
 * Entitlement resolution — pure logic, no database, no I/O.
 *
 * Kept free of Prisma on purpose so it can be unit-tested directly and so the
 * storefront path can resolve entitlements from a cached snapshot without ever
 * touching the database. See app/lib/entitlements.server.ts for the wiring.
 */

import { FEATURES, type FeatureKey } from "./features.ts";
import { TIERS, tierRank, type TierName } from "./tiers.ts";

/** One row of the FeatureFlag table, as far as this module cares. */
export interface FlagRow {
  tier: TierName;
  featureKey: string;
  enabled: boolean;
  limitValue: number | null;
}

export interface FeatureState {
  enabled: boolean;
  /** null = unlimited. */
  limit: number | null;
}

export interface Entitlements {
  shopDomain: string;
  tier: TierName;
  /** False whenever the shop is on FREE or the subscription has lapsed. */
  subscribed: boolean;
  features: Record<string, FeatureState>;
  capOrders: number | null;
  ordersUsed: number;
  overageState: "OK" | "APPROACHING" | "EXCEEDED";
  resolvedAt: number;
}

export interface ShopSnapshot {
  domain: string;
  tier: TierName;
  orderCountThisPeriod: number;
  subscriptionStatus?: string | null;
  capOrders?: number | null;
}

const APPROACHING_RATIO = 0.9;

export function computeOverageState(
  ordersUsed: number,
  capOrders: number | null,
): "OK" | "APPROACHING" | "EXCEEDED" {
  if (capOrders === null) return "OK";
  if (capOrders <= 0) return ordersUsed > 0 ? "EXCEEDED" : "OK";
  if (ordersUsed > capOrders) return "EXCEEDED";
  if (ordersUsed >= Math.floor(capOrders * APPROACHING_RATIO)) return "APPROACHING";
  return "OK";
}

/**
 * Build the entitlement snapshot for a shop from the FeatureFlag rows.
 * Never throws. An unknown tier, missing flags, or a lapsed subscription all
 * degrade to FREE rather than to an error — a lapsed subscription must never
 * break a live storefront.
 */
export function resolveEntitlements(shop: ShopSnapshot, flags: FlagRow[]): Entitlements {
  const tier: TierName = TIERS.includes(shop.tier) ? shop.tier : "FREE";
  const subscribed = tier !== "FREE" && isLiveStatus(shop.subscriptionStatus);
  const effectiveTier: TierName = subscribed ? tier : "FREE";

  const features: Record<string, FeatureState> = {};
  for (const row of flags) {
    if (row.tier !== effectiveTier) continue;
    features[row.featureKey] = {
      enabled: row.enabled,
      limit: row.limitValue ?? null,
    };
  }

  const capOrders = shop.capOrders ?? null;

  return {
    shopDomain: shop.domain,
    tier: effectiveTier,
    subscribed,
    features,
    capOrders,
    ordersUsed: shop.orderCountThisPeriod,
    overageState: computeOverageState(shop.orderCountThisPeriod, capOrders),
    resolvedAt: Date.now(),
  };
}

function isLiveStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  return status.toUpperCase() === "ACTIVE";
}

/** The only question a block should ever ask. */
export function can(entitlements: Entitlements, featureKey: FeatureKey | string): boolean {
  return entitlements.features[featureKey]?.enabled === true;
}

/** Numeric ceiling for a feature, or null for unlimited / not granted. */
export function limitFor(entitlements: Entitlements, featureKey: FeatureKey | string): number | null {
  const state = entitlements.features[featureKey];
  if (!state?.enabled) return null;
  return state.limit;
}

export function withinLimit(
  entitlements: Entitlements,
  featureKey: FeatureKey | string,
  used: number,
): boolean {
  if (!can(entitlements, featureKey)) return false;
  const limit = limitFor(entitlements, featureKey);
  return limit === null || used < limit;
}

/**
 * The cheapest tier that turns a feature on. Drives the contextual upgrade
 * prompt: when a Starter merchant clicks a Growth-only block, this is what
 * tells them Growth — not a generic "upgrade now" banner.
 */
export function requiredTierFor(featureKey: FeatureKey | string, flags: FlagRow[]): TierName | null {
  let best: TierName | null = null;
  for (const row of flags) {
    if (row.featureKey !== featureKey || !row.enabled) continue;
    if (best === null || tierRank(row.tier) < tierRank(best)) best = row.tier;
  }
  return best;
}

/**
 * The shape handed to the storefront. Deliberately small: it is embedded in a
 * cached response and read by app blocks, so it must not carry anything
 * merchant-private and must never require a round trip to resolve.
 */
export interface StorefrontEntitlements {
  tier: TierName;
  subscribed: boolean;
  features: string[];
}

export function toStorefrontPayload(entitlements: Entitlements): StorefrontEntitlements {
  return {
    tier: entitlements.tier,
    subscribed: entitlements.subscribed,
    features: Object.entries(entitlements.features)
      .filter(([, state]) => state.enabled)
      .map(([key]) => key)
      .sort(),
  };
}

/** Convenience for the free/unsubscribed render path. */
export function unsubscribedEntitlements(shopDomain: string): Entitlements {
  return {
    shopDomain,
    tier: "FREE",
    subscribed: false,
    features: {},
    capOrders: 0,
    ordersUsed: 0,
    overageState: "OK",
    resolvedAt: Date.now(),
  };
}

export { FEATURES };
