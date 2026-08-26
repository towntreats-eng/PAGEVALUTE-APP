/**
 * Shop record lifecycle.
 *
 * GraphQL Admin API only — the app contains no REST call in any path. This is
 * a hard requirement for new public apps (Shopify: "Starting April 1, 2025,
 * all new public apps must be built exclusively with the GraphQL Admin API").
 */

import db from "../db.server";
import { invalidateEntitlements } from "./entitlements.server";
import { TIER_ORDER_CAP, type TierName } from "./tiers";

const SHOP_CONTEXT_QUERY = `#graphql
  query PageVaultShopContext {
    shop {
      id
      name
      email
      ianaTimezone
      currencyCode
      myshopifyDomain
      shopAddress {
        countryCodeV2
      }
      primaryDomain {
        host
      }
    }
  }
`;

interface AdminGraphqlClient {
  graphql: (query: string, options?: Record<string, unknown>) => Promise<Response>;
}

/** The subset of the shop context we read. Everything is optional because a
 *  failed or partial response must not block an install. */
interface ShopContext {
  id?: string;
  name?: string;
  email?: string;
  ianaTimezone?: string;
  currencyCode?: string;
  myshopifyDomain?: string;
  shopAddress?: { countryCodeV2?: string | null } | null;
  primaryDomain?: { host?: string | null } | null;
}

export type SubscriptionStatusName =
  | "ACTIVE"
  | "PENDING"
  | "DECLINED"
  | "EXPIRED"
  | "FROZEN"
  | "CANCELLED";

/**
 * Upsert the Shop row from live Shopify data. Called after OAuth and on the
 * app's first authenticated request, so a reinstall repairs the record instead
 * of duplicating it.
 */
export async function syncShop(
  admin: AdminGraphqlClient,
  shopDomain: string,
  scopes?: string | null,
): Promise<void> {
  let context: ShopContext | null = null;

  try {
    const response = await admin.graphql(SHOP_CONTEXT_QUERY);
    const body = await response.json();
    context = body?.data?.shop ?? null;
  } catch (error) {
    // A failed context fetch must not block the install. We still create the
    // row so sessions, webhooks and entitlements have something to hang off.
    console.error("[shop] context query failed", error);
  }

  const currency = context?.currencyCode ?? "INR";
  const countryCode = context?.shopAddress?.countryCodeV2 ?? null;

  await db.shop.upsert({
    where: { domain: shopDomain },
    create: {
      domain: shopDomain,
      shopifyGid: context?.id ?? null,
      name: context?.name ?? null,
      email: context?.email ?? null,
      countryCode,
      currency,
      timezone: context?.ianaTimezone ?? null,
      scopes: scopes ?? null,
      tier: "FREE",
    },
    update: {
      shopifyGid: context?.id ?? undefined,
      name: context?.name ?? undefined,
      email: context?.email ?? undefined,
      countryCode: countryCode ?? undefined,
      currency,
      timezone: context?.ianaTimezone ?? undefined,
      scopes: scopes ?? undefined,
      uninstalledAt: null,
    },
  });

  invalidateEntitlements(shopDomain);
}

/** Marks the shop uninstalled. Data purge happens on shop/redact, not here. */
export async function markUninstalled(shopDomain: string): Promise<void> {
  await db.shop.updateMany({
    where: { domain: shopDomain },
    data: { uninstalledAt: new Date(), tier: "FREE" },
  });
  await db.subscription.updateMany({
    where: { shopDomain },
    data: { status: "CANCELLED" },
  });
  invalidateEntitlements(shopDomain);
}

/**
 * Apply a plan change. Called by the App Pricing sync and by the
 * app_subscriptions/update webhook. This is the only writer of Shop.tier.
 */
export async function applyTier(
  shopDomain: string,
  tier: TierName,
  options: {
    planHandle?: string | null;
    shopifySubscriptionGid?: string | null;
    status?: SubscriptionStatusName;
    currency?: string;
    currentPeriodEnd?: Date | null;
  } = {},
): Promise<void> {
  const capOrders = TIER_ORDER_CAP[tier];
  const status: SubscriptionStatusName =
    options.status ?? (tier === "FREE" ? "CANCELLED" : "ACTIVE");

  await db.$transaction([
    db.shop.update({ where: { domain: shopDomain }, data: { tier } }),
    db.subscription.upsert({
      where: { shopDomain },
      create: {
        shopDomain,
        tier,
        planHandle: options.planHandle ?? null,
        shopifySubscriptionGid: options.shopifySubscriptionGid ?? null,
        status,
        currency: options.currency ?? "INR",
        capOrders,
        currentPeriodEnd: options.currentPeriodEnd ?? null,
      },
      update: {
        tier,
        planHandle: options.planHandle ?? undefined,
        shopifySubscriptionGid: options.shopifySubscriptionGid ?? undefined,
        status,
        currency: options.currency ?? undefined,
        capOrders,
        currentPeriodEnd: options.currentPeriodEnd ?? undefined,
      },
    }),
  ]);

  invalidateEntitlements(shopDomain);
}
