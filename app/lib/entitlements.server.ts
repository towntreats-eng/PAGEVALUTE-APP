/**
 * Entitlement resolution wired to Postgres, with a TTL cache in front.
 *
 * The admin can afford a database read. The storefront cannot — every request
 * that renders a block goes through getStorefrontEntitlements(), which is
 * cache-first and falls back to the unsubscribed (layout-intact, feature-off)
 * snapshot rather than throwing.
 */

import db from "../db.server";
import { TtlCache, readThrough } from "./cache.server";
import {
  resolveEntitlements,
  toStorefrontPayload,
  unsubscribedEntitlements,
  type Entitlements,
  type FlagRow,
  type StorefrontEntitlements,
} from "./entitlements";
import { TIER_ORDER_CAP, type TierName } from "./tiers";

const ENTITLEMENT_TTL_MS = Number(process.env.ENTITLEMENT_CACHE_TTL_MS ?? 60_000);
const FLAG_TTL_MS = Number(process.env.FEATURE_FLAG_CACHE_TTL_MS ?? 300_000);

const entitlementCache = new TtlCache<Entitlements>(ENTITLEMENT_TTL_MS);
const flagCache = new TtlCache<FlagRow[]>(FLAG_TTL_MS);

export async function getFeatureFlags(): Promise<FlagRow[]> {
  return readThrough(flagCache, "all", async () => {
    const rows = await db.featureFlag.findMany();
    return rows.map((row) => ({
      tier: row.tier as TierName,
      featureKey: row.featureKey,
      enabled: row.enabled,
      limitValue: row.limitValue ?? null,
    }));
  });
}

export async function getEntitlements(shopDomain: string): Promise<Entitlements> {
  return readThrough(entitlementCache, shopDomain, async () => {
    const [shop, flags] = await Promise.all([
      db.shop.findUnique({
        where: { domain: shopDomain },
        include: { subscription: true },
      }),
      getFeatureFlags(),
    ]);

    if (!shop) return unsubscribedEntitlements(shopDomain);

    const tier = shop.tier as TierName;
    return resolveEntitlements(
      {
        domain: shop.domain,
        tier,
        orderCountThisPeriod: shop.orderCountThisPeriod,
        subscriptionStatus: shop.subscription?.status ?? null,
        capOrders: shop.subscription?.capOrders ?? TIER_ORDER_CAP[tier] ?? null,
      },
      flags,
    );
  });
}

/**
 * Storefront path. Never throws: on any failure the block renders its
 * unsubscribed state, which is a complete, clean layout with the dynamic
 * feature off.
 */
export async function getStorefrontEntitlements(
  shopDomain: string,
): Promise<StorefrontEntitlements> {
  try {
    return toStorefrontPayload(await getEntitlements(shopDomain));
  } catch (error) {
    console.error("[entitlements] falling back to unsubscribed render", error);
    return toStorefrontPayload(unsubscribedEntitlements(shopDomain));
  }
}

/** Call after any billing change so the next read is not stale. */
export function invalidateEntitlements(shopDomain: string): void {
  entitlementCache.delete(shopDomain);
}

export function invalidateFeatureFlags(): void {
  flagCache.clear();
}

export const __testing = { entitlementCache, flagCache };
